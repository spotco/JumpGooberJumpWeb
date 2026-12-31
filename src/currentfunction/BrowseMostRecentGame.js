// BrowseMostRecentGame.js - Paginated online level browser (most recent).
// Mirrors currentfunction/BrowseMostRecentGame.as.

import BrowseMostPlayedGame from './BrowseMostPlayedGame.js';
import OnlineBackend from '../backend/OnlineBackend.js';

export default class BrowseMostRecentGame extends BrowseMostPlayedGame {
    constructor(main) {
        super(main);
    }

    async fetchLevelList(offset) {
        return OnlineBackend.getRecent(offset);
    }

    getXMLListURL() {
        return `${this.main.constructor.ONLINE_DB_URL}getrecent.php`;
    }

    getSelectionDisplayMode() {
        return true;
    }
}
