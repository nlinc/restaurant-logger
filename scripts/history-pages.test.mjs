import assert from 'node:assert/strict';
import test from 'node:test';
import { HistoryPages, LIVE_LIMIT, PAGE_LIMIT } from '../public/js/history-pages.js';
import { planPlaceChange } from '../public/js/saved-places.js';

const row = (id, status = 'wishlist', uid = 'owner') => ({
    id: String(id),
    data: () => ({ uid, status, visited_at: { seconds: 42, nanoseconds: 1 }, id: 'spoof' })
});
function page(start, length, status, metadata = {}) {
    return { docs: Array.from({ length }, (_, i) => row(start + i, status)), metadata };
}
function session() {
    const pages = new HistoryPages('owner');
    pages.receiveLive(page(1, 100));
    return pages;
}

test('one request per explicit action, shared raw cursor across ties and filtered pages', async () => {
    assert.equal(LIVE_LIMIT, 100);
    assert.equal(PAGE_LIMIT, 25);
    const pages = new HistoryPages('owner');
    pages.receiveLive(page(1, 99));
    let reads = 0;
    const read = async (uid, cursor, size) => {
        assert.equal(uid, 'owner');
        assert.equal(size, 25);
        assert.equal(cursor.id, String(100 + reads * 25));
        return reads++ === 0 ? page(101, 25, 'recommended') : page(126, 1);
    };
    assert.equal(await pages.load(read), false);
    pages.receiveLive(page(1, 100));
    assert.equal(reads, 0);
    const first = pages.load(read);
    assert.equal(await pages.load(read), false);
    assert.ok(await first);
    assert.equal(reads, 1);
    assert.deepEqual(pages.lastPage, { saved: 0, visits: 0 });
    assert.ok(await pages.load(read));
    assert.equal(pages.visible([])[0].id, '126');
    assert.equal(await pages.load(read), false);
    assert.equal(reads, 2);
});

test('cached, rejected, foreign and pending pages never replace rows or mark end', async () => {
    const pages = session();
    await pages.load(() => page(101, 25));
    const before = pages.visible([]);
    for (const read of [
        () => page(126, 0, null, { fromCache: true }),
        () => page(126, 2, null, { hasPendingWrites: true }),
        () => { throw new Error('offline'); },
        () => ({ docs: [row(126), row(127, 'visited', 'other')], metadata: {} })
    ]) {
        assert.equal(await pages.load(read), false);
        assert.ok(pages.error);
        assert.equal(pages.cursor.id, '125');
        assert.deepEqual(pages.visible([]), before);
    }
    assert.ok(await pages.load(() => page(126, 1, null)));
    assert.deepEqual(pages.lastPage, { saved: 0, visits: 1 });
    assert.equal(pages.error, false);
});

test('live wins by document ID, unstable snapshots pause and boundary shifts invalidate', async () => {
    const pages = session();
    await pages.load(() => page(101, 25));
    const live = { uid: 'owner', id: '101', status: 'visited' };
    const visible = pages.visible([live, { uid: 'other', id: 'foreign' }]);
    assert.equal(visible.length, 25);
    assert.equal(visible[0], live);
    pages.receiveLive(page(1, 12, null, { fromCache: true }));
    assert.equal(pages.ready, false);
    assert.equal(pages.visible([]).length, 25);
    pages.receiveLive(page(1, 100));
    assert.equal(pages.cursor.id, '125');
    let resume;
    const delayed = pages.load(() => new Promise(resolve => { resume = resolve; }));
    pages.receiveLive(page(2, 100));
    resume(page(126, 25));
    assert.equal(await delayed, false);
    assert.equal(pages.cursor.id, '101');
    assert.deepEqual(pages.visible([]), []);
    const shifted = page(2, 100);
    shifted.docs.at(-1).data = () => ({ visited_at: { seconds: 42, nanoseconds: 2 } });
    await pages.load(() => page(102, 2));
    pages.receiveLive(shifted);
    assert.equal(pages.cursor, shifted.docs.at(-1));
    assert.equal(pages.older.size, 0);
});

test('stale Saved action cannot append another visit, but a fresh direct visit can', () => {
    const saved = { uid: 'owner', status: 'visited' };
    const visit = { uid: 'owner', status: 'visited', user_rating: 3 };
    assert.deepEqual(planPlaceChange(saved, visit, { fromWishlist: { status: 'wishlist' } }), { result: 'changed_wishlist' });
    assert.deepEqual(planPlaceChange(saved, visit), { create: visit });
    const linked = { ...saved, source: 'ai_recommendation', acted_at: { toMillis: () => 10 } };
    assert.deepEqual(planPlaceChange(linked, visit, { fromWishlist: { status: 'wishlist' }, chosenAt: 10 }), { result: 'saved' });
});

test('exact page boundaries require an explicit empty read to prove the end', async () => {
    for (const n of [99, 100, 101, 124, 125, 126, 175, 179]) {
        const pages = new HistoryPages('owner');
        const live = page(1, Math.min(n, LIVE_LIMIT));
        pages.receiveLive(live);
        let reads = 0;
        const read = (uid, cursor, size) => {
            reads++;
            return page(+cursor.id + 1, Math.min(size, n - +cursor.id));
        };
        while (pages.cursor) {
            assert.ok(reads < 4);
            assert.ok(await pages.load(read));
        }
        assert.equal(reads, Math.floor((n - 100) / 25) + 1);
        assert.equal(pages.visible(live.docs.map(doc => ({ ...doc.data(), id: doc.id }))).length, n);
        assert.equal(await pages.load(read), false);
    }
});

test('older cards protect the selected branch and merge fresh notes without overwriting a receipt', () => {
    const card = { uid: 'u', name: 'Diner', address: 'North', status: 'wishlist', olderCard: true };
    const saved = { ...card, notes: 'Fresh note', order_items: ['Existing order'] };
    const visit = { uid: 'u', notes: 'Dinner', tags: [], status: 'visited' };
    const options = { fromWishlist: card };
    assert.equal(planPlaceChange({ ...saved, address: 'South' }, visit, options).result, 'changed_wishlist');
    assert.equal(planPlaceChange(saved, visit, options).patch.notes, 'Fresh note\nDinner');
    const receipt = { ...visit, receipt: { total_amount: 1 } };
    assert.equal(planPlaceChange(saved, receipt, options).result, 'existing_order');
    assert.equal(planPlaceChange(saved, receipt, { ...options, chosenAt: 1 }).create.circle_id, null);
    assert.throws(() => planPlaceChange({ ...saved, uid: 'other' }, visit, options));
});

test('a moved boundary drops a completed page and never triggers a refill', async () => {
    const pages = session();
    await pages.load(() => page(101, 2));
    pages.receiveLive(page(1, 100));
    assert.equal(pages.older.size, 2);
    pages.receiveLive(page(2, 100));
    assert.equal(pages.reset, true);
    assert.equal(pages.older.size, 0);
    assert.equal(pages.cursor.id, '101');
    await pages.load(() => page(102, 1));
    assert.equal(pages.reset, false);
});
