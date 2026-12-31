// LocalArchiveBackend.js - Browser-local OnlineBackend implementation backed by
// the sanitized static community archive (data/community_index.json +
// data/community_levels.json) and localStorage for locally created levels and
// local plays/ratings. Makes zero remote/backend network calls.

const STORAGE_KEY = 'jgj-local-community-v1';
const EXPORT_FORMAT = 'jump-goober-jump-local-archive';
const EXPORT_SCHEMA_VERSION = 1;
const MIN_LOCAL_LEVEL_ID = 1000;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_LEVELS = 5000;
const MAX_APPLIED_EXPORT_IDS = 100;

const INDEX_URL = 'data/community_index.json';
const LEVELS_URL = 'data/community_levels.json';

const ALLOWED_XML_TAGS = new Set([
    'wall',
    'deathwall',
    'boost',
    'textfield',
    'boostfruit',
    'goal',
    'track',
    'trackblade',
    'trackwall',
    'rocketlauncher',
    'laserlauncher',
    'bossactivate',
    'flowerboss',
    'cloudboss',
    'activatetrackwall',
]);

const NAME_RE = /^[a-zA-Z0-9]{3,16}$/;

function formatDateNow() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return (
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
        `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    );
}

function roundRating(value) {
    return Math.round(value * 100) / 100;
}

function normalizeXmlForCompare(xml) {
    if (typeof xml !== 'string') {
        return '';
    }
    return xml
        .trim()
        .replace(/^<\?xml[^?]*\?>\s*/i, '')
        .replace(/>\s+</g, '><')
        .trim();
}

function replaceXmlLevelName(xml, newName) {
    const safeName = String(newName).replace(/[&"<>]/g, '');
    if (/<level\b[^>]*\bname="[^"]*"/i.test(xml)) {
        return xml.replace(/(<level\b[^>]*\bname=")[^"]*(")/i, `$1${safeName}$2`);
    }
    return xml.replace(/<level\b/i, `<level name="${safeName}"`);
}

function validateLevelXml(xml) {
    if (typeof xml !== 'string') {
        return { valid: false, error: 'Level XML must be a string.' };
    }
    const trimmed = xml.trim();
    if (!trimmed || trimmed.length > 512 * 1024) {
        return { valid: false, error: 'Level XML is empty or too large.' };
    }
    if (typeof DOMParser === 'undefined') {
        // Fallback sanity check for non-DOM environments.
        if (!/^<\?xml[\s\S]*?\?>\s*<level\b|^<level\b/i.test(trimmed)) {
            return { valid: false, error: 'Level XML must have a <level> root.' };
        }
        return { valid: true };
    }
    try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(trimmed, 'application/xml');
        if (doc.getElementsByTagName('parsererror').length > 0) {
            return { valid: false, error: 'Level XML could not be parsed.' };
        }
        const root = doc.documentElement;
        if (!root || root.tagName.toLowerCase() !== 'level') {
            return { valid: false, error: 'Level XML root element must be <level>.' };
        }
        const children = Array.from(root.children || []);
        if (children.length === 0) {
            return { valid: false, error: 'Level XML contains no blocks.' };
        }
        const allDescendants = Array.from(root.getElementsByTagName('*'));
        for (const child of allDescendants) {
            const tag = child.tagName.toLowerCase();
            if (!ALLOWED_XML_TAGS.has(tag)) {
                return { valid: false, error: `Unsupported XML block <${tag}>.` };
            }
        }
        return { valid: true };
    } catch (e) {
        return { valid: false, error: 'Level XML parse failed.' };
    }
}

function emptyLocalState() {
    return {
        schemaVersion: EXPORT_SCHEMA_VERSION,
        localLevels: [],
        activity: {},
        appliedExportIds: [],
    };
}

function sanitizeLocalLevelRecord(raw) {
    if (!raw || typeof raw !== 'object') {
        return null;
    }
    const id = Number(raw.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        return null;
    }
    const levelName = typeof raw.level_name === 'string' ? raw.level_name.trim() : '';
    if (!NAME_RE.test(levelName)) {
        return null;
    }
    const creatorNameRaw = typeof raw.creator_name === 'string' ? raw.creator_name.trim() : '';
    const creatorName = creatorNameRaw || 'Anonymous';
    if (!NAME_RE.test(creatorName)) {
        return null;
    }
    const dateCreated =
        typeof raw.date_created === 'string' && raw.date_created.trim()
            ? raw.date_created.trim().slice(0, 32)
            : formatDateNow();
    const xml = typeof raw.xml === 'string' ? raw.xml.trim() : (typeof raw.level_data === 'string' ? raw.level_data.trim() : '');
    const xmlCheck = validateLevelXml(xml);
    if (!xmlCheck.valid) {
        return null;
    }
    return {
        id,
        level_name: levelName,
        creator_name: creatorName,
        date_created: dateCreated,
        xml,
    };
}

function sanitizeActivityRecord(raw) {
    if (!raw || typeof raw !== 'object') {
        return null;
    }
    const plays = Number(raw.plays ?? 0);
    const ratingSum = Number(raw.ratingSum ?? 0);
    const ratingCount = Number(raw.ratingCount ?? 0);
    if (
        !Number.isSafeInteger(plays) || plays < 0 ||
        !Number.isSafeInteger(ratingCount) || ratingCount < 0 ||
        !Number.isSafeInteger(ratingSum) || ratingSum < 0
    ) {
        return null;
    }
    if (ratingCount === 0 && ratingSum !== 0) {
        return null;
    }
    if (ratingCount > 0 && (ratingSum < ratingCount || ratingSum > ratingCount * 5)) {
        return null;
    }
    if (plays === 0 && ratingCount === 0) {
        return null;
    }
    return { plays, ratingSum, ratingCount };
}

function cloneState(state) {
    const activity = {};
    for (const [k, v] of Object.entries(state.activity || {})) {
        activity[k] = { plays: v.plays, ratingSum: v.ratingSum, ratingCount: v.ratingCount };
    }
    return {
        schemaVersion: EXPORT_SCHEMA_VERSION,
        localLevels: (state.localLevels || []).map((l) => ({ ...l })),
        activity,
        appliedExportIds: [...(state.appliedExportIds || [])],
    };
}

function generateExportId() {
    const rand = Math.random().toString(36).slice(2, 10);
    return `exp-${Date.now()}-${rand}`;
}

function makeDisambiguatedName(baseName, takenLowerSet) {
    const cleanBase = String(baseName || 'Level').replace(/[^a-zA-Z0-9]/g, '') || 'Level';
    const basePadded = cleanBase.length < 3 ? (cleanBase + 'Lvl').slice(0, 3) : cleanBase;
    for (let n = 2; n < 10000; n += 1) {
        const suffix = String(n);
        const prefix = basePadded.slice(0, Math.max(1, 16 - suffix.length));
        const candidate = `${prefix}${suffix}`;
        if (NAME_RE.test(candidate) && !takenLowerSet.has(candidate.toLowerCase())) {
            return candidate;
        }
    }
    return `Lvl${Date.now().toString(36).slice(-10)}`;
}

class LocalArchiveBackend {
    constructor() {
        this.isLocalArchive = true;
        this._archiveIndex = null;
        this._archiveById = null;
        this._archiveProvenance = null;
        this._indexPromise = null;
        this._levelsXmlMap = null;
        this._levelsPromise = null;
        this._localState = null;
        this._listeners = [];
    }

    subscribe(listener) {
        if (typeof listener !== 'function') {
            return () => {};
        }
        this._listeners.push(listener);
        return () => {
            const idx = this._listeners.indexOf(listener);
            if (idx >= 0) {
                this._listeners.splice(idx, 1);
            }
        };
    }

    _notify() {
        for (const fn of [...this._listeners]) {
            try {
                fn();
            } catch (e) {
                console.warn('[LocalArchiveBackend] listener error:', e);
            }
        }
    }

    _loadLocalState() {
        if (this._localState) {
            return this._localState;
        }
        let parsed = null;
        try {
            const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
            if (raw) {
                parsed = JSON.parse(raw);
            }
        } catch (e) {
            console.warn('[LocalArchiveBackend] Corrupt localStorage data; starting with empty local state.', e);
            this._localState = emptyLocalState();
            return this._localState;
        }

        if (!parsed || typeof parsed !== 'object') {
            this._localState = emptyLocalState();
            return this._localState;
        }

        const state = emptyLocalState();
        const seenIds = new Set();
        const seenNames = new Set();
        if (Array.isArray(parsed.localLevels)) {
            for (const item of parsed.localLevels) {
                const clean = sanitizeLocalLevelRecord(item);
                if (!clean) {
                    continue;
                }
                const lowerName = clean.level_name.toLowerCase();
                if (seenIds.has(clean.id) || seenNames.has(lowerName)) {
                    continue;
                }
                seenIds.add(clean.id);
                seenNames.add(lowerName);
                state.localLevels.push(clean);
            }
        }
        if (parsed.activity && typeof parsed.activity === 'object' && !Array.isArray(parsed.activity)) {
            for (const [key, val] of Object.entries(parsed.activity)) {
                if (!/^[1-9]\d*$/.test(key) || !Number.isSafeInteger(Number(key))) {
                    continue;
                }
                const cleanAct = sanitizeActivityRecord(val);
                if (cleanAct) {
                    state.activity[key] = cleanAct;
                }
            }
        }
        if (Array.isArray(parsed.appliedExportIds)) {
            state.appliedExportIds = parsed.appliedExportIds
                .filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 64)
                .slice(-MAX_APPLIED_EXPORT_IDS);
        }

        this._localState = state;
        return this._localState;
    }

    _saveLocalState(nextState) {
        const serialized = JSON.stringify(nextState);
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(STORAGE_KEY, serialized);
        }
        this._localState = nextState;
        this._notify();
    }

    // Reload local state from localStorage (useful for tests or cross-tab sync).
    reloadLocalState() {
        this._localState = null;
        const state = this._loadLocalState();
        this._notify();
        return state;
    }

    async _ensureArchiveIndex() {
        if (this._archiveIndex) {
            return this._archiveIndex;
        }
        if (!this._indexPromise) {
            this._indexPromise = fetch(INDEX_URL)
                .then((res) => {
                    if (!res.ok) {
                        throw new Error(`HTTP ${res.status} loading ${INDEX_URL}`);
                    }
                    return res.json();
                })
                .then((data) => {
                    const list = [];
                    const byId = new Map();
                    const rawLevels = Array.isArray(data && data.levels) ? data.levels : [];
                    for (const item of rawLevels) {
                        if (!item || typeof item !== 'object') {
                            continue;
                        }
                        const id = Number(item.id);
                        if (!Number.isInteger(id) || id <= 0) {
                            continue;
                        }
                        const rec = {
                            id,
                            level_name: String(item.level_name || ''),
                            creator_name: String(item.creator_name || 'Anonymous'),
                            date_created: String(item.date_created || ''),
                            playcount: Math.max(0, Math.trunc(Number(item.playcount) || 0)),
                            ratingavg: Number(item.ratingavg) || 0,
                            ratingcount: Math.max(0, Math.trunc(Number(item.ratingcount) || 0)),
                        };
                        list.push(rec);
                        byId.set(id, rec);
                    }
                    this._archiveIndex = list;
                    this._archiveById = byId;
                    this._archiveProvenance = (data && data.provenance) || null;
                    this._notify();
                    return list;
                })
                .catch((err) => {
                    this._indexPromise = null;
                    console.warn('[LocalArchiveBackend] Failed to load archive index:', err);
                    return [];
                });
        }
        return this._indexPromise;
    }

    async _ensureArchiveLevelsXml() {
        if (this._levelsXmlMap) {
            return this._levelsXmlMap;
        }
        if (!this._levelsPromise) {
            this._levelsPromise = fetch(LEVELS_URL)
                .then((res) => {
                    if (!res.ok) {
                        throw new Error(`HTTP ${res.status} loading ${LEVELS_URL}`);
                    }
                    return res.json();
                })
                .then((map) => {
                    this._levelsXmlMap = map && typeof map === 'object' ? map : {};
                    return this._levelsXmlMap;
                })
                .catch((err) => {
                    this._levelsPromise = null;
                    console.warn('[LocalArchiveBackend] Failed to load archive XML catalog:', err);
                    return {};
                });
        }
        return this._levelsPromise;
    }

    _mergeLevelMeta(base, isLocal) {
        const state = this._loadLocalState();
        const act = state.activity[String(base.id)] || { plays: 0, ratingSum: 0, ratingCount: 0 };
        const histPlays = isLocal ? 0 : Math.max(0, Math.trunc(Number(base.playcount) || 0));
        const histRatingCount = isLocal ? 0 : Math.max(0, Math.trunc(Number(base.ratingcount) || 0));
        const histRatingAvg = isLocal ? 0 : (Number(base.ratingavg) || 0);

        const totalPlays = histPlays + act.plays;
        const totalRatingCount = histRatingCount + act.ratingCount;
        const combinedSum = histRatingAvg * histRatingCount + act.ratingSum;
        const effectiveAvg = totalRatingCount > 0 ? roundRating(combinedSum / totalRatingCount) : 0;

        return {
            id: base.id,
            level_name: base.level_name,
            creator_name: base.creator_name,
            date_created: base.date_created,
            playcount: totalPlays,
            ratingavg: effectiveAvg,
            ratingcount: totalRatingCount,
            is_local: Boolean(isLocal),
            historical_playcount: histPlays,
            local_playcount: act.plays,
            historical_ratingavg: histRatingAvg,
            historical_ratingcount: histRatingCount,
            local_ratingcount: act.ratingCount,
        };
    }

    async _getAllMergedMeta() {
        const archive = await this._ensureArchiveIndex();
        const state = this._loadLocalState();
        const merged = [];
        for (const item of archive) {
            merged.push(this._mergeLevelMeta(item, false));
        }
        for (const local of state.localLevels) {
            merged.push(this._mergeLevelMeta(local, true));
        }
        return merged;
    }

    async getSummary() {
        const archive = await this._ensureArchiveIndex();
        const state = this._loadLocalState();
        let localPlays = 0;
        let localRatings = 0;
        for (const act of Object.values(state.activity)) {
            localPlays += act.plays;
            localRatings += act.ratingCount;
        }
        return {
            archiveCount: archive.length,
            localCount: state.localLevels.length,
            totalCount: archive.length + state.localLevels.length,
            localPlays,
            localRatings,
            provenance: this._archiveProvenance,
        };
    }

    // --- OnlineBackend contract methods ---

    async getNumLevels() {
        const archive = await this._ensureArchiveIndex();
        const state = this._loadLocalState();
        return archive.length + state.localLevels.length;
    }

    async getRecent(offset = 0) {
        const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
        const all = await this._getAllMergedMeta();
        all.sort((a, b) => {
            const cmp = String(b.date_created).localeCompare(String(a.date_created));
            return cmp !== 0 ? cmp : b.id - a.id;
        });
        return all.slice(safeOffset, safeOffset + 5);
    }

    async getMostPlayed(offset = 0) {
        const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
        const all = await this._getAllMergedMeta();
        all.sort((a, b) => {
            if (b.playcount !== a.playcount) {
                return b.playcount - a.playcount;
            }
            return b.id - a.id;
        });
        return all.slice(safeOffset, safeOffset + 5);
    }

    async getByName(query, offset = 0) {
        const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
        const raw = String(query ?? '').trim();
        const all = await this._getAllMergedMeta();

        if (!raw) {
            all.sort((a, b) => {
                const cmp = String(b.date_created).localeCompare(String(a.date_created));
                return cmp !== 0 ? cmp : b.id - a.id;
            });
            return all.slice(safeOffset, safeOffset + 5);
        }

        const idMatch = raw.match(/^#?(\d+)$/);
        const exactId = idMatch ? Number(idMatch[1]) : null;
        const lower = raw.toLowerCase();

        const exactMatches = [];
        const nameMatches = [];
        for (const lvl of all) {
            if (exactId !== null && lvl.id === exactId) {
                exactMatches.push(lvl);
            } else if (lvl.level_name.toLowerCase().includes(lower)) {
                nameMatches.push(lvl);
            }
        }
        nameMatches.sort((a, b) => {
            const cmp = String(b.date_created).localeCompare(String(a.date_created));
            return cmp !== 0 ? cmp : b.id - a.id;
        });
        const combined = [...exactMatches, ...nameMatches];
        return combined.slice(safeOffset, safeOffset + 5);
    }

    async getById(id) {
        const numId = Number(id);
        if (!Number.isInteger(numId) || numId <= 0) {
            return null;
        }
        await this._ensureArchiveIndex();
        const state = this._loadLocalState();

        const local = state.localLevels.find((l) => l.id === numId);
        if (local) {
            return {
                ...this._mergeLevelMeta(local, true),
                level_data: local.xml,
            };
        }

        const archived = this._archiveById ? this._archiveById.get(numId) : null;
        if (!archived) {
            return null;
        }
        const xmlMap = await this._ensureArchiveLevelsXml();
        const xml = xmlMap[String(numId)];
        if (typeof xml !== 'string' || !xml.trim()) {
            return null;
        }
        return {
            ...this._mergeLevelMeta(archived, false),
            level_data: xml,
        };
    }

    async getRandomId() {
        const all = await this._getAllMergedMeta();
        if (all.length === 0) {
            return null;
        }
        const idx = Math.floor(Math.random() * all.length);
        return all[idx];
    }

    async submitLevel(data = {}) {
        const levelName = String(data.level_name ?? data.name ?? '').trim();
        let creatorName = String(data.creator_name ?? data.creator ?? '').trim();
        if (!creatorName) {
            creatorName = 'Anonymous';
        }
        const levelData = String(data.level_data ?? data.levelXml ?? data.xml ?? '').trim();

        if (!NAME_RE.test(levelName)) {
            return { success: false, status: 400, error: 'Error with your level name.' };
        }
        if (!NAME_RE.test(creatorName)) {
            return { success: false, status: 400, error: 'Error with your user name.' };
        }
        const xmlCheck = validateLevelXml(levelData);
        if (!xmlCheck.valid) {
            return { success: false, status: 400, error: xmlCheck.error };
        }

        const archive = await this._ensureArchiveIndex();
        const state = cloneState(this._loadLocalState());
        const lowerName = levelName.toLowerCase();

        const duplicateArchive = archive.some((l) => l.level_name.toLowerCase() === lowerName);
        const duplicateLocal = state.localLevels.some((l) => l.level_name.toLowerCase() === lowerName);
        if (duplicateArchive || duplicateLocal) {
            return {
                success: false,
                status: 406,
                error: 'DB error: Name already used or duplicate exists.',
            };
        }

        let maxId = MIN_LOCAL_LEVEL_ID - 1;
        for (const l of archive) {
            if (l.id > maxId) maxId = l.id;
        }
        for (const l of state.localLevels) {
            if (l.id > maxId) maxId = l.id;
        }
        const newId = maxId + 1;

        const record = {
            id: newId,
            level_name: levelName,
            creator_name: creatorName,
            date_created: formatDateNow(),
            xml: levelData,
        };
        state.localLevels.push(record);

        try {
            this._saveLocalState(state);
        } catch (e) {
            return {
                success: false,
                status: 500,
                error: 'Could not save to browser storage (storage quota or permissions).',
            };
        }

        return {
            success: true,
            id: newId,
            message: `Your level, ${levelName}, was saved to this browser's local archive! (Stored locally on this device)`,
        };
    }

    async updatePlayCount(levelId) {
        const numId = Number(levelId);
        if (!Number.isInteger(numId) || numId <= 0) {
            return { success: false, error: 'Invalid level ID.' };
        }
        await this._ensureArchiveIndex();
        const state = cloneState(this._loadLocalState());

        const local = state.localLevels.find((l) => l.id === numId);
        const archived = this._archiveById ? this._archiveById.get(numId) : null;
        if (!local && !archived) {
            return { success: false, error: 'Level not found.' };
        }

        const key = String(numId);
        const prev = state.activity[key] || { plays: 0, ratingSum: 0, ratingCount: 0 };
        state.activity[key] = {
            plays: prev.plays + 1,
            ratingSum: prev.ratingSum,
            ratingCount: prev.ratingCount,
        };

        try {
            this._saveLocalState(state);
        } catch (e) {
            return { success: false, error: 'Could not persist local play count.' };
        }

        const merged = this._mergeLevelMeta(local || archived, Boolean(local));
        return {
            success: true,
            playcount: merged.playcount,
            local_playcount: merged.local_playcount,
        };
    }

    async submitReview(levelId, rating) {
        const numId = Number(levelId);
        const numRating = Number(rating);
        if (!Number.isInteger(numId) || numId <= 0) {
            return { success: false, error: 'Invalid level ID.' };
        }
        if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
            return { success: false, error: 'Rating must be an integer between 1 and 5.' };
        }
        await this._ensureArchiveIndex();
        const state = cloneState(this._loadLocalState());

        const local = state.localLevels.find((l) => l.id === numId);
        const archived = this._archiveById ? this._archiveById.get(numId) : null;
        if (!local && !archived) {
            return { success: false, error: 'Level not found.' };
        }

        const key = String(numId);
        const prev = state.activity[key] || { plays: 0, ratingSum: 0, ratingCount: 0 };
        state.activity[key] = {
            plays: prev.plays,
            ratingSum: prev.ratingSum + numRating,
            ratingCount: prev.ratingCount + 1,
        };

        try {
            this._saveLocalState(state);
        } catch (e) {
            return { success: false, error: 'Could not persist local rating.' };
        }

        const merged = this._mergeLevelMeta(local || archived, Boolean(local));
        return {
            success: true,
            playcount: merged.playcount,
            ratingavg: merged.ratingavg,
            ratingcount: merged.ratingcount,
            local_playcount: merged.local_playcount,
            local_ratingcount: merged.local_ratingcount,
        };
    }

    // --- Export / Import of locally created levels and local activity ---

    exportLocalData() {
        const state = cloneState(this._loadLocalState());
        const exportId = generateExportId();

        // Remember this exportId locally so re-importing our own backup into
        // the same browser does not double-count local activity.
        state.appliedExportIds.push(exportId);
        if (state.appliedExportIds.length > MAX_APPLIED_EXPORT_IDS) {
            state.appliedExportIds = state.appliedExportIds.slice(-MAX_APPLIED_EXPORT_IDS);
        }
        try {
            this._saveLocalState(state);
        } catch (e) {
            // Exporting still works even if storage write fails.
        }

        return {
            format: EXPORT_FORMAT,
            schemaVersion: EXPORT_SCHEMA_VERSION,
            exportId,
            exportedAt: new Date().toISOString(),
            scope: 'browser-local',
            localLevels: state.localLevels.map((l) => ({ ...l })),
            activity: state.activity,
        };
    }

    async importLocalData(rawInput) {
        // Phase 1: Strict atomic validation (zero mutation on failure).
        let payload = rawInput;
        if (typeof rawInput === 'string') {
            if (rawInput.length > MAX_IMPORT_BYTES) {
                return { success: false, error: 'Import file exceeds 5 MB limit.' };
            }
            try {
                payload = JSON.parse(rawInput);
            } catch (e) {
                return { success: false, error: 'Import file is not valid JSON.' };
            }
        }
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
            return { success: false, error: 'Import data must be a JSON object.' };
        }
        if (payload.format !== EXPORT_FORMAT) {
            return { success: false, error: 'Unrecognized archive export format.' };
        }
        if (payload.schemaVersion !== EXPORT_SCHEMA_VERSION) {
            return { success: false, error: `Unsupported archive schema version: ${payload.schemaVersion}.` };
        }
        if (!Array.isArray(payload.localLevels)) {
            return { success: false, error: 'Import field "localLevels" must be an array.' };
        }
        if (payload.localLevels.length > MAX_IMPORT_LEVELS) {
            return { success: false, error: 'Import contains too many local levels.' };
        }
        if (
            !payload.activity ||
            typeof payload.activity !== 'object' ||
            Array.isArray(payload.activity)
        ) {
            return { success: false, error: 'Import field "activity" must be an object.' };
        }

        const validatedLevels = [];
        const importLevelIdsSeen = new Set();
        for (let i = 0; i < payload.localLevels.length; i += 1) {
            const rawLvl = payload.localLevels[i];
            const clean = sanitizeLocalLevelRecord(rawLvl);
            if (!clean) {
                return {
                    success: false,
                    error: `Invalid level entry at index ${i} (requires valid id, 3-16 alphanumeric name/creator, and valid <level> XML).`,
                };
            }
            if (importLevelIdsSeen.has(clean.id)) {
                return {
                    success: false,
                    error: `Duplicate level id ${clean.id} inside import file.`,
                };
            }
            importLevelIdsSeen.add(clean.id);
            validatedLevels.push(clean);
        }

        const validatedActivity = [];
        for (const [key, val] of Object.entries(payload.activity)) {
            if (!/^[1-9]\d*$/.test(key) || !Number.isSafeInteger(Number(key))) {
                return { success: false, error: `Invalid activity level id "${key}".` };
            }
            const cleanAct = sanitizeActivityRecord(val);
            if (!cleanAct) {
                return { success: false, error: `Invalid activity stats for level id ${key}.` };
            }
            validatedActivity.push([Number(key), cleanAct]);
        }

        const exportId =
            typeof payload.exportId === 'string' && payload.exportId.trim()
                ? payload.exportId.trim().slice(0, 64)
                : null;

        // Phase 2: Non-destructive merge onto a cloned copy of existing state.
        const archive = await this._ensureArchiveIndex();
        const archiveXmlMap = validatedLevels.length > 0 ? await this._ensureArchiveLevelsXml() : {};
        const nextState = cloneState(this._loadLocalState());

        const takenIds = new Set();
        const takenNamesLower = new Set();
        const existingByNameLower = new Map();
        let maxId = MIN_LOCAL_LEVEL_ID - 1;

        for (const a of archive) {
            takenIds.add(a.id);
            const low = a.level_name.toLowerCase();
            takenNamesLower.add(low);
            existingByNameLower.set(low, { id: a.id, xml: archiveXmlMap[String(a.id)] || '' });
            if (a.id > maxId) maxId = a.id;
        }
        for (const l of nextState.localLevels) {
            takenIds.add(l.id);
            const low = l.level_name.toLowerCase();
            takenNamesLower.add(low);
            existingByNameLower.set(low, { id: l.id, xml: l.xml });
            if (l.id > maxId) maxId = l.id;
        }

        const idRemap = new Map();
        let importedLevels = 0;
        let renamedLevels = 0;
        let reassignedIds = 0;
        let skippedDuplicates = 0;

        for (const imp of validatedLevels) {
            const lowerName = imp.level_name.toLowerCase();
            const existing = existingByNameLower.get(lowerName);
            if (
                existing &&
                normalizeXmlForCompare(existing.xml) === normalizeXmlForCompare(imp.xml)
            ) {
                skippedDuplicates += 1;
                idRemap.set(imp.id, existing.id);
                continue;
            }

            let assignedId = imp.id;
            if (assignedId < MIN_LOCAL_LEVEL_ID || takenIds.has(assignedId)) {
                maxId += 1;
                assignedId = maxId;
                reassignedIds += 1;
            } else if (assignedId > maxId) {
                maxId = assignedId;
            }
            takenIds.add(assignedId);
            idRemap.set(imp.id, assignedId);

            let assignedName = imp.level_name;
            let assignedXml = imp.xml;
            if (takenNamesLower.has(lowerName)) {
                assignedName = makeDisambiguatedName(imp.level_name, takenNamesLower);
                assignedXml = replaceXmlLevelName(imp.xml, assignedName);
                renamedLevels += 1;
            }
            takenNamesLower.add(assignedName.toLowerCase());
            existingByNameLower.set(assignedName.toLowerCase(), {
                id: assignedId,
                xml: assignedXml,
            });

            nextState.localLevels.push({
                id: assignedId,
                level_name: assignedName,
                creator_name: imp.creator_name,
                date_created: imp.date_created,
                xml: assignedXml,
            });
            importedLevels += 1;
        }

        let mergedActivityEntries = 0;
        let skippedActivitySnapshot = false;
        const alreadyApplied = Boolean(exportId && nextState.appliedExportIds.includes(exportId));
        if (alreadyApplied) {
            skippedActivitySnapshot = true;
        } else {
            const validTargetIds = new Set(takenIds);
            for (const [rawId, act] of validatedActivity) {
                const targetId = idRemap.has(rawId) ? idRemap.get(rawId) : rawId;
                if (!validTargetIds.has(targetId)) {
                    continue;
                }
                const key = String(targetId);
                const prev = nextState.activity[key] || { plays: 0, ratingSum: 0, ratingCount: 0 };
                nextState.activity[key] = {
                    plays: prev.plays + act.plays,
                    ratingSum: prev.ratingSum + act.ratingSum,
                    ratingCount: prev.ratingCount + act.ratingCount,
                };
                mergedActivityEntries += 1;
            }
            if (exportId) {
                nextState.appliedExportIds.push(exportId);
                if (nextState.appliedExportIds.length > MAX_APPLIED_EXPORT_IDS) {
                    nextState.appliedExportIds = nextState.appliedExportIds.slice(-MAX_APPLIED_EXPORT_IDS);
                }
            }
        }

        try {
            this._saveLocalState(nextState);
        } catch (e) {
            return {
                success: false,
                error: 'Could not write imported data to browser storage; existing data preserved.',
            };
        }

        return {
            success: true,
            importedLevels,
            renamedLevels,
            reassignedIds,
            skippedDuplicates,
            mergedActivityEntries,
            skippedActivitySnapshot,
        };
    }

    clearLocalData() {
        const fresh = emptyLocalState();
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.removeItem(STORAGE_KEY);
            }
        } catch (e) {
            // Ignore storage errors.
        }
        this._localState = fresh;
        this._notify();
    }
}

const localArchiveBackend = new LocalArchiveBackend();

if (typeof window !== 'undefined') {
    window.localArchiveBackend = localArchiveBackend;
}

export { LocalArchiveBackend, STORAGE_KEY, EXPORT_FORMAT, EXPORT_SCHEMA_VERSION, validateLevelXml };
export default localArchiveBackend;
