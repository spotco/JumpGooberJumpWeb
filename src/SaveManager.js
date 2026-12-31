// SaveManager.js - SharedObject-compatible localStorage wrapper.

export default class SaveManager {
    constructor(key) {
        this.key = key;
        this.data = this._load();
    }

    verifysave(levelsUnlocked = false) {
        if (levelsUnlocked) {
            this.data.world1 = 12;
            this.data.world2 = 12;
            this.data.world3 = 12;
        }
        if (!this.data.world1 || !this.data.world2 || !this.data.world3) {
            if (!this.data.world1) {
                this.data.world1 = 1;
            }
            if (!this.data.world2) {
                this.data.world2 = 1;
            }
            if (!this.data.world3) {
                this.data.world3 = 1;
            }
        }
        this.flush();
    }

    flush() {
        try {
            window.localStorage.setItem(this.key, JSON.stringify(this.data));
        } catch (error) {
            console.warn('Unable to persist Jump Goober Jump save data.', error);
        }
    }

    _load() {
        try {
            const raw = window.localStorage.getItem(this.key);
            if (!raw) {
                return {};
            }
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (error) {
            console.warn('Unable to read Jump Goober Jump save data.', error);
            return {};
        }
    }
}
