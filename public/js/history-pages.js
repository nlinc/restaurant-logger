// A single owner session shares one cursor between Saved and Activity.
// Keep these one-shot results out of the live history used for other views.
export const LIVE_LIMIT = 100;
export const PAGE_LIMIT = 25;

function unstable(snapshot) {
    return snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites;
}

export class HistoryPages {
    constructor(uid) {
        this.uid = uid;
        this.older = new Map();
        this.liveIds = new Set();
        this.ready = false;
        this.loading = false;
        this.cursor = null;
        this.lastPage = null;
        this.error = false;
        this.version = 0;
    }

    receiveLive(snapshot) {
        if (unstable(snapshot)) {
            this.ready = false;
            this.version++;
            return;
        }
        const docs = snapshot.docs;
        const last = docs.at(-1);
        // Compare ordered membership as well as the timestamp at the boundary.
        const boundary = JSON.stringify([docs.map(doc => doc.id), last?.data().visited_at]);
        this.ready = true;
        if (boundary === this.boundary) return;
        this.boundary = boundary;
        this.version++;
        this.liveIds = new Set(docs.map(doc => doc.id));
        this.reset = !!this.lastPage || this.loading;
        this.older.clear();
        this.lastPage = null;
        this.error = false;
        this.cursor = docs.length === LIVE_LIMIT ? last : null;
    }

    visible(live) {
        const byId = new Map();
        for (const row of live) if (row.uid === this.uid) byId.set(row.id, row);
        for (const [id, row] of this.older) if (!byId.has(id)) byId.set(id, row);
        return [...byId.values()];
    }

    async load(readPage) {
        if (this.loading || !this.ready || !this.cursor) return false;
        const version = this.version;
        this.loading = true;
        this.error = false;
        try {
            const snapshot = await readPage(this.uid, this.cursor, PAGE_LIMIT);
            if (version !== this.version) return false;
            if (unstable(snapshot) || snapshot.docs.length > PAGE_LIMIT) {
                throw new Error('Incomplete history page');
            }
            const rows = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
            if (rows.some(row => row.uid !== this.uid)) throw new Error('Unexpected owner');
            const counts = { saved: 0, visits: 0 };
            for (const row of rows) {
                if (this.liveIds.has(row.id) || this.older.has(row.id)) continue;
                if (row.status === 'wishlist') counts.saved++;
                else if (!row.status || row.status === 'visited') counts.visits++;
                else continue;
                this.older.set(row.id, row);
            }
            // Advance by the last raw document, even when no cards matched.
            this.cursor = rows.length === PAGE_LIMIT ? snapshot.docs.at(-1) : null;
            this.reset = false;
            this.lastPage = counts;
            return true;
        } catch {
            if (version === this.version) this.error = true;
            return false;
        } finally {
            this.loading = false;
        }
    }
}
