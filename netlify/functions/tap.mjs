// POST /api/tap  {id, t, lat, lon, acc}
// Saves a location tap, names the place and works out the road distance from the previous tap that day.
import { getStore } from "@netlify/blobs";
import { addTap, merge } from "../lib/log.mjs";

export default async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const tap = await req.json().catch(() => null);
  if (!tap) return new Response("Bad data", { status: 400 });
  const store = getStore({ name: "vehicle-log", consistency: "strong" });
  const state = merge({}, (await store.get("log", { type: "json" })) || {});
  try {
    const stop = await addTap(state, tap);
    await store.setJSON("log", state);
    return Response.json({ stop }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(String(e.message || e), { status: 400 });
  }
};

export const config = { path: "/api/tap" };
