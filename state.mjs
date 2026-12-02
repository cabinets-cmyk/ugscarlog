// Stores this site's vehicle log in Netlify Blobs.
// Each Netlify site has its own Blobs storage, so one vehicle's site can't read another's log.
//   GET/PUT /api/state
import { getStore } from "@netlify/blobs";

export default async (req) => {
  const store = getStore({ name: "vehicle-log", consistency: "strong" });

  if (req.method === "GET") {
    const data = await store.get("log", { type: "json" });
    return Response.json(data || { trips: {} }, { headers: { "cache-control": "no-store" } });
  }

  if (req.method === "PUT") {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || typeof body.trips !== "object") {
      return new Response("Bad data", { status: 400 });
    }
    await store.setJSON("log", body);
    const d = new Date();
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    await store.setJSON(`backup-${ym}`, body); // monthly safety copy
    return Response.json({ ok: true });
  }

  return new Response("Method not allowed", { status: 405 });
};

export const config = { path: "/api/state" };
