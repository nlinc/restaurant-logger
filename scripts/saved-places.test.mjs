import assert from 'node:assert/strict';
import test from 'node:test';
import { planPlaceChange } from '../public/js/saved-places.js';

const wishlist = {
    uid: 'owner', status: 'wishlist', notes: 'Bring a jacket', tags: ['patio'],
    receipt: { restaurant_name: 'Test' }, order_items: ['Tea'], total_amount: 0, circle_id: null
};
const visit = {
    uid: 'owner', status: 'visited', notes: '', tags: [], user_rating: 3, visited_at: 22,
    receipt: null, order_items: [], total_amount: null, circle_id: 'new-circle'
};
const rating = { ...visit, source: 'ai_recommendation', acted_at: { toMillis: () => 21 }, tags: ['cafe'] };

test('recommendation save and dismissal never replace a wishlist or an earlier visit', () => {
    for (const status of ['wishlist', 'dismissed']) {
        const suggestion = { ...rating, status, notes: 'Nearby' };
        assert.deepEqual(planPlaceChange(wishlist, suggestion, { feedback: true }), { result: 'kept_wishlist' });
        for (const previous of ['visited', undefined, null]) {
            assert.deepEqual(planPlaceChange({ ...wishlist, status: previous }, suggestion, { feedback: true }),
                { result: status === 'wishlist' ? 'already_visited' : 'kept_visit' });
        }
    }
});

test('pending rating only changes check-in fields and a replay differs from a repeat visit', () => {
    const options = { feedback: true, chosenAt: 21 };
    const { patch } = planPlaceChange(wishlist, rating, options);
    assert.deepEqual(patch, {
        status: 'visited', user_rating: 3, visited_at: 22, source: rating.source, acted_at: rating.acted_at
    });
    const saved = { ...wishlist, ...patch };
    assert.deepEqual(planPlaceChange(saved, rating, options), { result: 'saved' });
    assert.deepEqual(planPlaceChange(saved, rating, { ...options, chosenAt: 23 }), { create: rating });
    assert.deepEqual(planPlaceChange(saved, visit), { create: visit });
});

test('direct log preserves the latest wishlist data and appends supplied details only', () => {
    const { patch } = planPlaceChange(wishlist, visit);
    assert.deepEqual(patch, { status: 'visited', user_rating: 3, visited_at: 22 });
    const additions = { ...visit, notes: 'Great meal', tags: ['patio', 'quiet'] };
    assert.deepEqual(planPlaceChange(wishlist, additions).patch,
        { ...patch, notes: 'Bring a jacket\nGreat meal', tags: ['patio', 'quiet'] });
    const receipt = { ...visit, order_items: ['Soup'], total_amount: 0, receipt: { notes: 'Nice' } };
    assert.deepEqual(planPlaceChange(wishlist, receipt), { create: { ...receipt, circle_id: null } });
    assert.deepEqual(planPlaceChange({ ...wishlist, order_items: [], receipt: null, total_amount: null }, receipt).patch,
        { ...patch, order_items: ['Soup'], total_amount: 0, receipt: receipt.receipt });
});

test('a different owner or unknown status cannot be converted', () => {
    assert.throws(() => planPlaceChange({ ...wishlist, uid: 'other' }, visit), /account/);
    assert.throws(() => planPlaceChange({ ...wishlist, status: 'other' }, visit), /status/);
});
