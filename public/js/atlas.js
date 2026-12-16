// One button per record. Even repeated visits to the same branch keep their own
// notes and dates. Never merge by display name or include circle-only records.
export function memories(rows, uid, filter, search) {
    if (!uid) return [];
    const terms = search.trim().toLowerCase().split(/\s+/);
    return rows.filter(row => {
        if (row.uid !== uid || ![undefined, null, 'visited', 'wishlist'].includes(row.status)) return false;
        if (filter === 'love' && (row.status === 'wishlist' || row.user_rating !== 3)) return false;
        if (filter === 'saved' && row.status !== 'wishlist') return false;
        const haystack = [row.name, row.address, row.notes, row.tags, row.order_items]
            .flat().filter(value => typeof value === 'string').join(' ').toLowerCase();
        return terms.every(term => haystack.includes(term));
    });
}

export function located(row) {
    return Number.isFinite(row?.lat) && Math.abs(row.lat) <= 90 &&
        Number.isFinite(row.lng) && Math.abs(row.lng) <= 180;
}

// North up, equal local scale on both axes. Unwrap around the largest gap
// in longitude so visits on opposite sides of the date line can sit together.
export function positions(rows, width, height) {
    const points = rows.filter(located);
    if (!points.length) return [];
    const longitudes = points.map(p => p.lng).sort((a,b) => a-b);
    let west = longitudes[0], gap = west + 360 - longitudes.at(-1);
    longitudes.forEach((lng, i) => {
        const delta = lng - longitudes[i - 1];
        if (delta > gap) {
            west = lng;
            gap = delta;
        }
    });
    const latitudes = points.map(p => p.lat);
    const north = Math.max(...latitudes), south = Math.min(...latitudes);
    const ratio = Math.cos((north + south) * Math.PI / 360);
    const east = lng => (lng < west ? lng + 360 : lng) - west;
    const spanX = Math.max(...longitudes.map(east)) * ratio, spanY = north - south;
    const fit = spanX || spanY ? Math.min(width / spanX, height / spanY) : 0;
    return rows.map((p, index) => {
        if (!located(p)) return null;
        return { index, x: width/2 + (east(p.lng)*ratio - spanX/2)*fit, y: height/2 + ((north+south)/2 - p.lat)*fit };
    }).filter(Boolean);
}
