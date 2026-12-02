/* Fills /template.xlsx (a copy of the FIN-006B EVP log sheet) with one month's trips.
   Sheets 1-4 take 20 trips each (rows 9-28); the last sheet is the month summary.
   Formulas stay in the file; their values are filled in too, so previews on a phone show the numbers. */
window.buildFin006b = async function ({ vehicle, month, trips }) {
  const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const PER = 20, SHEETS = 4;
  if (trips.length > PER * SHEETS) throw new Error(`This month has ${trips.length} trips; the form holds ${PER * SHEETS}. Combine consecutive private trips onto one line.`);

  const res = await fetch("/template.xlsx", { cache: "no-cache" });
  if (!res.ok) throw new Error("Couldn't load the log sheet template.");
  const zip = await JSZip.loadAsync(await res.arrayBuffer());

  const serial = (iso) => { const [y, m, d] = iso.split("-").map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5; };
  const km = (t) => (t.e != null && t.s != null ? t.e - t.s : 0);
  const monthSerial = serial(month + "-01");

  async function editSheet(n, fn) {
    const path = `xl/worksheets/sheet${n}.xml`;
    let xml = await zip.file(path).async("string");
    xml = xml.replace(/REGO_HERE/g, vehicle.rego.replace(/&/g, "&amp;").replace(/</g, "&lt;"));
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const cells = {};
    for (const c of doc.getElementsByTagNameNS(NS, "c")) cells[c.getAttribute("r")] = c;
    const set = (ref, value) => {
      const c = cells[ref];
      if (!c || value === undefined || value === null || value === "") return;
      const f = c.getElementsByTagNameNS(NS, "f")[0];
      while (c.firstChild) c.removeChild(c.firstChild);
      if (f) c.appendChild(f);
      if (typeof value === "number") {
        c.removeAttribute("t");
        const v = doc.createElementNS(NS, "v"); v.textContent = String(value); c.appendChild(v);
      } else {
        if (f) { c.setAttribute("t", "str"); const v = doc.createElementNS(NS, "v"); v.textContent = String(value); c.appendChild(v); return; }
        c.setAttribute("t", "inlineStr");
        const is = doc.createElementNS(NS, "is"), t = doc.createElementNS(NS, "t");
        t.textContent = String(value); t.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
        is.appendChild(t); c.appendChild(is);
      }
    };
    set("M3", vehicle.rego); set("M4", vehicle.model || ""); set("M5", monthSerial);
    fn(set);
    zip.file(path, new XMLSerializer().serializeToString(doc));
  }

  const totals = [];
  for (let s = 0; s < SHEETS; s++) {
    const rows = trips.slice(s * PER, s * PER + PER);
    const T = { H: 0, P: 0, B: 0 };
    rows.forEach((t) => (T[t.t] += km(t)));
    const close = rows.length ? Math.max(...rows.map((t) => t.e)) : 0;
    const open = rows.length ? Math.min(...rows.map((t) => t.s)) : 0;
    totals.push({ T, close, open });
    await editSheet(s + 1, (set) => {
      for (let i = 0; i < PER; i++) {
        const r = 9 + i, t = rows[i];
        if (!t) { set(`G${r}`, 0); set(`H${r}`, 0); set(`I${r}`, 0); continue; }
        const k = km(t);
        set(`A${r}`, serial(t.date)); set(`B${r}`, t.from || ""); set(`C${r}`, t.to || "");
        set(`D${r}`, t.s); set(`E${r}`, t.e); set(`F${r}`, t.t);
        set(`G${r}`, t.t === "H" ? k : 0); set(`H${r}`, t.t === "P" ? k : 0); set(`I${r}`, t.t === "B" ? k : 0);
        set(`J${r}`, t.p); set(`L${r}`, t.d || ""); set(`M${r}`, t.g || "");
        const emp = String(t.n || "").trim();
        set(`N${r}`, /^\d+$/.test(emp) ? Number(emp) : emp);
      }
      set("G29", T.H); set("H29", T.P); set("I29", T.B);
      set("K31", close); set("K33", open); set("K35", close - open);
      set("K37", T.H); set("K39", T.P); set("K41", T.B); set("K43", T.H + T.P + T.B);
    });
  }
  const all = { H: 0, P: 0, B: 0 };
  totals.forEach((x) => { all.H += x.T.H; all.P += x.T.P; all.B += x.T.B; });
  const close = Math.max(0, ...totals.map((x) => x.close));
  const open = totals[0].open;
  await editSheet(SHEETS + 1, (set) => {
    set("E18", close); set("E20", open); set("E22", close - open);
    set("E24", all.H); set("E26", all.P); set("E28", all.B); set("E30", all.H + all.P + all.B);
  });

  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", compression: "DEFLATE" });
};
