// This site's vehicle log, kept in Netlify Blobs (each Netlify site has its own storage).
//   GET /api/state        -> the whole log
//   PUT /api/state        -> merge the sender's copy in, item by item, and return the merged log
import { getStore } from "@netlify/blobs";
import { merge } from "../lib/log.mjs";

export default async (req) => {
  const store = getStore({ name: "vehicle-log", consistency: "strong" });
  const current = (await store.get("log", { type: "json" })) || {};

  if (req.method === "GET") return Response.json(merge({}, current), { headers: { "cache-control": "no-store" } });

  if (req.method === "PUT") {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return new Response("Bad data", { status: 400 });
    const merged = merge(current, body);
    await store.setJSON("log", merged);
    const d = new Date();
    await store.setJSON(`backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, merged);
    return Response.json(merged, { headers: { "cache-control": "no-store" } });
  }
  return new Response("Method not allowed", { status: 405 });
};

export const config = { path: "/api/state" };
