// Only use a verified place's numeric tier. A pending choice has already
// passed this check when stored and carries no model price string.
export function recommendationPrice(rec, fromPending = false) {
    const tier = rec?.price_level;
    if (typeof rec?.place_id !== 'string' || !rec.place_id.trim() || rec.place_id.startsWith('scanned_')) return null;
    if (!fromPending && rec.verified !== true) return null;
    return Number.isInteger(tier) && tier >= 1 && tier <= 4 ? tier : null;
}

// Highlight only when it helps distinguish one returned pick from another.
export function canHighlightPrice(recommendations) {
    const count = recommendations.filter(rec => recommendationPrice(rec) === 1).length;
    return count > 0 && count < recommendations.length;
}

// A generated explanation can contradict the place tier or promise a bill.
export function recommendationReason(rec) {
    const text = typeof rec?.reasoning === 'string' ? rec.reasoning : '';
    return /[$€£¥]|\b(?:budget\w*|pric\w*|afford\w*|cheap\w*|cost\w*|inexpensive|expensive|dollars?|bill|wallet|fits your settings)\b/i.test(text)
        ? '' : text;
}

// Only show an address from the signed-in diner’s own record.
export function personalAddress(place, uid) {
    return uid && place?.uid === uid && typeof place.address === 'string' ? place.address.trim() : '';
}

// Scans have temporary IDs. Never infer a branch from a name alone or
// override two conflicting Places IDs with a text match.
export function sameBranch(place, other, savedId) {
    if (!place || !other) return false;
    const stable = id => typeof id === 'string' && id.trim() && !id.startsWith('scanned_');
    if (stable(place.place_id) && stable(other.place_id)) {
        return place.place_id === other.place_id;
    }
    if (place.id && place.id === savedId) return true;
    const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const same = key => normalize(place[key]) !== '' && normalize(place[key]) === normalize(other[key]);
    return same('name') && same('address');
}

export function matchesPendingVisit(place, pending) {
    return Number.isFinite(pending?.chosen_at) && sameBranch(place, pending, pending.saved_place_id);
}

// Only a pending choice carries a stable choice time through retries and reloads.
// Use the existing action timestamp, leaving visited_at as the server log time.
export function isSavedCheckin(saved, chosenAt) {
    return Number.isFinite(chosenAt) && saved.status === 'visited'
        && saved.source === 'ai_recommendation' && saved.acted_at?.toMillis?.() === chosenAt;
}

// Decide from the transaction's current document, never the rendered card.
export function planPlaceChange(saved, payload, { feedback = false, chosenAt, fromWishlist = null } = {}) {
    if (saved.uid !== payload.uid) throw new Error('This place belongs to another account.');
    if (isSavedCheckin(saved, chosenAt)) return { result: 'saved' };

    // A stale Saved card (including a retry after a lost acknowledgement)
    // must not silently become a second visit.
    if (fromWishlist && (saved.status !== 'wishlist' || ['place_id', 'name', 'address'].some(
        key => fromWishlist[key] !== saved[key]
    ))) return { result: 'changed_wishlist' };

    if (!saved.status || saved.status === 'visited') {
        if (payload.status === 'visited') return { create: payload };
        return { result: payload.status === 'dismissed' ? 'kept_visit' : 'already_visited' };
    }
    if (saved.status === 'wishlist') {
        if (payload.status !== 'visited') return { result: 'kept_wishlist' };

        // One record only holds one receipt. Keep the old order intact when
        // the form supplies a separate one, without widening its audience.
        if (payload.receipt && (saved.receipt || saved.order_items?.length || saved.total_amount != null)) {
            // An unlinked second order cannot be retried safely from a one-shot page.
            if (fromWishlist?.olderCard && !Number.isFinite(chosenAt)) return { result: 'existing_order' };
            return { create: { ...payload, circle_id: null } };
        }

        // Retain the original visibility, place details, notes and order. A quick
        // rating supplies no new personal fields. A direct log can add to them.
        const patch = { status: 'visited', user_rating: payload.user_rating, visited_at: payload.visited_at };
        if (feedback || Number.isFinite(chosenAt)) {
            patch.source = payload.source;
            patch.acted_at = payload.acted_at;
        }
        if (!feedback) {
            if (payload.notes && payload.notes !== saved.notes) {
                patch.notes = [saved.notes, payload.notes].filter(Boolean).join('\n');
            }
            if (payload.tags.length) patch.tags = [...new Set([...(saved.tags || []), ...payload.tags])];
            if (payload.receipt) {
                patch.receipt = payload.receipt;
                patch.order_items = payload.order_items;
                patch.total_amount = payload.total_amount;
            }
        }
        return { patch };
    }
    if (!['recommended', 'dismissed'].includes(saved.status)) throw new Error('Unknown saved place status.');
    return { patch: payload };
}
