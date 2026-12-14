/* Shared code: helpers, the log kept on this device, sync with Netlify,
   and turning location taps into trips, daily lines and odometer readings. */
window.VLog = (function () {
  const CFG = window.LOG_CONFIG || {};
  CFG.drivers = CFG.drivers || []; CFG.purposes = CFG.purposes || [];
  const VEHICLE = window.VEHICLE || null; // this site's one vehicle, set at deploy
  const BAD = /^(business|business use|regional duties|on[- ]?call|call[- ]?out|work)$/i;
  const COLS = ["trips", "stops", "places", "months"];

  /* ---------- helpers ---------- */
  const pad = (n) => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const nowT = () => { const d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  const localISO = (d = new Date()) => { const o = -d.getTimezoneOffset(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()) + (o >= 0 ? "+" : "-") + pad(Math.floor(Math.abs(o) / 60)) + ":" + pad(Math.abs(o) % 60); };
  const ymOf = (d) => d.slice(0, 7);
  const au = (d) => { const [y, m, dd] = d.split("-"); return +dd + "/" + +m + "/" + y; };
  const dayName = (d) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" }); };
  const mName = (ym) => { const [y, m] = ym.split("-"); return new Date(+y, +m - 1, 1).toLocaleDateString("en-AU", { month: "long", year: "numeric" }); };
  const mShort = (ym) => { const [y, m] = ym.split("-"); return new Date(+y, +m - 1, 1).toLocaleDateString("en-AU", { month: "short" }) + "_" + y.slice(2); };
  const shiftYm = (ym, d) => { const [y, m] = ym.split("-").map(Number); const dt = new Date(y, m - 1 + d, 1); return dt.getFullYear() + "-" + pad(dt.getMonth() + 1); };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => { const n = parseFloat(String(v).replace(/[^\d.]/g, "")); return isNaN(n) ? null : n; };
  const fmt = (n, dp = 0) => (n == null ? "–" : Number(n).toLocaleString("en-AU", { minimumFractionDigits: dp, maximumFractionDigits: dp }));
  const newId = (p = "t") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const hav = (a, b) => { const R = 6371, r = (d) => (d * Math.PI) / 180, dLa = r(b.lat - a.lat), dLo = r(b.lon - a.lon); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const driverInfo = (name) => { const d = CFG.drivers.find((x) => x.name.toLowerCase() === String(name || "").toLowerCase()); return d ? { d: d.name, g: d.signature || "", n: String(d.employeeNo || "") } : { d: name || "", g: "", n: "" }; };

  /* ---------- the log on this device + sync ---------- */
  const newer = (a, b) => (b && (!a || (b.u || 0) > (a.u || 0)) ? b : a);
  const merge = (a = {}, b = {}) => { const o = {}; for (const c of COLS) { o[c] = { ...(a[c] || {}) }; for (const [k, v] of Object.entries(b[c] || {})) if (v && typeof v === "object") o[c][k] = newer(o[c][k], v); } return o; };

  function openLog({ onSync, onStatus } = {}) {
    const LS = "vehlog-gps-v1";
    let st = (() => { try { const s = JSON.parse(localStorage.getItem(LS)); if (s && s.stops) return merge({}, s); } catch {} return merge({}, {}); })();
    let syncing = false, again = false;
    const persist = () => { try { localStorage.setItem(LS, JSON.stringify(st)); } catch {} };
    const status = (t) => onStatus && onStatus(t);
    // each change is stamped newer than the copy it replaces, so it wins when devices merge
    const put = (c, item) => { item.u = Math.max(Date.now(), ((st[c][item.id] && st[c][item.id].u) || 0) + 1); st[c][item.id] = item; persist(); };

    const log = {
      get state() { return st; },
      live: (c) => Object.values(st[c]).filter((x) => !x.del),
      /* taps */
      addStop(pos) { const s = { id: newId("s"), t: localISO(), lat: pos.lat, lon: pos.lon, acc: pos.acc, pending: true, u: Date.now() }; st.stops[s.id] = s; persist(); return s; },
      lastStop() { return log.live("stops").sort((a, b) => (a.t < b.t ? 1 : -1))[0] || null; },
      updateStop(id, patch) { const s = st.stops[id]; if (s) put("stops", { ...s, ...patch }); log.sync(); },
      deleteStop(id) { const s = st.stops[id]; if (s) put("stops", { id, t: s.t, del: true }); log.sync(); },
      /* manual trips */
      saveTrip(t) { t.id = t.id || newId("t"); put("trips", { ...t }); log.sync(); return t; },
      deleteTrip(id) { const t = st.trips[id]; if (t) put("trips", { id, date: t.date, del: true }); log.sync(); },
      /* saved places */
      savePlace(p) { p.id = p.id || newId("p"); put("places", { ...p }); log.sync(); return p; },
      deletePlace(id) { if (st.places[id]) put("places", { id, del: true }); log.sync(); },
      /* month odometers */
      month: (ym) => st.months[ym] || { id: ym },
      setMonth(ym, patch) { put("months", { ...(st.months[ym] || { id: ym }), ...patch, id: ym }); log.sync(); },

      async sync() {
        if (syncing) { again = true; return; }
        syncing = true; status("Syncing…");
        let changed = false;
        try {
          // 1. send taps that haven't been named / measured yet
          for (const s of Object.values(st.stops).filter((x) => x.pending && !x.del)) {
            const r = await fetch("/api/tap", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(s) });
            if (!r.ok) { if (r.status === 400) { st.stops[s.id] = { ...s, pending: false, u: Date.now() }; persist(); continue; } throw 0; }
            const { stop } = await r.json();
            st.stops[s.id] = newer(st.stops[s.id], stop); persist(); changed = true;
          }
          // 2. swap everything else both ways (the server merges item by item and returns the result)
          const before = JSON.stringify(st);
          const p = await fetch("/api/state", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(st) });
          if (!p.ok) throw 0;
          st = merge(st, await p.json()); persist();
          if (before !== JSON.stringify(st)) changed = true;
          status("Synced " + nowT());
        } catch {
          const n = Object.values(st.stops).filter((x) => x.pending && !x.del).length;
          status(n ? `Saved on this phone (${n} waiting). Will send when there's signal.` : "Saved on this device. Will sync when there's signal.");
        } finally {
          syncing = false;
          if (onSync) onSync(changed);
          if (again) { again = false; log.sync(); }
        }
      },
    };
    addEventListener("online", () => log.sync());
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") log.sync(); });
    return log;
  }

  /* ---------- places, legs, lines ---------- */
  const KINDS = { home: "Home", office: "Office / work base", business: "Business place", private: "Private place" };
  function placeFor(log, s) {
    let best = null;
    for (const p of log.live("places")) { const d = hav(p, s) * 1000; if (d <= (p.r || 300) && (!best || d < best.d)) best = { d, p }; }
    if (best) return { name: best.p.name, kind: best.p.kind, place: best.p };
    return { name: s.town || (s.pending ? "Waiting for signal" : "Unknown place"), kind: "unknown" };
  }
  const isBase = (k) => k === "home" || k === "office";

  function classify(pa, pb, prevType) {
    if (isBase(pa.kind) && isBase(pb.kind) && pa.kind !== pb.kind) return { t: "H", p: "Commute" };
    if (pb.kind === "business") return { t: "B", p: pb.name };
    if (pb.kind === "private") return { t: "P", p: pb.name };
    if (isBase(pb.kind)) return { t: prevType || "B", p: "Return to " + pb.name, ret: true };
    const pre = CFG.purposes.find((x) => x.label.toLowerCase() === String(pb.name).toLowerCase());
    if (pre) return { t: pre.type || "B", p: pre.label };
    return { t: "B", p: pb.name, check: true };
  }

  const dayStops = (log, date) => log.live("stops").filter((s) => s.t && s.t.slice(0, 10) === date).sort((a, b) => (a.t < b.t ? -1 : 1));

  // One leg per pair of taps in a day. A leg's purpose/type can be overridden on its arrival stop (p, ty, kmOverride).
  function legs(log, date) {
    const ss = dayStops(log, date), out = [];
    let prevType = null;
    for (let i = 1; i < ss.length; i++) {
      const A = ss[i - 1], B = ss[i], pa = placeFor(log, A), pb = placeFor(log, B);
      const auto = classify(pa, pb, prevType);
      const kmOk = B.prev === A.id && !B.pending;
      const km = B.kmOverride != null ? B.kmOverride : kmOk ? B.km : null;
      const leg = {
        id: B.id, from: A, to: B, date, fromName: pa.name, toName: pb.name, fromT: A.t.slice(11, 16), toT: B.t.slice(11, 16),
        km, kmSrc: B.kmOverride != null ? "edited" : kmOk ? B.kmSrc : null, needsRoute: !kmOk && B.kmOverride == null && !B.pending && !A.pending,
        t: B.ty || auto.t, p: B.p || auto.p, ret: !B.p && auto.ret, check: !B.p && !B.ty && auto.check, edited: !!(B.p || B.ty),
      };
      prevType = leg.t; out.push(leg);
    }
    return out;
  }

  // Recalculate road distance for legs whose stops changed (a stop deleted, or a tap arriving late from the offline queue).
  async function fixRoutes(log, date) {
    for (const L of legs(log, date).filter((l) => l.needsRoute)) {
      try {
        const r = await fetch(`/api/route?a=${L.from.lat},${L.from.lon}&b=${L.to.lat},${L.to.lon}`);
        if (!r.ok) continue;
        const j = await r.json();
        log.updateStop(L.to.id, { km: j.km, kmSrc: j.src, prev: L.from.id });
      } catch { return; }
    }
  }

  function datesInMonth(log, ym) {
    const s = new Set();
    log.live("stops").forEach((x) => x.t && ymOf(x.t) === ym && s.add(x.t.slice(0, 10)));
    log.live("trips").forEach((x) => x.date && ymOf(x.date) === ym && s.add(x.date));
    return [...s].sort();
  }

  // Lines for the FIN-006B sheet. mode "day": one line per day per type (H/P/B); "trip": one line per leg.
  function monthLines(log, ym, mode = "day") {
    const def = driverInfo(VEHICLE && VEHICLE.defaultDriver);
    const raw = [];
    for (const date of datesInMonth(log, ym)) {
      const items = [];
      legs(log, date).forEach((L) => items.push({ date, from: L.fromT, to: L.toT, est: L.km || 0, t: L.t, p: L.p, ret: L.ret, ...def, pending: L.km == null }));
      log.live("trips").filter((x) => x.date === date).forEach((T) => items.push({ date, from: T.from || "", to: T.to || "", est: Number(T.km != null ? T.km : T.e != null && T.s != null ? T.e - T.s : 0) || 0, t: T.t, p: T.p, d: T.d || def.d, g: T.g || def.g, n: T.n || def.n, manual: true }));
      items.sort((a, b) => (a.from || "99").localeCompare(b.from || "99"));
      if (mode === "trip") { items.forEach((i) => raw.push({ ...i })); continue; }
      const groups = {};
      for (const i of items) {
        const k = i.t + "|" + i.d;
        const g = groups[k] || (groups[k] = { date, from: i.from, to: i.to, est: 0, t: i.t, d: i.d, g: i.g, n: i.n, ps: [], rets: [], pending: false });
        g.est += i.est; g.to = i.to || g.to; if (!g.from) g.from = i.from; g.pending = g.pending || i.pending;
        (i.ret ? g.rets : g.ps).push(i.p);
      }
      Object.values(groups).sort((a, b) => (a.from || "99").localeCompare(b.from || "99")).forEach((g) => {
        const list = [...new Set(g.ps.length ? g.ps : g.rets)];
        raw.push({ date, from: g.from, to: g.to, est: g.est, t: g.t, p: list.join(", "), d: g.d, g: g.g, n: g.n, pending: g.pending });
      });
    }
    const waiting = raw.some((l) => l.pending);
    const lines = raw.filter((l) => l.est > 0);
    const estTotal = lines.reduce((a, l) => a + l.est, 0);
    const M = log.month(ym), open = M.open != null ? Number(M.open) : null, close = M.close != null ? Number(M.close) : null;
    let actual = null, factor = null;
    if (open != null && close != null && close > open && estTotal > 0) {
      actual = close - open; factor = actual / estTotal;
      // share the true distance across lines in proportion to their estimates, rounded so they add up exactly
      const exact = lines.map((l) => l.est * factor), base = exact.map(Math.floor);
      let left = actual - base.reduce((a, b) => a + b, 0);
      exact.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { base[i]++; left--; } });
      lines.forEach((l, i) => (l.km = base[i]));
    } else lines.forEach((l) => (l.km = Math.round(l.est)));
    if (open != null) { let o = open; lines.forEach((l) => { l.s = o; l.e = o + l.km; o = l.e; }); }
    lines.forEach((l) => { if (l.km === 0 && l.s != null) l.zero = true; });
    return { lines: lines.filter((l) => !l.zero), estTotal, actual, factor, open, close, waiting };
  }

  function checks(log, ym, res) {
    const out = [];
    if (res.open == null) out.push("Enter the opening odometer for the month.");
    if (res.close == null) out.push("Enter the closing odometer at the end of the month to even out the kilometres.");
    if (res.factor != null && Math.abs(res.factor - 1) > 0.1) out.push(`The odometer shows ${fmt(Math.abs(res.factor - 1) * 100)}% ${res.factor > 1 ? "more" : "fewer"} km than the GPS trips add up to. Check for missed taps or add the missing trips.`);
    if (res.waiting) out.push("Some taps haven't synced yet: their kilometres aren't counted.");
    for (const date of datesInMonth(log, ym)) legs(log, date).filter((L) => L.check).forEach((L) => out.push(`${au(date)} ${L.toT}: check the purpose for the trip to ${L.toName}.`));
    res.lines.filter((l) => l.t === "B" && (!l.p || BAD.test(l.p))).forEach((l) => out.push(`${au(l.date)}: business purpose "${l.p || "blank"}" needs a specific description.`));
    if (res.lines.length > 80) out.push(`${res.lines.length} lines this month: the form holds 80. Use "one line per day".`);
    return out;
  }

  return { CFG, VEHICLE, BAD, KINDS, pad, today, nowT, localISO, ymOf, au, dayName, mName, mShort, shiftYm, esc, num, fmt, hav, driverInfo, openLog, placeFor, legs, dayStops, fixRoutes, datesInMonth, monthLines, checks };
})();
