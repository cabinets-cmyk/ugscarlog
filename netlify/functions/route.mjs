// GET /api/route?a=lat,lon&b=lat,lon  -> {km, src}
// Used when a stop is added or removed and a leg's road distance needs working out again.
import { roadKm } from "../lib/log.mjs";

const pt = (s) => {
  const [lat, lon] = String(s || "").split(",").map(Number);
  return isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
};

export default async (req) => {
  const q = new URL(req.url).searchParams;
  const a = pt(q.get("a")), b = pt(q.get("b"));
  if (!a || !b) return new Response("Bad points", { status: 400 });
  return Response.json(await roadKm(a, b), { headers: { "cache-control": "public, max-age=86400" } });
};

export const config = { path: "/api/route" };
