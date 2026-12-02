/* Shared code for the vehicle pages: helpers, storage on the phone, and sync with Netlify. */
window.VLog = (function () {
  const CFG = window.LOG_CONFIG || {};
  CFG.drivers = CFG.drivers || []; CFG.purposes = CFG.purposes || [];
  const VEHICLE = window.VEHICLE || null; // this site's one vehicle, set at deploy
  const BAD = /^(business|business use|regional duties|on[- ]?call|call[- ]?out|work)$/i;

  const pad = (n) => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const nowT = () => { const d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  const ymOf = (d) => d.slice(0, 7);
  const au = (d) => { const [y, m, dd] = d.split("-"); return +dd + "/" + +m + "/" + y; };
  const mName = (ym) => { const [y, m] = ym.split("-"); return new Date(+y, +m - 1, 1).toLocaleDateString("en-AU", { month: "long", year: "numeric" }); };
  const mShort = (ym) => { const [y, m] = ym.split("-"); return new Date(+y, +m - 1, 1).toLocaleDateString("en-AU", { month: "short" }) + "_" + y.slice(2); };
  const shiftYm = (ym, d) => { const [y, m] = ym.split("-").map(Number); const dt = new Date(y, m - 1 + d, 1); return dt.getFullYear() + "-" + pad(dt.getMonth() + 1); };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => { const n = parseInt(String(v).replace(/[^\d]/g, ""), 10); return isNaN(n) ? null : n; };
  const fmt = (n) => (n == null ? "–" : n.toLocaleString("en-AU"));
  const km = (t) => (t.e != null && t.s != null ? t.e - t.s : 0);
  const sorted = (a) => [...a].sort((x, y) => x.date.localeCompare(y.date) || x.s - y.s);
  const newId = () => "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);


  /* Problems Finance would query, for one month of trips */
  function checks(trips) {
    const a = sorted(trips), out = [];
    for (let i = 1; i < a.length; i++) {
      const g = a[i].s - a[i - 1].e;
      if (g !== 0) out.push(`${g > 0 ? g + " km unlogged" : Math.abs(g) + " km overlap"} before ${au(a[i].date)} (${fmt(a[i - 1].e)} → ${fmt(a[i].s)}). Add a trip or fix a reading.`);
    }
    a.filter((t) => t.t === "B" && (!t.p || BAD.test(t.p))).forEach((t) => out.push(`${au(t.date)}: business purpose "${t.p || "blank"}" needs a specific description.`));
    a.filter((t) => !t.d).forEach((t) => out.push(`${au(t.date)}: no driver named.`));
    if (a.length > 80) out.push(`${a.length} trips this month: the form holds 80. Combine consecutive private trips onto one line.`);
    return out;
  }

  /* One log per vehicle: {open:{active,...,u}, trips:{id:{date,from,to,s,e,t,p,d,g,n,u,del?}}}.
     Every item carries u (last-changed time) so phones, computers and the server merge cleanly. */
  function openLog({ onSync, onStatus } = {}) {
    const LS = "vehlog-site-v1";
    let st = (() => { try { const s = JSON.parse(localStorage.getItem(LS)); if (s && s.trips) return s; } catch {} return { open: { active: false, u: 0 }, trips: {} }; })();
    let syncing = false, again = false;
    const persist = () => { try { localStorage.setItem(LS, JSON.stringify(st)); } catch {} };
    const newer = (a, b) => (b && (!a || (b.u || 0) > (a.u || 0)) ? b : a);
    const merge = (a, b) => { const o = { open: newer(a.open, b.open), trips: { ...(a.trips || {}) } }; for (const [k, t] of Object.entries(b.trips || {})) o.trips[k] = newer(o.trips[k], t); return o; };
    const status = (t) => onStatus && onStatus(t);

    const log = {
      get open() { return st.open && st.open.active ? st.open : null; },
      live: () => Object.values(st.trips).filter((t) => !t.del),
      trip: (tid) => st.trips[tid],
      month: (ym) => log.live().filter((t) => ymOf(t.date) === ym),
      lastOdo() { let m = null; log.live().forEach((t) => { if (t.e != null && (m == null || t.e > m)) m = t.e; }); return m; },
      drivers() {
        const list = CFG.drivers.map((d) => ({ name: d.name, sig: d.signature || "", emp: String(d.employeeNo || "") }));
        log.live().sort((a, b) => a.u - b.u).forEach((t) => { if (t.d && !list.some((x) => x.name.toLowerCase() === t.d.toLowerCase())) list.push({ name: t.d, sig: t.g || "", emp: t.n || "" }); });
        return list;
      },
      saveTrip(t) { t.id = t.id || newId(); t.u = Date.now(); st.trips[t.id] = t; persist(); log.sync(); return t; },
      deleteTrip(tid) { const t = st.trips[tid]; if (t) { st.trips[tid] = { id: tid, date: t.date, del: true, u: Date.now() }; persist(); log.sync(); } },
      startTrip(o) { st.open = { ...o, active: true, u: Date.now() }; persist(); log.sync(); },
      clearOpen() { st.open = { active: false, u: Date.now() }; persist(); log.sync(); },
      async sync() {
        if (syncing) { again = true; return; }
        syncing = true; status("Syncing…");
        try {
          const r = await fetch("/api/state", { cache: "no-store" });
          if (!r.ok) throw 0;
          const remote = await r.json();
          const before = JSON.stringify(st);
          st = merge(st, remote && remote.trips ? remote : { trips: {} }); persist();
          const p = await fetch("/api/state", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(st) });
          if (!p.ok) throw 0;
          status("Synced " + nowT());
          if (onSync) onSync(before !== JSON.stringify(st));
        } catch { status("Saved on this device. Will sync when there's signal."); }
        finally { syncing = false; if (again) { again = false; log.sync(); } }
      },
    };
    addEventListener("online", () => log.sync());
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") log.sync(); });
    return log;
  }

  return { CFG, BAD, pad, today, nowT, ymOf, au, mName, mShort, shiftYm, esc, num, fmt, km, sorted, VEHICLE, checks, openLog };
})();
