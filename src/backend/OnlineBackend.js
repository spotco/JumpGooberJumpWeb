// OnlineBackend.js - Pluggable online level backend contract.
//
// The original Flash game used PHP endpoints in misc/web/:
//   getbyid.php, getbyname.php, getmostplayed.php, getnumlevels.php,
//   getrandomid.php, getrecent.php, submit.php, submitreview.php,
//   updateplaycount.php
//
// Canonical data contracts:
//   LevelMeta: { id, level_name, creator_name, date_created, playcount, ratingavg, ratingcount }
//   LevelFull: { ...LevelMeta, level_data } (XML string)
//
// Usage:
//   import OnlineBackend from '../backend/OnlineBackend.js';
//   OnlineBackend.setImplementation(myMockOrRestImpl);
//   const levels = await OnlineBackend.getRecent(0);

function extractXmlLevelName(xml) {
    if (typeof xml !== 'string') {
        return '';
    }
    const match = xml.match(/<level\b[^>]*\bname="([^"]*)"/i);
    return match ? match[1] : '';
}

function normalizeMeta(raw) {
    if (!raw || typeof raw !== 'object') {
        return null;
    }
    return {
        ...raw,
        id: raw.id,
        level_name: raw.level_name ?? raw.name ?? '',
        creator_name: raw.creator_name ?? raw.creator ?? 'Anonymous',
        date_created: raw.date_created ?? '',
        playcount: Number(raw.playcount ?? 0) || 0,
        ratingavg: Number(raw.ratingavg ?? 0) || 0,
        ratingcount: Number(raw.ratingcount ?? 0) || 0,
    };
}

class OnlineBackend {
    static _impl = null;

    static setImplementation(impl) {
        this._impl = impl || null;
    }

    static resetImplementation() {
        this._impl = null;
    }

    static isConfigured() {
        return Boolean(this._impl);
    }

    static getImplementation() {
        return this._impl;
    }

    static isLocalMode() {
        return Boolean(this._impl && this._impl.isLocalArchive === true);
    }

    static _warn(method) {
        console.warn(`[OnlineBackend] ${method} is stubbed - no backend configured`);
    }

    // Mirrors getrecent.php - returns recent levels, 5 per page.
    static async getRecent(offset = 0) {
        if (this._impl && typeof this._impl.getRecent === 'function') {
            const list = await this._impl.getRecent(offset);
            return Array.isArray(list) ? list.map(normalizeMeta).filter(Boolean) : [];
        }
        this._warn('getRecent');
        return [];
    }

    // Mirrors getmostplayed.php - returns most-played levels, 5 per page.
    static async getMostPlayed(offset = 0) {
        if (this._impl && typeof this._impl.getMostPlayed === 'function') {
            const list = await this._impl.getMostPlayed(offset);
            return Array.isArray(list) ? list.map(normalizeMeta).filter(Boolean) : [];
        }
        this._warn('getMostPlayed');
        return [];
    }

    // Mirrors getbyname.php - search levels by name, 5 per page.
    static async getByName(name, offset = 0) {
        if (this._impl && typeof this._impl.getByName === 'function') {
            const list = await this._impl.getByName(name, offset);
            return Array.isArray(list) ? list.map(normalizeMeta).filter(Boolean) : [];
        }
        this._warn('getByName');
        return [];
    }

    // Mirrors getbyid.php - get a single level by ID.
    // Returns LevelFull ({ ...LevelMeta, level_data }) or null.
    static async getById(id) {
        if (this._impl && typeof this._impl.getById === 'function') {
            const res = await this._impl.getById(id);
            if (res === null || res === undefined) {
                return null;
            }
            if (typeof res === 'string') {
                return {
                    id,
                    level_name: extractXmlLevelName(res),
                    creator_name: 'Anonymous',
                    date_created: '',
                    playcount: 0,
                    ratingavg: 0,
                    ratingcount: 0,
                    level_data: res,
                };
            }
            if (typeof res === 'object') {
                const levelData = res.level_data ?? res.xml ?? res.levelXml ?? '';
                const meta = normalizeMeta({
                    ...res,
                    id: res.id ?? id,
                    level_name: res.level_name ?? res.name ?? extractXmlLevelName(levelData),
                });
                return {
                    ...meta,
                    level_data: levelData,
                };
            }
            return null;
        }
        this._warn('getById');
        return null;
    }

    // Mirrors getrandomid.php - get random LevelMeta or null.
    static async getRandomId() {
        if (this._impl && typeof this._impl.getRandomId === 'function') {
            const res = await this._impl.getRandomId();
            return normalizeMeta(res);
        }
        this._warn('getRandomId');
        return null;
    }

    // Mirrors getnumlevels.php - get total playable level count, or null when offline/unconfigured.
    static async getNumLevels() {
        if (this._impl && typeof this._impl.getNumLevels === 'function') {
            const count = await this._impl.getNumLevels();
            if (count === null || count === undefined || Number.isNaN(Number(count))) {
                return null;
            }
            return Math.trunc(Number(count));
        }
        this._warn('getNumLevels');
        return null;
    }

    // Mirrors submit.php - submit a new level.
    // Accepts { level_name, creator_name, level_data } or legacy { name, creator, levelXml }.
    // Returns { success: boolean, id?: number, message?: string, status?: number, error?: string }.
    static async submitLevel(data = {}) {
        const normalized = {
            ...data,
            level_name: data.level_name ?? data.name ?? '',
            creator_name: data.creator_name ?? data.creator ?? 'Anonymous',
            level_data: data.level_data ?? data.levelXml ?? data.xml ?? '',
        };
        if (this._impl && typeof this._impl.submitLevel === 'function') {
            const res = await this._impl.submitLevel(normalized);
            if (res && typeof res === 'object') {
                return res;
            }
            return { success: Boolean(res) };
        }
        this._warn('submitLevel');
        return { success: false, error: 'Online submission is not available.' };
    }

    // Mirrors submitreview.php - submit a rating for a level.
    // Returns { success: boolean, error?: string, playcount?: number, ratingavg?: number, ratingcount?: number }.
    static async submitReview(levelId, rating, review = '') {
        if (this._impl && typeof this._impl.submitReview === 'function') {
            const res = await this._impl.submitReview(levelId, rating, review);
            if (res && typeof res === 'object') {
                return res;
            }
            return { success: Boolean(res) };
        }
        this._warn('submitReview');
        return { success: false, error: 'Backend not configured' };
    }

    // Mirrors updateplaycount.php - increment play count for a level.
    // Returns { success: boolean, error?: string }.
    static async updatePlayCount(levelId) {
        if (this._impl && typeof this._impl.updatePlayCount === 'function') {
            const res = await this._impl.updatePlayCount(levelId);
            if (res && typeof res === 'object') {
                return res;
            }
            return { success: res === undefined ? true : Boolean(res) };
        }
        this._warn('updatePlayCount');
        return { success: false, error: 'Backend not configured' };
    }
}

if (typeof window !== 'undefined') {
    window.OnlineBackend = OnlineBackend;
}

export default OnlineBackend;
