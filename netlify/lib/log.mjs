// Shared server logic for the vehicle log.
// State: { trips:{}, stops:{}, places:{}, months:{} }. Every item carries u (last-changed ms),
// so phones, computers and the server merge item by item: the newest change wins.

export const COLS = ["trips", "stops", "places", "months"];

export function newer(a, b) {
  return b && (!a || (b.u || 0) > (a.u || 0)) ? b : a;
}

export function merge(a = {}, b = {}) {
  const out = {};
  for (const c of COLS) {
    out[c] = { ...((a && a[c]) || {}) };
    for (const [k, v] of Object.entries((b && b[c]) || {})) {
      if (v && typeof v === "object") out[c][k] = newer(out[c][k], v);
    }
  }
  return out;
}

export function haversineKm(a, b) {
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const round1 = (n) => Math.round(n * 10) / 10;
const UA = "DFES-vehicle-log/1.0 (Netlify site; personal vehicle log sheet)";

// Driving distance along roads (OSRM). Falls back to straight line x 1.25 if routing is unreachable.
export async function roadKm(a, b, fetchFn = fetch) {
  if (haversineKm(a, b) < 0.05) return { km: 0, src: "road" };
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`;
    const r = await fetchFn(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(7000) });
    if (!r.ok) throw new Error("route " + r.status);
    const j = await r.json();
    const m = j && j.routes && j.routes[0] && j.routes[0].distance;
    if (typeof m !== "number") throw new Error("no route");
    return { km: round1(m / 1000), src: "road" };
  } catch {
    return { km: round1(haversineKm(a, b) * 1.25), src: "line" };
  }
}

// Town / suburb name for a position (OpenStreetMap Nominatim).
export async function placeName(lat, lon, fetchFn = fetch) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=14&addressdetails=1`;
    const r = await fetchFn(url, { headers: { "User-Agent": UA, "Accept-Language": "en-AU" }, signal: AbortSignal.timeout(7000) });
    if (!r.ok) throw new Error("geo " + r.status);
    const j = await r.json();
    const a = (j && j.address) || {};
    const town = a.town || a.village || a.hamlet || a.suburb || a.city || a.locality || a.municipality || a.county || "";
    return { town: String(town).slice(0, 60), road: String(a.road || "").slice(0, 80) };
  } catch {
    return { town: "", road: "" };
  }
}

// Add (or finish enriching) one tap. tap: {id, t: local ISO "2026-12-14T10:42:05+08:00", lat, lon, acc}
export async function addTap(state, tap, fetchFn = fetch) {
  const lat = Number(tap.lat), lon = Number(tap.lon);
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error("Bad position");
  const t = String(tap.t || "");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t)) throw new Error("Bad time");
  const id = /^[A-Za-z0-9_-]{1,40}$/.test(tap.id || "") ? tap.id : "s" + Date.now().toString(36);
  state.stops = state.stops || {};
  const existing = state.stops[id];
  if (existing && !existing.pending && !existing.del) return existing; // already done (retry from an offline queue)

  const date = t.slice(0, 10);
  const prev = Object.values(state.stops)
    .filter((s) => !s.del && s.id !== id && s.t && s.t.slice(0, 10) === date && s.t < t)
    .sort((x, y) => (x.t < y.t ? 1 : -1))[0];

  const here = { lat, lon };
  const [geo, route] = await Promise.all([
    placeName(lat, lon, fetchFn),
    prev ? roadKm(prev, here, fetchFn) : Promise.resolve(null),
  ]);

  const stop = {
    id, t, lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6,
    acc: isFinite(Number(tap.acc)) ? Math.round(Number(tap.acc)) : null,
    town: geo.town, road: geo.road,
    km: route ? route.km : 0, kmSrc: route ? route.src : null, prev: prev ? prev.id : null,
    // newer than any copy a phone already holds, even if the phone's clock runs ahead of the server's
    u: Math.max(Date.now(), ((existing && existing.u) || 0) + 1, (Number(tap.u) || 0) + 1),
  };
  // keep anything the person already set on this stop (purpose, type) if it was queued offline
  if (existing) for (const k of ["p", "ty", "kmOverride"]) if (existing[k] != null) stop[k] = existing[k];
  state.stops[id] = stop;
  return stop;
}
