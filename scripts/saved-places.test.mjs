import assert from 'node:assert/strict';
import test from 'node:test';
import { isSavedCheckin, matchesPendingVisit, personalAddress, planPlaceChange, sameBranch } from '../public/js/saved-places.js';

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

const pick = {
    place_id: 'north', saved_place_id: 'saved', name: 'Bistro', address: '1 River St', chosen_at: 21
};

test('visit confirmation requires the same branch, including when names match', () => {
    assert.equal(matchesPendingVisit({ place_id: 'north' }, pick), true);
    assert.equal(matchesPendingVisit({ id: 'saved' }, pick), true);
    assert.equal(matchesPendingVisit({ ...pick, id: 'saved', place_id: 'south' }, pick), false);
    assert.equal(matchesPendingVisit(pick, null), false);
    assert.equal(matchesPendingVisit(pick, { ...pick, chosen_at: null }), false);
});

test('temporary receipt IDs require both name and complete matching address', () => {
    const scan = { place_id: 'scanned_42', name: ' BISTRO ', address: '1 river  st' };
    assert.equal(matchesPendingVisit(scan, pick), true);
    for (const address of ['', '2 River St', '1 River', '1 River St #2']) {
        assert.equal(matchesPendingVisit({ ...scan, address }, pick), false);
    }
    assert.equal(matchesPendingVisit({ ...scan, name: 'Bistros' }, pick), false);
    assert.equal(matchesPendingVisit({ ...scan, address: '' }, { ...pick, address: '' }), false);
});

test('confirmed manual visit keeps personal details and the durable retry marker together', () => {
    const input = { ...rating, notes: 'Dinner', tags: ['quiet'] };
    const { patch } = planPlaceChange(wishlist, input, { chosenAt: 21 });
    const committed = { ...wishlist, ...patch };
    assert.equal(committed.notes, 'Bring a jacket\nDinner');
    assert.deepEqual(committed.tags, ['patio', 'quiet']);
    assert.deepEqual(committed.receipt, wishlist.receipt);
    assert.equal(committed.circle_id, null);
    assert.ok(isSavedCheckin(committed, 21));
    for (const feedback of [false, true]) {
        assert.deepEqual(planPlaceChange(committed, input, { chosenAt: 21, feedback }), { result: 'saved' });
    }
    assert.deepEqual(planPlaceChange(committed, visit), { create: visit });
    assert.deepEqual(planPlaceChange(committed, rating, { chosenAt: 22 }), { create: rating });
});

test('confirmed receipt keeps its retry identity even when an earlier order needs its own row', () => {
    const input = { ...rating, notes: 'Dinner', receipt: { notes: 'Soup' }, order_items: ['Soup'], total_amount: 0 };
    const { create } = planPlaceChange(wishlist, input, { chosenAt: 21 });
    assert.deepEqual(create, { ...input, circle_id: null });
    assert.ok(isSavedCheckin(create, 21));
    const empty = { ...wishlist, receipt: null, order_items: [], total_amount: null };
    const { patch } = planPlaceChange(empty, input, { chosenAt: 21 });
    assert.ok(isSavedCheckin(patch, 21));
    assert.equal(patch.total_amount, 0);
    assert.equal(patch.notes, 'Bring a jacket\nDinner');
    assert.deepEqual(patch.receipt, input.receipt);
});

test('Saved and history only label the owner’s string address, including legacy rows', () => {
    const row = { uid: 'owner', address: '  1 River St, Suite 2  ' };
    assert.equal(personalAddress(row, 'owner'), '1 River St, Suite 2');
    assert.equal(personalAddress(row, 'friend'), '');
    assert.equal(personalAddress({}, undefined), '');
    for (const address of [undefined, null, 42, {}, '  ']) {
        assert.equal(personalAddress({ ...row, address }, 'owner'), '');
    }
});

test('visit counts respect conflicting branch IDs and insufficient legacy details', () => {
    const north = { name: 'Bistro', place_id: 'north', address: '1 River St' };
    assert.equal(sameBranch(north, { ...north, place_id: 'south' }), false);
    assert.equal(sameBranch(north, { ...north, address: '1 River Street' }), true);
    assert.equal(sameBranch(north, { name: 'Bistro', address: '2 River St' }), false);
    assert.equal(sameBranch(north, { name: 'Bistro', address: '1 River St' }), true);
    assert.equal(sameBranch({ name: 'Bistro' }, { name: 'Bistro' }), false);
    assert.equal(sameBranch({ name: '松', address: '西' }, { name: '梅', address: '東' }), false);
});
