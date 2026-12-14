// Only a pending choice carries a stable choice time through retries and reloads.
// Use the existing action timestamp, leaving visited_at as the server log time.
export function isSavedCheckin(saved, chosenAt) {
    return Number.isFinite(chosenAt) && saved.status === 'visited'
        && saved.source === 'ai_recommendation' && saved.acted_at?.toMillis?.() === chosenAt;
}

// Decide from the transaction's current document, never the rendered card.
export function planPlaceChange(saved, payload, { feedback = false, chosenAt } = {}) {
    if (saved.uid !== payload.uid) throw new Error('This place belongs to another account.');
    if (isSavedCheckin(saved, chosenAt)) return { result: 'saved' };

    if (!saved.status || saved.status === 'visited') {
        if (payload.status === 'visited') return { create: payload };
        return { result: payload.status === 'dismissed' ? 'kept_visit' : 'already_visited' };
    }
    if (saved.status === 'wishlist') {
        if (payload.status !== 'visited') return { result: 'kept_wishlist' };

        // One record only holds one receipt. Keep the old order intact when
        // the form supplies a separate one, without widening its audience.
        if (payload.receipt && (saved.receipt || saved.order_items?.length || saved.total_amount != null)) {
            return { create: { ...payload, circle_id: null } };
        }

        // Retain the original visibility, place details, notes and order. A quick
        // rating supplies no new personal fields. A direct log can add to them.
        const patch = { status: 'visited', user_rating: payload.user_rating, visited_at: payload.visited_at };
        if (feedback) {
            patch.source = payload.source;
            patch.acted_at = payload.acted_at;
        } else {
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
