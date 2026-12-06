/* Czas na zabawę 2.0 – agregator baz wydarzeń WolandIT. Czysty JS, bez frameworków. */
(() => {
  "use strict";

  const RAW = "https://raw.githubusercontent.com/Woland-IT/";
  const PAGES = "https://woland-it.github.io/";
  const PAGE = 30;
  const LS = "czn.v1.";

  const CITY = { warszawa: "Warszawa", krakow: "Kraków", wroclaw: "Wrocław", lodz: "Łódź", poznan: "Poznań",
    trojmiasto: "Trójmiasto", katowice: "Katowice i okolice", szczecin: "Szczecin" };

  const CATS = {
    koncert: { name: "Muzyka i koncerty", color: "#7c3aed" },
    teatr: { name: "Teatr, opera, taniec", color: "#db2777" },
    wystawa: { name: "Wystawy", color: "#0891b2" },
    kino: { name: "Kino – seanse", color: "#ea580c" },
    film: { name: "Premiery filmów i seriali", color: "#dc2626" },
    streaming: { name: "Nowości w streamingu", color: "#0f766e" },
    gry: { name: "Premiery gier", color: "#2563eb" },
    spotkania: { name: "Spotkania i warsztaty", color: "#059669" },
    festiwal: { name: "Festiwale", color: "#c026d3" },
    targi: { name: "Targi i jarmarki", color: "#ca8a04" },
    sport: { name: "Sport i plener", color: "#16a34a" },
    inne: { name: "Inne", color: "#64748b" },
  };

  const MONTHS = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
  const MONTHS_NOM = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  const DAYS = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];
  const DAYS_SHORT = ["nd", "pn", "wt", "śr", "cz", "pt", "sb"];

  /* ---------- pomocnicze ---------- */
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/\s+/g, " ").trim();
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
  const lastDayOfMonth = (y, m) => new Date(y, m, 0).getDate(); // m: 1-12
  const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
  const cleanTime = (t) => (/^\d{1,2}:\d{2}/.test(t || "") ? t.slice(0, 5).padStart(5, "0") : "");
  const lsGet = (k, def) => { try { const v = localStorage.getItem(LS + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } };
  const lsSet = (k, v) => { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) { /* brak miejsca */ } };
  const uniq = (arr) => [...new Set(arr.filter(Boolean))];

  // Daty przybliżone (premiery gier/filmów): "2026-12", "2026-Q4", "2027-H1", "2027".
  function periodRange(raw, precision) {
    const s = String(raw || "");
    if (validDate(s) && precision === "day") return { date: s, end: "", approx: false };
    let m;
    if ((m = s.match(/^(\d{4})-(\d{2})(?:-\d{2})?$/)) && (precision === "month" || !validDate(s))) {
      const y = +m[1], mo = +m[2];
      return { date: `${y}-${pad(mo)}-01`, end: `${y}-${pad(mo)}-${lastDayOfMonth(y, mo)}`, approx: true, label: `${MONTHS_NOM[mo - 1]} ${y}` };
    }
    if ((m = s.match(/^(\d{4})-Q([1-4])$/))) {
      const y = +m[1], q = +m[2], m1 = (q - 1) * 3 + 1, m3 = m1 + 2;
      return { date: `${y}-${pad(m1)}-01`, end: `${y}-${pad(m3)}-${lastDayOfMonth(y, m3)}`, approx: true, label: `${["I", "II", "III", "IV"][q - 1]} kwartał ${y}` };
    }
    if ((m = s.match(/^(\d{4})-H([12])$/))) {
      const y = +m[1], h = +m[2];
      return { date: h === 1 ? `${y}-01-01` : `${y}-07-01`, end: h === 1 ? `${y}-06-30` : `${y}-12-31`, approx: true, label: `${h === 1 ? "I" : "II"} połowa ${y}` };
    }
    if ((m = s.match(/^(\d{4})$/))) return { date: `${m[1]}-01-01`, end: `${m[1]}-12-31`, approx: true, label: `${m[1]} r.` };
    if (validDate(s)) return { date: s, end: "", approx: false };
    return null;
  }

  function fmtDay(s, withYear) {
    const d = parseISO(s);
    const y = withYear || d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "";
    return `${d.getDate()} ${MONTHS[d.getMonth()]}${y}`;
  }
  function fmtShort(s) { const d = parseISO(s); return `${DAYS_SHORT[d.getDay()]} ${d.getDate()}.${pad(d.getMonth() + 1)}`; }

  // Wystawy: brak daty początku = trwa od dawna (bierzemy początek zakresu bazy); brak końca przy stałej = bezterminowo.
  function exhibitionDates(e, d) {
    const start = validDate(e.date_start) ? e.date_start : (validDate(d.date_from) ? d.date_from : iso(new Date()));
    let end = validDate(e.date_end) ? e.date_end : "";
    let permanent = false;
    if (!end && (e.type === "stala" || !validDate(e.date_start))) { end = "2099-12-31"; permanent = true; }
    return { date: start, end: end && end !== start ? end : "", permanent };
  }

  /* ---------- źródła i adaptery ---------- */
  // Każdy adapter zwraca listę obiektów we wspólnym modelu:
  // {title, date, end, time, approx, label, venue, address, city, locality, district, cat, tags[], free, kids, url, origin, desc, extra[], times[]}
  const SOURCES = [
    {
      id: "warszawa", label: "Wydarzenia Warszawa", hint: "dzielnice, za darmo, dla dzieci", repo: "wydarzenia-warszawa", path: "data/events.json",
      flags: { free: true, kids: true },
      adapt(d) {
        const dist = Object.fromEntries((d.districts || []).map((x) => [x.id, x.name]));
        return (d.events || []).map((e) => ({
          title: e.title, date: e.date, end: e.date_to && e.date_to !== e.date ? e.date_to : "", time: e.time,
          venue: e.venue, address: e.address, city: "Warszawa", district: dist[e.district] || "", area: dist[e.district] || "",
          cat: CATS[e.category] ? e.category : "inne", tags: [e.festival], free: !!e.free, kids: !!e.kids,
          url: e.url, origin: e.source,
        }));
      },
    },
    {
      id: "wroclaw", label: "Wydarzenia Wrocław", hint: "dzielnice i osiedla", repo: "wydarzenia-wroclaw", path: "data/events.json",
      flags: { free: true, kids: true },
      adapt(d) {
        const dist = Object.fromEntries((d.districts || []).map((x) => [x.id, x.name]));
        return (d.events || []).map((e) => ({
          title: e.title, date: e.date, end: e.date_to && e.date_to !== e.date ? e.date_to : "", time: e.time,
          venue: e.venue, address: e.address, city: "Wrocław", area: dist[e.district] || "",
          district: [dist[e.district], e.osiedle && e.osiedle !== dist[e.district] ? e.osiedle : ""].filter(Boolean).join(" · "),
          cat: CATS[e.category] ? e.category : "inne", tags: [e.festival], free: !!e.free, kids: !!e.kids,
          url: e.url, origin: e.source,
        }));
      },
    },
    {
      id: "kino", label: "Repertuar kin", hint: "Sieradz, Zduńska Wola, Wieluń, Kalisz", repo: "repertuar-kin", path: "data/screenings.json",
      adapt(d) {
        const cities = Object.fromEntries((d.cities || []).map((x) => [x.id, x.name]));
        const cinemas = Object.fromEntries((d.cinemas || []).map((x) => [x.id, x]));
        const groups = new Map(); // seanse tego samego filmu w tym samym kinie i dniu -> jedna karta
        for (const s of d.screenings || []) {
          const key = `${s.cinema}|${s.date}|${s.title}`;
          let g = groups.get(key);
          if (!g) {
            const c = cinemas[s.cinema] || {};
            g = { title: s.title, date: s.date, end: "", time: "", venue: c.name || s.cinema, address: c.address || "",
              city: cities[s.city] || s.city, cat: "kino", tags: [], url: c.website || s.url, origin: c.source || "repertuar kin",
              times: [], extra: c.website ? [["Strona kina", `<a href="${esc(c.website)}" target="_blank" rel="noopener">${esc(c.website.replace(/^https?:\/\//, ""))}</a>`]] : [] };
            groups.set(key, g);
          }
          g.times.push({ time: cleanTime(s.time), url: s.url, version: s.version });
          g.tags.push(...String(s.version || "").split(",").map((t) => t.trim()).filter((t) => t && t.length < 30));
        }
        return [...groups.values()].map((g) => {
          g.times.sort((a, b) => a.time.localeCompare(b.time));
          g.time = g.times[0] ? g.times[0].time : "";
          g.tags = uniq(g.tags).slice(0, 5);
          if (g.times.length === 1 && g.times[0].url) g.url = g.times[0].url;
          return g;
        });
      },
    },
    {
      id: "koncerty", label: "Koncerty", hint: "8 największych miast", repo: "koncerty-polska", path: "data/concerts.json",
      adapt(d) {
        return (d.events || []).map((e) => ({
          title: e.artist, date: e.date, end: "", time: e.time, venue: e.venue, city: CITY[e.city_id] || e.city,
          locality: e.city, cat: "koncert", tags: String(e.genre || "").split(",").map((t) => t.trim()),
          url: e.url, origin: e.source,
        }));
      },
    },
    {
      id: "teatr", label: "Teatry i opera", hint: "teatr, opera, balet, musical", repo: "teatry-polska", path: "data/shows.json",
      adapt(d) {
        const types = Object.fromEntries((d.types || []).map((x) => [x.id, x.name]));
        const srcs = Object.fromEntries((d.sources || []).map((x) => [x.id, x.name]));
        return (d.events || []).map((e) => ({
          title: e.title, date: e.date, end: "", time: e.time === "00:00" ? "" : e.time, venue: e.venue, city: CITY[e.city_id] || e.city,
          locality: e.city, cat: "teatr", tags: [types[e.type] || e.type], kidsHint: false,
          url: e.url, origin: /^eteatr/.test(e.source) ? "e-teatr.pl" : (srcs[e.source] || e.source),
        }));
      },
    },
    {
      id: "wystawy", label: "Wystawy w muzeach", hint: "trwające i nadchodzące", repo: "wystawy-polska", path: "data/exhibitions.json",
      flags: { free: true },
      adapt(d) {
        return (d.events || []).map((e) => ({
          title: e.title, ...exhibitionDates(e, d), time: "",
          venue: e.venue, city: CITY[e.city_id] || e.city, locality: e.city, cat: "wystawa",
          tags: ["muzeum", e.type === "stala" ? "wystawa stała" : "wystawa czasowa"], free: e.free === true ? true : (e.free === false ? false : null),
          url: e.url, origin: e.source,
        }));
      },
    },
    {
      id: "galerie", label: "Galerie sztuki", hint: "wystawy w galeriach", repo: "galerie-polska", path: "data/exhibitions.json",
      flags: { free: true },
      adapt(d) {
        return (d.events || []).map((e) => ({
          title: e.title, ...exhibitionDates(e, d), time: "",
          venue: e.venue, city: CITY[e.city_id] || e.city, locality: e.city, cat: "wystawa",
          tags: ["galeria", e.type === "stala" ? "wystawa stała" : "wystawa czasowa"], free: e.free === true ? true : (e.free === false ? false : null),
          url: e.url, origin: e.source,
        }));
      },
    },
    {
      id: "filmy", label: "Premiery filmów", hint: "kino i streaming", repo: "premiery-filmow", path: "data/premieres.json",
      adapt(d) {
        return (d.events || []).map((e) => {
          const p = periodRange(e.date, e.date_precision) || {};
          const extra = [];
          if (e.original_title && e.original_title !== e.title) extra.push(["Tytuł oryginalny", esc(e.original_title)]);
          if (e.director) extra.push(["Reżyseria", esc(e.director)]);
          if (e.duration) extra.push(["Czas trwania", esc(e.duration)]);
          if (e.countries && e.countries.length) extra.push(["Kraj", esc(e.countries.join(", "))]);
          if (e.year) extra.push(["Rok", esc(e.year)]);
          return {
            title: e.title, ...p, time: "", venue: e.channel === "vod" ? (e.provider_name || "Streaming") : "Premiera kinowa",
            city: "", cat: "film", national: true, tags: [e.channel === "vod" ? "streaming" : "w kinach", e.type === "serial" ? "serial" : "", ...(e.genres || []).slice(0, 3)],
            url: e.url, origin: "Filmweb", extra, channel: e.channel, kind: e.type === "serial" ? "serial" : "film",
          };
        });
      },
    },
    {
      id: "gry", label: "Premiery gier", hint: "PC, PlayStation, Xbox, Switch", repo: "premiery-gier", path: "data/games.json",
      adapt(d) {
        return (d.games || []).map((e) => {
          const p = periodRange(e.date, e.date_precision) || {};
          return {
            title: e.title, ...p, time: "", venue: (e.platforms || []).join(", ") || "Gra", city: "", cat: "gry", national: true,
            platforms: e.platforms || [],
            tags: [e.genre, e.early_access ? "wczesny dostęp" : "", e.estimated ? "data szacunkowa" : ""],
            url: e.url, origin: e.source === "gry-online" ? "GRYOnline.pl" : (e.source === "wikipedia" ? "Wikipedia" : e.source),
          };
        });
      },
    },
    {
      id: "streaming", label: "Nowości w streamingu", hint: "Netflix, Max, Disney+, Prime i inne", repo: "gdzie-obejrzec", path: "data/new.json",
      adapt(d) {
        const MODE = { sub: "abonament", free: "za darmo", ads: "z reklamami", rent: "wypożyczenie", buy: "zakup" };
        return (d.items || []).map((e) => {
          const offers = e.offers || [];
          const names = offers.map((o) => o.name).filter(Boolean);
          const extra = [];
          if (e.orig && e.orig !== e.title) extra.push(["Tytuł oryginalny", esc(e.orig)]);
          if (e.year) extra.push(["Rok", esc(e.year)]);
          if (e.imdb) extra.push(["IMDb", esc(String(e.imdb))]);
          if (offers.length) extra.push(["Gdzie obejrzeć", offers.map((o) => `${esc(o.name)} (${MODE[o.mode] || o.mode})`).join(", ")]);
          return {
            title: e.title, date: e.date, end: "", time: "", approx: false,
            venue: names.slice(0, 3).join(", ") || "Streaming", city: "", cat: "streaming", national: true,
            tags: [e.type === "serial" ? "serial" : "film", ...names.slice(0, 3)],
            url: `${PAGES}gdzie-obejrzec/#t/${encodeURIComponent(e.id)}`,
            origin: "JustWatch", extra, poster: e.poster || 0, jwId: e.id,
            offers, kind: e.type === "serial" ? "serial" : "film",
            imdb: e.imdb, orig: e.orig || "",
          };
        });
      },
    },
    {
      id: "kmf", label: "Spotkania KMF Sagitta", hint: "klub miłośników fantastyki", repo: "kmfsagitta-app-data", path: "KMF-spotkania.json",
      adapt(d) {
        return (Array.isArray(d) ? d : []).map((e) => ({
          title: e.title, date: e.data, end: "", time: e.godzina, venue: "KMF Sagitta", city: "", cat: "spotkania",
          tags: [e.name], url: "https://kmfsagitta.pl/", origin: "KMF Sagitta", desc: e.description,
        }));
      },
    },
  ];
  SOURCES.forEach((s) => { s.raw = `${RAW}${s.repo}/main/${s.path}`; s.pages = `${PAGES}${s.repo}/${s.path}`; s.site = `${PAGES}${s.repo}/`; });
  const SRC = Object.fromEntries(SOURCES.map((s) => [s.id, s]));

  /* =====================================================================
     DANE: pobieranie, normalizacja, deduplikacja
     ===================================================================== */
  const store = {}; // id -> {status, items, updated, error}
  let enabled = lsGet("sources", null);
  if (!Array.isArray(enabled)) enabled = SOURCES.map((s) => s.id);
  else {
    const prev = SOURCES.filter((s) => s.id !== "streaming").map((s) => s.id);
    if (!enabled.includes("streaming") && prev.every((id) => enabled.includes(id))) enabled = enabled.concat("streaming");
  }
  enabled = enabled.filter((id) => SRC[id]);
  let all = [];
  let byId = new Map();
  let dupCount = 0;

  function hash(str) { // FNV-1a 32-bit -> stabilne id do linków #e/<id>
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }

  function fetchWithTimeout(url, ms) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    return fetch(url, { signal: ctl.signal, cache: "no-cache" }).finally(() => clearTimeout(t));
  }

  async function loadSource(src) {
    store[src.id] = Object.assign(store[src.id] || {}, { status: "load" });
    let data = null, fromCache = false, err = "";
    for (const url of [src.raw, src.pages]) {
      try {
        const r = await fetchWithTimeout(url, 20000);
        if (!r.ok) throw new Error("HTTP " + r.status);
        data = await r.json();
        fromCache = r.headers.get("X-CNZ-Cache") === "1";
        break;
      } catch (e) { err = e.name === "AbortError" ? "przekroczony czas" : (e.message || String(e)); }
    }
    if (!data && "caches" in window) {
      try {
        const r = (await caches.match(src.raw)) || (await caches.match(src.pages));
        if (r) { data = await r.json(); fromCache = true; }
      } catch (e) { /* brak cache */ }
    }
    if (!data) { store[src.id] = { status: "err", items: store[src.id].items || [], error: err }; return; }
    try {
      const items = normalize(src, src.adapt(data));
      store[src.id] = { status: fromCache ? "cache" : "ok", items, updated: data.updated_at || data.generated || "" };
    } catch (e) {
      console.error(src.id, e);
      store[src.id] = { status: "err", items: [], error: "niezrozumiały format danych" };
    }
  }

  function normalize(src, list) {
    const out = [];
    const used = new Set();
    for (const o of list) {
      if (!o || !o.title || !validDate(o.date)) continue;
      o.src = src.id;
      o.title = String(o.title).trim();
      o.time = cleanTime(o.time);
      o.end = validDate(o.end) && o.end > o.date ? o.end : "";
      o.approx = !!o.approx;
      o.tags = uniq((o.tags || []).map((t) => String(t || "").trim())).filter((t) => t.length <= 40);
      if (o.free === undefined) o.free = null;
      if (o.kids === undefined) o.kids = null;
      o.area = o.area || "";
      o.city = o.city || "";
      o.last = o.end || o.date;
      const h = hash(`${src.id}|${o.title}|${o.date}|${o.time}|${o.venue || ""}`);
      let id = `${src.id.slice(0, 3)}${h.toString(36)}`;
      while (used.has(id)) id += "x";
      used.add(id);
      o.id = id;
      o.seed = h;
      o.search = norm([o.title, o.orig, o.venue, o.address, o.locality, o.city, o.district, o.tags.join(" "), (o.platforms || []).join(" "), (o.offers || []).map((x) => x.name).join(" ")].join(" "));
      const t = norm(o.title).replace(/[^a-z0-9]/g, "");
      o.dedup = o.end ? `${t}|~${o.end}|${norm(o.city)}` : `${t}|${o.date}|${o.time}|${norm(o.city)}`;
      out.push(o);
    }
    return out;
  }

  function rebuild() {
    const seen = new Map();
    all = [];
    dupCount = 0;
    for (const s of SOURCES) {
      if (!enabled.includes(s.id) || !store[s.id] || !store[s.id].items) continue;
      for (const it of store[s.id].items) {
        const prev = seen.get(it.dedup);
        if (prev && prev !== s.id) { dupCount++; continue; }
        if (!prev) seen.set(it.dedup, s.id);
        all.push(it);
      }
    }
    byId = new Map();
    // do linków bezpośrednich szukamy też w wyłączonych źródłach
    for (const s of SOURCES) for (const it of (store[s.id] && store[s.id].items) || []) byId.set(it.id, it);
  }

  /* =====================================================================
     UI: ikony, kategorie, miasta
     ===================================================================== */
  const IC = {
    search: '<circle cx="11" cy="11" r="7.5"/><path d="m20.5 20.5-4.2-4.2"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    dots: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V13h6v9"/>',
    db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    calplus: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18M12 13.5v5M9.5 16h5"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3.5 2"/>',
    text: '<path d="M4 6h16M4 11h16M4 16h10"/>',
    info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.5h.01"/>',
    back: '<path d="m12 19-7-7 7-7M19 12H5"/>',
    chev: '<path d="m9 18 6-6-6-6"/>',
    chevdown: '<path d="m6 9 6 6 6-6"/>',
    map: '<path d="M9 4 3 6.5v14L9 18l6 2.5 6-2.5v-14L15 6.5z"/><path d="M9 4v14M15 6.5v14"/>',
    ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 11v2M13 17v2"/>',
    play: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="m10 9 6 3-6 3z"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    smile: '<circle cx="12" cy="12" r="9.5"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
    sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    // kategorie
    note: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    masks: '<path d="M2.5 4.5c2.6 1.1 5.9 1.1 8.5 0V10a4.25 4.25 0 0 1-8.5 0z"/><path d="M13 8.5c2.6 1.1 5.9 1.1 8.5 0V14a4.25 4.25 0 0 1-8.5 0z"/><path d="M5 8h.01M8.5 8h.01M15.5 12h.01M19 12h.01"/><path d="M5.3 11.3c.8.7 2.1.7 2.9 0M15.7 16c.8-.7 2.1-.7 2.9 0"/>',
    frame: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    film: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M7 3v18M17 3v18M3 7.5h4M3 12h18M3 16.5h4M17 7.5h4M17 16.5h4"/>',
    clapper: '<path d="M4 11v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8H4Z"/><path d="m4 11-.88-2.87a2 2 0 0 1 1.33-2.5l11.48-3.5a2 2 0 0 1 2.5 1.32l.87 2.87L4 11Z"/><path d="m6.6 5 3.4 4.2M11.9 3.4l3.4 4.2"/>',
    gamepad: '<rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 13h.01M18 11h.01"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    star: '<path d="M12 2.5l2.9 5.9 6.6 1-4.8 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.5 9.4l6.6-1z"/>',
  };
  const icon = (name, cls) => `<svg class="ic${cls ? " " + cls : ""}" viewBox="0 0 24 24" aria-hidden="true">${IC[name] || ""}</svg>`;

  const CAT_UI = {
    koncert: { short: "Koncert", icon: "note", tint: "#efe9ff", ink: "#6d28d9", pal: [["#7c3aed", "#c026d3"], ["#4f46e5", "#8b5cf6"], ["#6d28d9", "#ec4899"]] },
    teatr: { short: "Teatr", icon: "masks", tint: "#ffeedd", ink: "#c2410c", pal: [["#f97316", "#e11d48"], ["#ea580c", "#f59e0b"], ["#be123c", "#fb923c"]] },
    wystawa: { short: "Wystawa", icon: "frame", tint: "#dcf7f3", ink: "#0f766e", pal: [["#0891b2", "#14b8a6"], ["#0e7490", "#6366f1"], ["#0d9488", "#84cc16"]] },
    kino: { short: "Kino", icon: "film", tint: "#ffe6ea", ink: "#be123c", pal: [["#e11d48", "#f97316"], ["#be185d", "#7c3aed"], ["#dc2626", "#f59e0b"]] },
    film: { short: "Premiera", icon: "clapper", tint: "#fde8f3", ink: "#be185d", pal: [["#db2777", "#f43f5e"], ["#9d174d", "#ec4899"], ["#c026d3", "#fb7185"]] },
    streaming: { short: "Online", icon: "play", tint: "#dcf7f3", ink: "#0f766e", pal: [["#0f766e", "#06b6d4"], ["#0e7490", "#14b8a6"], ["#115e59", "#6366f1"]] },
    gry: { short: "Gra", icon: "gamepad", tint: "#e0ecff", ink: "#1d4ed8", pal: [["#2563eb", "#06b6d4"], ["#1d4ed8", "#7c3aed"], ["#0284c7", "#22c55e"]] },
    spotkania: { short: "Spotkanie", icon: "users", tint: "#dcf8ea", ink: "#047857", pal: [["#059669", "#10b981"], ["#047857", "#0ea5e9"], ["#16a34a", "#65a30d"]] },
    festiwal: { short: "Festiwal", icon: "flag", tint: "#fbe8ff", ink: "#a21caf", pal: [["#c026d3", "#f59e0b"], ["#a21caf", "#6366f1"], ["#d946ef", "#f43f5e"]] },
    targi: { short: "Targi", icon: "bag", tint: "#fdf5d3", ink: "#a16207", pal: [["#ca8a04", "#f97316"], ["#d97706", "#e11d48"], ["#a16207", "#65a30d"]] },
    sport: { short: "Sport", icon: "sun", tint: "#ddf8e5", ink: "#15803d", pal: [["#16a34a", "#0ea5e9"], ["#15803d", "#84cc16"], ["#0d9488", "#22c55e"]] },
    inne: { short: "Wydarzenie", icon: "star", tint: "#e8edf5", ink: "#475569", pal: [["#64748b", "#6366f1"], ["#475569", "#0ea5e9"], ["#6366f1", "#a855f7"]] },
  };
  const cui = (cat) => CAT_UI[cat] || CAT_UI.inne;

  const CITY_LIST = [
    { id: "Warszawa", loc: "w Warszawie" }, { id: "Kraków", loc: "w Krakowie" }, { id: "Wrocław", loc: "we Wrocławiu" },
    { id: "Łódź", loc: "w Łodzi" }, { id: "Poznań", loc: "w Poznaniu" }, { id: "Trójmiasto", loc: "w Trójmieście" },
    { id: "Katowice i okolice", loc: "w Katowicach i okolicach" }, { id: "Szczecin", loc: "w Szczecinie" },
    { id: "Kalisz", loc: "w Kaliszu", hint: "kina" }, { id: "Sieradz", loc: "w Sieradzu", hint: "kino" },
    { id: "Zduńska Wola", loc: "w Zduńskiej Woli", hint: "kino" }, { id: "Wieluń", loc: "w Wieluniu", hint: "kino" },
  ];
  const ALL = "__all";
  const cityLoc = (c) => (c === ALL || !c ? "w całej Polsce" : ((CITY_LIST.find((x) => x.id === c) || {}).loc || `– ${c}`));
  const cityName = (c) => (c === ALL || !c ? "Cała Polska" : c);

  // tła kart: gradient + dekoracja + ikona kategorii (3 warianty na kategorię, wybór po id)
  function svgDefs() {
    let g = "";
    for (const [cat, u] of Object.entries(CAT_UI)) u.pal.forEach(([a, b], v) => {
      g += `<linearGradient id="cg-${cat}-${v}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    });
    return `<svg width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>${g}</defs></svg>`;
  }
  function art(cat, seed, kind) {
    const u = cui(cat), c = CAT_UI[cat] ? cat : "inne";
    const v = (seed >>> 3) % 3;
    const hero = kind === "hero";
    const W = hero ? 400 : 100, H = hero ? 230 : 100;
    let deco = "";
    if (v === 0) {
      deco = `<circle cx="${W * 0.84}" cy="${H * 0.16}" r="${H * 0.56}" fill="#fff" opacity=".14"/><circle cx="${W * 0.1}" cy="${H * 1.02}" r="${H * 0.44}" fill="#fff" opacity=".1"/><circle cx="${W * 0.32}" cy="${H * 0.2}" r="${H * 0.08}" fill="#fff" opacity=".22"/>`;
    } else if (v === 1) {
      deco = `<path d="M${-W * 0.1} ${H * 0.8}L${W * 0.55} ${-H * 0.1}H${W * 0.8}L${W * 0.05} ${H * 1.1}Z" fill="#fff" opacity=".11"/><path d="M${W * 0.5} ${H * 1.1}L${W * 1.1} ${H * 0.25}V${H * 0.62}L${W * 0.8} ${H * 1.1}Z" fill="#fff" opacity=".09"/>`;
    } else {
      let dots = "";
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) dots += `<circle cx="${W * 0.08 + i * W * 0.06}" cy="${H * 0.12 + j * H * 0.1}" r="${hero ? 2.4 : 1.4}" fill="#fff" opacity=".35"/>`;
      deco = `<path d="M0 ${H * 0.72}C${W * 0.25} ${H * 0.58} ${W * 0.5} ${H * 0.9} ${W} ${H * 0.66}V${H}H0Z" fill="#fff" opacity=".14"/><path d="M0 ${H * 0.86}C${W * 0.3} ${H * 0.74} ${W * 0.6} ${H * 1.02} ${W} ${H * 0.82}V${H}H0Z" fill="#fff" opacity=".1"/>${dots}`;
    }
    const s = hero ? 7 : 2.1;
    const x = hero ? W * 0.74 - 12 * s : 50 - 12 * s, y = hero ? H * 0.4 - 12 * s : 50 - 12 * s;
    return `<svg class="art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="${W}" height="${H}" fill="url(#cg-${c}-${v})"/>${deco}<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})" fill="none" stroke="#fff" stroke-width="${hero ? 1.1 : 1.6}" stroke-linecap="round" stroke-linejoin="round" opacity="${hero ? 0.3 : 0.95}">${IC[u.icon]}</g></svg>`;
  }

  /* =====================================================================
     STAN, FILTRY, SEKCJE
     ===================================================================== */
  let city = lsGet("city", null);
  const F_DEF = { range: "all", cat: "", free: false, kids: false, district: "" };
  const filt = Object.assign({}, F_DEF, lsGet("filt", {}));
  const tabFilt = Object.assign({ gryPlat: "", gryMonth: "", kinoRange: "all", streamKind: "all", streamProv: "" }, lsGet("tabFilt", {}));
  const saveTabFilt = () => lsSet("tabFilt", tabFilt);
  let favs = lsGet("favs", {});
  let q = "";
  const listShown = {};

  const todayISO = () => iso(new Date());
  function nowCut(mins) { const d = new Date(Date.now() - mins * 60000); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function weekendRange(t) {
    const dow = parseISO(t).getDay();
    if (dow === 0) return [t, t];
    const sat = addDays(t, 6 - dow);
    return [dow === 6 ? t : sat, addDays(sat, 1)];
  }
  function rangeFor(key) {
    const t = todayISO();
    if (key === "today") return [t, t];
    if (key === "weekend") return weekendRange(t);
    if (key === "week") return [t, addDays(t, 6)];
    if (key === "month") return [t, addDays(t, 29)];
    return [t, "9999-12-31"];
  }
  const RANGES = [["all", "Wszystkie"], ["today", "Dziś"], ["weekend", "Weekend"], ["week", "7 dni"], ["month", "30 dni"]];

  function ctx() {
    const t = todayISO();
    return { t, tomorrow: addDays(t, 1), we: weekendRange(t), cut: nowCut(60), cutKino: nowCut(10) };
  }
  const effCity = () => city || ALL;
  function inScope(it, opts) {
    if (it.national && !(opts && opts.national)) return false;
    const c = effCity();
    return c === ALL || it.national || !it.city || it.city === c;
  }
  function passGlobal(it, full) {
    if (filt.free && it.free !== true) return false;
    if (filt.kids && it.kids !== true) return false;
    if (filt.district && it.area !== filt.district) return false;
    if (full) {
      if (filt.cat && it.cat !== filt.cat) return false;
      if (filt.range !== "all") {
        const [a, b] = rangeFor(filt.range);
        if (it.approx || it.last < a || it.date > b) return false;
      }
    }
    return true;
  }
  const upcoming = (it, c) => it.last >= c.t;
  function notPassed(it, c) {
    if (it.date !== c.t || it.end) return true;
    if (it.times && it.times.length) return it.times.some((x) => !x.time || x.time >= c.cutKino);
    return !it.time || it.time >= c.cut;
  }
  const NO_DAY = ["film", "gry", "streaming"];

  const SECTIONS = [
    { id: "dzis", title: "Dziś", icon: "calendar", layout: "list", n: 4, mix: true,
      pred: (it, c) => !it.approx && it.date <= c.t && it.last >= c.t && !(it.end && it.date < c.t) && !NO_DAY.includes(it.cat) && notPassed(it, c) },
    { id: "weekend", title: "Ten weekend", icon: "sparkle", layout: "list", n: 4, mix: true, avoidPrev: "dzis",
      pred: (it, c) => !it.approx && it.date <= c.we[1] && it.last >= c.we[0] && !(it.end && it.date < c.we[0]) && !NO_DAY.includes(it.cat) && notPassed(it, c) },
    { id: "trwa", title: "Trwa teraz", sub: "wystawy i wydarzenia wielodniowe", icon: "frame", sort: "ending",
      pred: (it, c) => !it.approx && !!it.end && it.date <= c.t && it.last >= c.t && it.cat !== "kino" },
    { id: "koncerty", title: "Koncerty", icon: "note", cats: ["koncert"] },
    { id: "teatr", title: "Teatr, opera, taniec", short: "Teatr", icon: "masks", cats: ["teatr"] },
    { id: "kino", title: "W kinie", short: "Kino", icon: "film", cats: ["kino"] },
    { id: "wystawy", title: "Wystawy", icon: "frame", cats: ["wystawa"], home: false },
    { id: "dzieci", title: "Dla dzieci", icon: "smile", pred: (it, c) => it.kids === true && upcoming(it, c) },
    { id: "darmowe", title: "Za darmo", icon: "gift", pred: (it, c) => it.free === true && upcoming(it, c) },
    { id: "spotkania", title: "Spotkania i warsztaty", short: "Spotkania", icon: "users", cats: ["spotkania"] },
    { id: "inne", title: "Festiwale, targi i plener", short: "Festiwale i targi", icon: "flag", cats: ["festiwal", "targi", "sport", "inne"] },
    { id: "wszystkie", title: "Wszystkie wydarzenia", icon: "sparkle", home: false, pred: (it, c) => upcoming(it, c) },
  ];
  SECTIONS.forEach((s) => { if (!s.pred) s.pred = (it, c) => s.cats.includes(it.cat) && upcoming(it, c); });
  const SEC = Object.fromEntries(SECTIONS.map((s) => [s.id, s]));

  function sortKey(it, c) {
    if (it.approx) return "9" + it.end + it.title;
    const d = it.date < c.t ? c.t : it.date;
    return d + (it.time || "99:99");
  }
  function sortItems(arr, sec, c) {
    if (sec && sec.sort === "ending") return arr.sort((a, b) => a.last.localeCompare(b.last) || a.title.localeCompare(b.title, "pl"));
    const k = new Map(arr.map((it) => [it, sortKey(it, c)]));
    return arr.sort((a, b) => k.get(a).localeCompare(k.get(b)) || a.title.localeCompare(b.title, "pl"));
  }
  function sectionItems(sec, c, full) {
    return sortItems(all.filter((it) => inScope(it) && passGlobal(it, full) && sec.pred(it, c)), sec, c);
  }
  // podgląd: kilka kart, różne kategorie (round-robin), bez dat przybliżonych
  function preview(items, n, mix, avoid) {
    const seenT = new Set();
    const fresh = (it) => { const k = norm(it.title); if (seenT.has(k)) return false; seenT.add(k); return true; };
    let pool = items.filter((it) => !it.approx && !(avoid && avoid.has(it.id))).filter(fresh);
    if (pool.length < n) { seenT.clear(); pool = items.filter((it) => !(avoid && avoid.has(it.id))); }
    if (!mix) return pool.slice(0, n);
    const groups = new Map();
    for (const it of pool) { if (!groups.has(it.cat)) groups.set(it.cat, []); groups.get(it.cat).push(it); }
    const out = [];
    const lists = [...groups.values()];
    for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++) for (const l of lists) if (l[i] && out.length < n) out.push(l[i]);
    return out.sort((a, b) => pool.indexOf(a) - pool.indexOf(b));
  }

  /* =====================================================================
     FORMATOWANIE I KARTY
     ===================================================================== */
  function fmtFull(s, withYear) {
    const d = parseISO(s);
    const y = withYear || d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "";
    return `${d.getDate()} ${MONTHS[d.getMonth()]}${y}`;
  }
  function dayWord(s, c) { return s === c.t ? "Dziś" : s === c.tomorrow ? "Jutro" : `${fmtFull(s)}, ${DAYS[parseISO(s).getDay()]}`; }
  function timesText(it) {
    if (it.times && it.times.length > 1) {
      const t = it.times.map((x) => x.time).filter(Boolean);
      return t.slice(0, 4).join(", ") + (t.length > 4 ? ` +${t.length - 4}` : "");
    }
    return it.time;
  }
  function whenText(it, c) {
    c = c || ctx();
    if (it.approx) return `Premiera: ${it.label}`;
    if (it.end) {
      if (it.permanent) return it.date <= c.t ? "Wystawa stała" : `Od ${fmtFull(it.date)}`;
      if (it.date <= c.t) return it.end === c.t ? "Ostatni dzień – dziś" : `Trwa do ${fmtFull(it.end)}`;
      return `${fmtFull(it.date)} – ${fmtFull(it.end)}`;
    }
    const tt = timesText(it);
    return dayWord(it.date, c) + (tt ? ` • ${tt}` : "");
  }
  function placeText(it) {
    const loc = it.locality && it.locality !== it.city && !String(it.city).startsWith(it.locality) ? it.locality : it.city;
    return [it.venue, loc].filter(Boolean).join(", ");
  }
  const isFav = (id) => !!favs[id];
  function favBtn(it, cls) {
    const on = isFav(it.id);
    return `<button class="fav ${cls || ""}${on ? " on" : ""}" type="button" data-fav="${esc(it.id)}" aria-pressed="${on}" aria-label="${on ? "Usuń z ulubionych" : "Dodaj do ulubionych"}">${icon("heart")}</button>`;
  }
  function tagsHTML(it, max) {
    const u = cui(it.cat);
    const t = [];
    if (it.free === true) t.push('<span class="tg tg-green">Darmowe</span>');
    if (it.kids === true) t.push('<span class="tg tg-yellow">Dla dzieci</span>');
    const extra = it.tags.filter((x) => !/^(muzeum|galeria)$/i.test(x)).slice(0, 1);
    extra.forEach((x) => t.push(`<span class="tg tg-blue">${esc(x)}</span>`));
    if (t.length < 2) t.push(`<span class="tg" style="background:${u.tint};color:${u.ink}">${esc((CATS[it.cat] || CATS.inne).name)}</span>`);
    return `<div class="tags">${t.slice(0, max || 3).join("")}</div>`;
  }
  function posterUrl(it, w) {
    if (!it.poster) return "";
    if (typeof it.poster === "string" && /^https?:/.test(it.poster)) return it.poster;
    return `https://images.justwatch.com/poster/${it.poster}/s${w || 166}/p.webp`;
  }
  function thumbHTML(it, kind) {
    const src = posterUrl(it, kind === "hero" ? 592 : 166);
    if (src) return `<img class="art posterimg" alt="" loading="lazy" decoding="async" src="${esc(src)}">`;
    return art(it.cat, it.seed || 0, kind);
  }
  function cardList(it, c) {
    const u = cui(it.cat);
    return `<article class="ecard" style="--cat:${u.ink};--tint:${u.tint}">
      <a class="ecard-a" href="${it.jwId ? `#t/${esc(it.jwId)}` : `#e/${esc(it.id)}`}">
        <div class="thumb">${thumbHTML(it, "thumb")}</div>
        <div class="ebody">
          <h3 class="etitle"><span class="cbadge">${icon(u.icon)}</span><span><span class="cpre">${esc(u.short)}:</span> ${esc(it.title)}</span></h3>
          <div class="erow">${icon("calendar")}<span>${esc(whenText(it, c))}</span></div>
          ${placeText(it) ? `<div class="erow">${icon("pin")}<span>${esc(placeText(it))}</span></div>` : ""}
          ${tagsHTML(it)}
        </div>
      </a>${favBtn(it)}
    </article>`;
  }
  function cardTile(it, c) {
    const u = cui(it.cat);
    return `<article class="tcard" style="--cat:${u.ink};--tint:${u.tint}">
      <a class="tcard-a" href="${it.jwId ? `#t/${esc(it.jwId)}` : `#e/${esc(it.id)}`}">
        <div class="tthumb">${thumbHTML(it, "thumb")}<span class="cbadge on">${icon(u.icon)}</span></div>
        <div class="tbody">
          <div class="cpre">${esc(u.short)}${it.free === true ? ' <span class="tg tg-green mini">Darmowe</span>' : ""}</div>
          <h3>${esc(it.title)}</h3>
          <div class="erow">${icon("calendar")}<span>${esc(whenText(it, c))}</span></div>
          ${placeText(it) ? `<div class="erow">${icon("pin")}<span>${esc(placeText(it))}</span></div>` : ""}
        </div>
      </a>${favBtn(it, "small")}
    </article>`;
  }
  const skeleton = (n) => Array.from({ length: n }, () => '<div class="ecard skel"><div class="thumb"></div><div class="ebody"><i></i><i></i><i class="s"></i></div></div>').join("");

  // pełna lista: grupy dni, potem „Trwa teraz”, potem daty przybliżone
  function groupedList(items, c, shown) {
    const parts = [];
    let cards = 0, lastHead = "";
    const ongoingHead = "Trwa teraz", approxHead = "Bez dokładnej daty";
    const dated = [], ongoing = [], approx = [];
    for (const it of items) (it.approx ? approx : (it.end && it.date < c.t ? ongoing : dated)).push(it);
    const seq = [...dated.map((it) => [it.date, it]), ...ongoing.map((it) => [ongoingHead, it]), ...approx.map((it) => [approxHead, it])];
    for (const [h, it] of seq) {
      if (cards >= shown) break;
      if (h !== lastHead) {
        lastHead = h;
        const label = h === ongoingHead || h === approxHead ? h : (h === c.t ? `Dziś, ${DAYS[parseISO(h).getDay()]}` : h === c.tomorrow ? `Jutro, ${DAYS[parseISO(h).getDay()]}` : `${DAYS[parseISO(h).getDay()]}, ${fmtFull(h)}`);
        parts.push(`<h3 class="dayh">${esc(label)}</h3>`);
      }
      parts.push(cardList(it, c));
      cards++;
    }
    return { html: parts.join(""), cards };
  }
  function plural(n, one, few, many) {
    if (n === 1) return one;
    const d = n % 10, dd = n % 100;
    return d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many;
  }
  const nEv = (n) => `${n.toLocaleString("pl-PL")} ${plural(n, "wydarzenie", "wydarzenia", "wydarzeń")}`;
  const isLoading = () => SOURCES.some((s) => enabled.includes(s.id) && (!store[s.id] || store[s.id].status === "load"));

  /* =====================================================================
     WIDOKI
     ===================================================================== */
  const view = () => $("#view");
  function footerHTML() {
    return `<footer class="foot">
      <p>Dane pobierane na żywo z otwartych baz WolandIT na GitHubie. Godziny i ceny mogą się zmienić – przed wyjściem sprawdź stronę organizatora.</p>
      <p class="promo">Strona stworzona przez <a href="https://linktr.ee/czas" target="_blank" rel="noopener">WolandIT</a> • <a href="https://po1.pl" target="_blank" rel="noopener">po1.pl</a> • strony internetowe i branding</p>
      <p class="promo">Aplikacja Sagitta – oficjalna aplikacja klubu KMF Sagitta: kalendarz fantasy, książka dnia i spotkania → <a href="https://play.google.com/store/apps/details?id=pl.kmfsagitta.sagitta_fandom_new" target="_blank" rel="noopener">Google Play</a></p>
    </footer>`;
  }
  function noticeHTML() {
    const bad = SOURCES.filter((s) => enabled.includes(s.id) && store[s.id] && store[s.id].status === "err").map((s) => s.label);
    const cached = SOURCES.filter((s) => enabled.includes(s.id) && store[s.id] && store[s.id].status === "cache").map((s) => s.label);
    const m = [];
    if (bad.length) m.push(`Nie udało się pobrać: ${bad.join(", ")}. Reszta działa normalnie.`);
    if (cached.length) m.push(`Brak połączenia – pokazuję zapisaną kopię danych (${cached.length} ${plural(cached.length, "baza", "bazy", "baz")}).`);
    return m.length ? `<div class="notice">${icon("info")}<span>${esc(m.join(" "))}</span></div>` : "";
  }
  function activeFiltersHTML(full) {
    const a = [];
    if (full && filt.range !== "all") a.push(["range", RANGES.find((r) => r[0] === filt.range)[1]]);
    if (full && filt.cat) a.push(["cat", (CATS[filt.cat] || {}).name || filt.cat]);
    if (filt.free) a.push(["free", "Za darmo"]);
    if (filt.kids) a.push(["kids", "Dla dzieci"]);
    if (filt.district) a.push(["district", filt.district]);
    if (!a.length) return "";
    return `<div class="afilters">${a.map(([k, l]) => `<button type="button" class="achip" data-clear="${k}">${esc(l)} ${icon("x")}</button>`).join("")}<button type="button" class="linkbtn" data-clear="all">Wyczyść</button></div>`;
  }
  function heroHTML() {
    const c = effCity();
    return `<h1 class="pagetitle">Wydarzenia ${esc(cityLoc(c))}</h1>
      <p class="lead">${c === ALL ? "Odkrywaj najlepsze wydarzenia w całym kraju" : "Odkrywaj najlepsze wydarzenia w mieście"}</p>`;
  }
  function syncChrome() {
    const lab = $("#cityLabel");
    if (lab) lab.textContent = city ? cityName(effCity()) : "Wybierz miasto";
    const qi = $("#q");
    if (qi) {
      qi.placeholder = route.base === "gry" ? "Szukaj gier…" : route.base === "kino" ? "Szukaj premier kinowych…" : "Szukaj wydarzeń, artystów, miejsc…";
    }
    syncJwHint();
    const btn = $("#cityBtn");
    if (btn) btn.setAttribute("aria-label", city ? `Miasto: ${cityName(effCity())}. Zmień miasto` : "Wybierz miasto");
    const nonDef = Object.keys(F_DEF).some((k) => filt[k] !== F_DEF[k]) || enabled.length !== SOURCES.length;
    document.querySelectorAll("#filterBtn, .filterbtn").forEach((b) => b.classList.toggle("dot", nonDef));
    syncInstallUI();
    const h = $("#chrome");
    if (h) document.documentElement.style.setProperty("--chrome-h", h.offsetHeight + "px");
  }

  function isStandalone() {
    return (window.matchMedia && (
      window.matchMedia("(display-mode: standalone)").matches
      || window.matchMedia("(display-mode: fullscreen)").matches
      || window.matchMedia("(display-mode: minimal-ui)").matches
    )) || navigator.standalone === true;
  }
  // Kolejność ma znaczenie: Brave/Opera/Edge/Samsung/DDG/Firefox przed ogólnym Chrome.
  function installKind() {
    const ua = navigator.userAgent || "";
    const brave = !!(navigator.brave && (typeof navigator.brave.isBrave === "function" || navigator.brave.isBrave === true));
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (ios) {
      if (brave || /Brave/i.test(ua)) return "ios-brave";
      if (/FxiOS/i.test(ua)) return "fxios";
      if (/CriOS/i.test(ua)) return "ios-chrome";
      if (/EdgiOS/i.test(ua)) return "ios-edge";
      if (/OPiOS|OPT\//i.test(ua)) return "ios-opera";
      if (/DuckDuckGo/i.test(ua)) return "ios-ddg";
      return "ios";
    }
    if (/DuckDuckGo/i.test(ua)) return "ddg";
    if (/SamsungBrowser/i.test(ua)) return "samsung";
    if (brave || /Brave/i.test(ua)) return "brave";
    if (/OPR\/|Opera/i.test(ua)) return "opera";
    if (/Edg/i.test(ua)) return "edge";
    if (/Firefox|Fennec/i.test(ua)) return "firefox";
    if (/Chrome|Chromium|CriOS/i.test(ua)) return "chrome";
    return "other";
  }
  function installHelp(kind) {
    const steps = {
      firefox: {
        title: "Firefox i Fennec",
        lead: "Ta przeglądarka nie otwiera okna instalacji z wnętrza aplikacji. Dodaj skrót z menu samej przeglądarki.",
        ol: [
          "Dotknij menu przeglądarki (trzy kropki <kbd>⋮</kbd>) na dolnym lub górnym pasku, obok adresu strony – nie przycisku „…” w tej aplikacji.",
          "Wybierz <b>Zainstaluj</b> albo <b>Dodaj do ekranu głównego</b>, potem <b>Dodaj</b>."
        ],
        hint: "Jeśli nic się nie pojawia: w ustawieniach Androida otwórz Aplikacje → Fennec (lub Firefox) → Uprawnienia i włącz tworzenie skrótów na ekranie głównym. Potem spróbuj jeszcze raz."
      },
      ddg: {
        title: "DuckDuckGo",
        lead: "DuckDuckGo nie ma okna instalacji w aplikacji. Skrót dodajesz z menu przeglądarki.",
        ol: [
          "Dotknij menu przeglądarki (trzy kropki <kbd>⋮</kbd>) na pasku DuckDuckGo.",
          "Wybierz <b>Dodaj do ekranu głównego</b>, potem potwierdź."
        ]
      },
      samsung: {
        title: "Samsung Internet",
        lead: "Jeśli nie pojawiło się automatyczne okno, dodaj aplikację z menu przeglądarki.",
        ol: [
          "Dotknij menu przeglądarki (trzy kreski lub <kbd>⋮</kbd>) na dole ekranu.",
          "Wybierz <b>Dodaj stronę do</b> albo <b>Dodaj skrót do ekranu głównego</b>, potem <b>Dodaj</b>."
        ]
      },
      brave: {
        title: "Brave",
        lead: "Jeśli nie pojawiło się automatyczne okno instalacji, użyj menu przeglądarki.",
        ol: [
          "Dotknij menu Brave (trzy kropki <kbd>⋮</kbd>).",
          "Wybierz <b>Zainstaluj aplikację</b> albo <b>Dodaj do ekranu głównego</b>, potem potwierdź."
        ]
      },
      opera: {
        title: "Opera",
        lead: "Jeśli nie pojawiło się automatyczne okno instalacji, użyj menu przeglądarki.",
        ol: [
          "Dotknij logo Opery lub przycisku menu na dole ekranu.",
          "Wybierz <b>Ekran główny</b> albo <b>Dodaj do ekranu głównego</b>, potem potwierdź."
        ]
      },
      edge: {
        title: "Microsoft Edge",
        lead: "Jeśli nie pojawiło się automatyczne okno instalacji, użyj menu przeglądarki.",
        ol: [
          "Dotknij menu Edge (trzy kropki <kbd>⋮</kbd>).",
          "Wybierz <b>Dodaj do telefonu</b> albo <b>Zainstaluj aplikację</b>, potem potwierdź."
        ]
      },
      chrome: {
        title: "Chrome",
        lead: "Jeśli nie pojawiło się automatyczne okno instalacji, użyj menu przeglądarki.",
        ol: [
          "Dotknij menu Chrome (trzy kropki <kbd>⋮</kbd>) na pasku przeglądarki.",
          "Wybierz <b>Zainstaluj aplikację</b> albo <b>Dodaj do ekranu głównego</b>, potem <b>Zainstaluj</b>."
        ]
      },
      ios: {
        title: "iPhone i iPad",
        lead: "Na iPhonie i iPadzie aplikację dodaje się przez udostępnianie, nie przez ten przycisk. Te same kroki działają w Safari, Brave i innych przeglądarkach.",
        ol: [
          "Dotknij ikony <b>Udostępnij</b> (kwadrat ze strzałką) w pasku adresu albo w menu przeglądarki.",
          "Przewiń listę i wybierz <b>Do ekranu początkowego</b>, potem <b>Dodaj</b>."
        ],
        fine: "Starszy iOS (&lt;16.4)? Otwórz stronę w Safari."
      },
      "ios-brave": {
        title: "Brave na iPhone’ie i iPadzie",
        lead: "W Brave na iOS dodajesz aplikację przez arkusz udostępniania, w tej samej przeglądarce.",
        ol: [
          "Dotknij ikony <b>Udostępnij</b> (kwadrat ze strzałką) w pasku adresu albo w menu przeglądarki.",
          "Przewiń listę i wybierz <b>Do ekranu początkowego</b>, potem <b>Dodaj</b>."
        ],
        fine: "Starszy iOS (&lt;16.4)? Otwórz stronę w Safari."
      },
      "ios-chrome": {
        title: "Chrome na iPhone’ie i iPadzie",
        lead: "W Chrome na iOS dodajesz aplikację przez arkusz udostępniania, w tej samej przeglądarce.",
        ol: [
          "Dotknij ikony <b>Udostępnij</b> (kwadrat ze strzałką) w pasku adresu.",
          "Przewiń listę i wybierz <b>Do ekranu początkowego</b>, potem <b>Dodaj</b>."
        ],
        fine: "Starszy iOS (&lt;16.4)? Otwórz stronę w Safari."
      },
      "ios-edge": {
        title: "Edge na iPhone’ie i iPadzie",
        lead: "W Edge na iOS dodajesz aplikację przez arkusz udostępniania, w tej samej przeglądarce.",
        ol: [
          "Dotknij ikony <b>Udostępnij</b> (kwadrat ze strzałką) w pasku adresu albo w menu Edge.",
          "Przewiń listę i wybierz <b>Do ekranu początkowego</b>, potem <b>Dodaj</b>."
        ],
        fine: "Starszy iOS (&lt;16.4)? Otwórz stronę w Safari."
      },
      "ios-opera": {
        title: "Opera na iPhone’ie i iPadzie",
        lead: "W Operze na iOS dodajesz aplikację przez arkusz udostępniania, w tej samej przeglądarce.",
        ol: [
          "Dotknij ikony <b>Udostępnij</b> (kwadrat ze strzałką) w pasku adresu albo w menu Opery.",
          "Przewiń listę i wybierz <b>Do ekranu początkowego</b>, potem <b>Dodaj</b>."
        ],
        fine: "Starszy iOS (&lt;16.4)? Otwórz stronę w Safari."
      },
      "ios-ddg": {
        title: "DuckDuckGo na iPhone’ie i iPadzie",
        lead: "W DuckDuckGo na iOS dodajesz aplikację przez arkusz udostępniania, w tej samej przeglądarce.",
        ol: [
          "Dotknij ikony <b>Udostępnij</b> (kwadrat ze strzałką) w pasku adresu albo w menu przeglądarki.",
          "Przewiń listę i wybierz <b>Do ekranu początkowego</b>, potem <b>Dodaj</b>."
        ],
        fine: "Starszy iOS (&lt;16.4)? Otwórz stronę w Safari."
      },
      fxios: {
        title: "Firefox na iPhone’ie i iPadzie",
        lead: "W Firefoksie na iOS dodajesz aplikację przez arkusz udostępniania, w tej samej przeglądarce.",
        ol: [
          "Dotknij menu przeglądarki, potem <b>Udostępnij</b>.",
          "Wybierz <b>Do ekranu początkowego</b>, potem <b>Dodaj</b>."
        ],
        fine: "Starszy iOS (&lt;16.4)? Otwórz stronę w Safari."
      },
      other: {
        title: "Dodaj do ekranu głównego",
        lead: "W tej przeglądarce otwórz menu (zwykle trzy kropki) i poszukaj opcji instalacji.",
        ol: [
          "Otwórz menu przeglądarki (trzy kropki <kbd>⋮</kbd> albo przycisk Udostępnij).",
          "Wybierz <b>Zainstaluj aplikację</b> albo <b>Dodaj do ekranu głównego</b> i potwierdź.",
          "Na iPhonie i iPadzie: Udostępnij → <b>Do ekranu początkowego</b> → Dodaj."
        ]
      }
    };
    const d = steps[kind] || steps.other;
    return { kind, ...d };
  }
  function installHelpHTML(kind) {
    const d = installHelp(kind);
    const name = kind === "other" ? "tej przeglądarki" : d.title;
    return `<p>Instrukcja dla <b>${name}</b>. ${d.lead}</p>
      <ol>${d.ol.map((t) => `<li>${t}</li>`).join("")}</ol>
      ${d.hint ? `<p class="hint">${d.hint}</p>` : ""}
      ${d.fine ? `<p class="fine">${d.fine}</p>` : ""}`;
  }
  function syncInstallUI() {
    const on = isStandalone();
    document.body.classList.toggle("standalone", on);
    const inst = $("#menuInstall");
    if (inst) inst.hidden = on;
  }
  function openInstallHelp() {
    const dlg = $("#installDlg"), body = $("#installBody");
    if (!dlg || !body) return;
    body.innerHTML = installHelpHTML(installKind());
    if (!dlg.open) dlg.showModal();
  }
  function closeInstallHelp() {
    const dlg = $("#installDlg");
    if (dlg && dlg.open) dlg.close();
  }
  function requestInstall() {
    closeMenu();
    if (isStandalone()) { toast("Aplikacja jest już na ekranie głównym."); return; }
    if (deferredInstall) {
      deferredInstall.prompt();
      deferredInstall.userChoice.finally(() => { deferredInstall = null; syncChrome(); });
      return;
    }
    openInstallHelp();
  }


  const PLAT_GROUPS = [
    { id: "pc", label: "PC", match: ["PC"] },
    { id: "ps", label: "PlayStation", match: ["PS4", "PS5"] },
    { id: "xbox", label: "Xbox", match: ["XONE", "XSX"] },
    { id: "switch", label: "Switch", match: ["Switch", "Switch 2"] },
    { id: "mobile", label: "Mobile", match: ["Android", "iOS"] },
    { id: "mac", label: "macOS", match: ["macOS"] },
  ];
  function platGroup(name) {
    return (PLAT_GROUPS.find((g) => g.match.includes(name)) || {}).id || "";
  }
  function ymOf(isoDate) { return (isoDate || "").slice(0, 7); }
  function monthLabel(ym) {
    const [y, m] = ym.split("-").map(Number);
    return `${MONTHS_NOM[m - 1]} ${y}`;
  }
  function catalogPool(kind) {
    if (kind === "gry") return all.filter((it) => it.src === "gry" || it.cat === "gry");
    if (kind === "kino") return all.filter((it) => it.src === "filmy" && it.channel !== "vod");
    return all.filter((it) => it.src === "streaming" || it.cat === "streaming");
  }
  function passCatalog(it, kind, c) {
    if (kind === "gry") {
      if (tabFilt.gryPlat) {
        const g = PLAT_GROUPS.find((x) => x.id === tabFilt.gryPlat);
        if (!g || !(it.platforms || []).some((p) => g.match.includes(p))) return false;
      }
      if (tabFilt.gryMonth && ymOf(it.date) !== tabFilt.gryMonth) return false;
      return true;
    }
    if (kind === "kino") {
      const r = tabFilt.kinoRange || "all";
      if (r === "week") { const a = addDays(c.t, -7), b = addDays(c.t, 6); return it.date >= a && it.date <= b; }
      if (r === "month") return ymOf(it.date) === ymOf(c.t) || (it.date >= c.t && it.date <= addDays(c.t, 29));
      return it.last >= addDays(c.t, -7);
    }
    if (tabFilt.streamKind === "film" && it.kind === "serial") return false;
    if (tabFilt.streamKind === "serial" && it.kind !== "serial") return false;
    if (tabFilt.streamProv && !(it.offers || []).some((o) => o.id === tabFilt.streamProv)) return false;
    return true;
  }
  function catalogChip(on, attrs, label) {
    return `<button type="button" class="chip${on ? " on" : ""}" ${attrs}>${esc(label)}</button>`;
  }
  /* =====================================================================
     KATALOG „GDZIE OBEJRZEĆ?” – leniwe wyszukiwanie w całym indeksie
     ===================================================================== */
  const JW_RAW = `${RAW}gdzie-obejrzec/main/`;
  const JW_SITE = `${PAGES}gdzie-obejrzec/`;
  const JW_MODES = [
    { types: [0], title: "W abonamencie" },
    { types: [1, 2], title: "Za darmo (także z reklamami)" },
    { types: [3], title: "Do wypożyczenia" },
    { types: [4], title: "Do kupienia" },
  ];
  const JW = {
    status: "idle", items: [], providers: [], byId: new Map(), chunks: 128,
    updated: "", error: "", fromCache: false, promise: null, timings: null,
    chunkCache: {}, metaPromise: null, meta: null,
  };
  let jwQ = "";
  let jwLimit = 50;

  function jwYmdToIso(n) {
    if (!n || n < 10000101) return "";
    const y = Math.floor(n / 10000), m = Math.floor((n % 10000) / 100), d = n % 100;
    return `${y}-${pad(m)}-${pad(d)}`;
  }
  function unpackJw(a, chunks) {
    const title = a[1] || "", orig = a[2] || "";
    return {
      id: (a[4] ? "ts" : "tm") + a[0],
      num: a[0], title, orig, year: a[3] || 0, type: a[4] ? 1 : 0,
      poster: a[5] || 0, imdb: a[6], dateNum: a[7] || 0, date: jwYmdToIso(a[7]),
      chunk: a[0] % chunks, offers: a[8] || [],
      n: norm(title + " " + orig), nt: norm(title), no: norm(orig),
    };
  }
  async function fetchJwJson(path, ms) {
    let lastErr = "", data = null, fromCache = false, text = "", tNet = 0, tParse = 0;
    for (const base of [JW_RAW, JW_SITE]) {
      try {
        const t0 = performance.now();
        const r = await fetchWithTimeout(base + path, ms || 25000);
        if (!r.ok) throw new Error("HTTP " + r.status);
        text = await r.text();
        tNet = performance.now() - t0;
        const t1 = performance.now();
        data = JSON.parse(text);
        tParse = performance.now() - t1;
        fromCache = r.headers.get("X-CNZ-Cache") === "1";
        break;
      } catch (e) { lastErr = e.name === "AbortError" ? "przekroczony czas" : (e.message || String(e)); }
    }
    if (!data && "caches" in window) {
      try {
        const r = (await caches.match(JW_RAW + path)) || (await caches.match(JW_SITE + path));
        if (r) {
          const t1 = performance.now();
          text = await r.text();
          data = JSON.parse(text);
          tParse = performance.now() - t1;
          fromCache = true;
        }
      } catch (e) { /* brak cache */ }
    }
    if (!data) throw new Error(lastErr || "brak danych");
    return { data, fromCache, bytes: text.length, netMs: tNet, parseMs: tParse };
  }
  function loadJwMeta() {
    if (JW.meta) return Promise.resolve(JW.meta);
    if (JW.metaPromise) return JW.metaPromise;
    JW.metaPromise = fetchJwJson("data/providers.json", 10000).then(({ data }) => {
      JW.meta = data;
      if (data.chunks) JW.chunks = data.chunks;
      if (data.providers && data.providers.length) JW.providers = data.providers;
      return data;
    }).catch((e) => { JW.metaPromise = null; throw e; });
    return JW.metaPromise;
  }
  function loadJwIndex() {
    if (JW.status === "ok" || JW.status === "cache") return Promise.resolve(JW);
    if (JW.promise) return JW.promise;
    JW.status = "load";
    paintJwStatus();
    const t0 = performance.now();
    JW.promise = fetchJwJson("data/index.json", 45000).then(({ data, fromCache, bytes, netMs, parseMs }) => {
      const tU0 = performance.now();
      const chunks = data.chunks || 128;
      JW.chunks = chunks;
      JW.providers = data.providers || JW.providers;
      JW.updated = data.updated || "";
      JW.items = (data.items || []).map((a, i) => { const it = unpackJw(a, chunks); it.rank = i; return it; });
      JW.byId = new Map(JW.items.map((it) => [it.id, it]));
      JW.fromCache = fromCache;
      JW.status = fromCache ? "cache" : "ok";
      const unpackMs = performance.now() - tU0;
      JW.timings = {
        netMs: Math.round(netMs), parseMs: Math.round(parseMs), unpackMs: Math.round(unpackMs),
        totalMs: Math.round(performance.now() - t0), bytes, count: JW.items.length, fromCache,
      };
      paintJwStatus();
      return JW;
    }).catch((e) => {
      JW.status = "err";
      JW.error = e.message || String(e);
      JW.promise = null;
      paintJwStatus();
      throw e;
    });
    return JW.promise;
  }
  function ensureJwIndex() {
    return loadJwIndex().then(() => { renderJwResults(); return JW; }).catch(() => { renderJwResults(); });
  }
  function jwMatchesFilters(it) {
    if (tabFilt.streamKind === "film" && it.type) return false;
    if (tabFilt.streamKind === "serial" && !it.type) return false;
    if (tabFilt.streamProv) {
      const ix = JW.providers.findIndex((p) => p.id === tabFilt.streamProv);
      if (ix < 0) return false;
      return it.offers.some((o) => (o >> 3) === ix);
    }
    return true;
  }
  function searchJw(q, limit) {
    const toks = norm(q).split(" ").filter(Boolean);
    if (!toks.length || !JW.items.length) return [];
    const joined = toks.join(" ");
    const res = [];
    for (let i = 0; i < JW.items.length; i++) {
      const it = JW.items[i];
      if (!jwMatchesFilters(it)) continue;
      let score = 0, ok = true;
      for (let k = 0; k < toks.length; k++) {
        const t = toks[k]; let s = 0;
        if (it.nt === joined) s = 100;
        else if (it.nt.indexOf(t) === 0) s = 60;
        else if (it.n.indexOf(" " + t) >= 0 || it.n.indexOf(t) === 0) s = 40;
        else if (t.length >= 3 && it.n.indexOf(t) >= 0) s = 10;
        else { ok = false; break; }
        score += s;
      }
      if (ok) res.push([score, it]);
    }
    res.sort((a, b) => b[0] - a[0] || a[1].rank - b[1].rank);
    return limit ? res.slice(0, limit).map((r) => r[1]) : res.map((r) => r[1]);
  }
  function jwItemToEvent(it) {
    const names = [], seen = new Set();
    (it.offers || []).forEach((o) => {
      const packed = typeof o === "number";
      const name = packed ? ((JW.providers[o >> 3] || {}).name) : o.name;
      if (name && !seen.has(name)) { seen.add(name); names.push(name); }
    });
    const iso = it.date || (it.year ? `${it.year}-01-01` : "");
    return {
      id: "jw" + it.id, jwId: it.id, title: it.title, orig: it.orig,
      date: iso || todayISO(), end: "", time: "", approx: !it.date, label: it.date ? "" : (it.year ? String(it.year) : ""),
      venue: names.slice(0, 3).join(", ") || "Streaming", city: "", cat: "streaming", national: true,
      tags: [it.type ? "serial" : "film", ...names.slice(0, 3)],
      url: `${JW_SITE}#t/${encodeURIComponent(it.id)}`,
      origin: "JustWatch", poster: it.poster || 0, imdb: it.imdb, kind: it.type ? "serial" : "film",
      offers: names.map((n) => ({ name: n })), src: "streaming", seed: hash(it.id), last: iso || todayISO(),
    };
  }
  function getItem(id) {
    if (!id) return null;
    if (byId.has(id)) return byId.get(id);
    if (favs[id]) return favs[id];
    if (id.startsWith("jw") && JW.byId.has(id.slice(2))) return jwItemToEvent(JW.byId.get(id.slice(2)));
    return null;
  }
  function loadJwChunk(n) {
    if (JW.chunkCache[n]) return JW.chunkCache[n];
    const path = "data/d/" + String(n).padStart(3, "0") + ".json";
    JW.chunkCache[n] = fetchJwJson(path, 20000).then(({ data }) => data).catch((e) => { delete JW.chunkCache[n]; throw e; });
    return JW.chunkCache[n];
  }
  function chunkIndexFor(jwId) {
    const num = parseInt(String(jwId).replace(/^[a-z]+/i, ""), 10);
    return Number.isFinite(num) ? num % (JW.chunks || 128) : 0;
  }
  function jwOffersHTML(detailOffers, providers) {
    const provs = providers || JW.providers || [];
    if (!detailOffers || !detailOffers.length) return `<p class="empty">Brak ofert online w Polsce.</p>`;
    let html = "";
    JW_MODES.forEach((g) => {
      const list = detailOffers.filter((o) => g.types.indexOf(o[1]) >= 0);
      if (!list.length) return;
      html += `<h4 class="jw-h">${esc(g.title)}</h4><div class="jw-list">` + list.map((o) => {
        const name = (provs[o[0]] || {}).name || "Serwis";
        const price = o[2] != null ? `${Number(o[2]).toFixed(2).replace(".", ",")} zł` : (o[1] === 2 ? "z reklamami" : "");
        const inner = `<span class="jw-name"><span class="b t${o[1]}">${esc(name)}</span></span><span class="jw-pr">${esc(price)}${o[3] ? ' <span class="go">Otwórz ↗</span>' : ""}</span>`;
        return o[3] ? `<a class="jw-off" target="_blank" rel="noopener noreferrer" href="${esc(o[3])}">${inner}</a>` : `<div class="jw-off">${inner}</div>`;
      }).join("") + "</div>";
    });
    return html || `<p class="empty">Brak ofert online w Polsce.</p>`;
  }
  function findJwSource(id) {
    if (JW.byId.has(id)) return jwItemToEvent(JW.byId.get(id));
    const fromNews = ((store.streaming && store.streaming.items) || []).find((x) => x.jwId === id);
    return fromNews || null;
  }
  function paintJwStatus() {
    const box = $("#jwStatus");
    if (!box) return;
    if (JW.status === "load") {
      box.hidden = false;
      box.innerHTML = `<span class="jw-spin" aria-hidden="true"></span> Wczytuję katalog filmów i seriali (ok. 2 MB – pobieram tylko raz)…`;
    } else if (JW.status === "err") {
      box.hidden = false;
      box.innerHTML = `Nie udało się wczytać katalogu${JW.error ? ` (${esc(JW.error)})` : ""}. <button type="button" class="linkbtn" data-jwretry>Spróbuj ponownie</button>`;
    } else if (JW.status === "ok" || JW.status === "cache") {
      const n = JW.items.length.toLocaleString("pl-PL");
      box.hidden = !jwQ.trim();
      box.innerHTML = JW.fromCache ? `Katalog z pamięci urządzenia • ${n} tytułów.` : `${n} tytułów w katalogu.`;
    } else box.hidden = true;
  }
  function renderJwResults() {
    const out = $("#jwOut");
    const news = $("#jwNews");
    const sugg = $("#jwSugg");
    paintJwStatus();
    if (!out) return;
    const qv = jwQ.trim();
    if (!qv || JW.status === "idle" || JW.status === "load") {
      if (sugg) { sugg.hidden = true; sugg.innerHTML = ""; }
      if (news) news.hidden = false;
      out.hidden = true;
      out.innerHTML = "";
      return;
    }
    if (news) news.hidden = true;
    out.hidden = false;
    if (JW.status === "err") { out.innerHTML = ""; return; }
    const allHits = searchJw(qv, 0);
    const hits = allHits.slice(0, jwLimit);
    const c = ctx();
    let html = `<p class="count">Wyniki dla „${esc(qv)}”: <strong>${allHits.length.toLocaleString("pl-PL")}</strong></p>`;
    if (!hits.length) html += `<p class="empty">Nic nie znaleziono w katalogu. Spróbuj innego tytułu albo wyczyść filtry. Katalog ma najpopularniejsze tytuły – bardzo niszowego filmu może w nim nie być.</p>`;
    else {
      html += `<div class="vlist">${hits.map((it) => cardList(jwItemToEvent(it), c)).join("")}</div>`;
      if (allHits.length > hits.length) html += `<button class="morebtn" type="button" data-jwmore>Pokaż więcej (${(allHits.length - hits.length).toLocaleString("pl-PL")})</button>`;
    }
    out.innerHTML = html;
    if (sugg && document.activeElement && document.activeElement.id === "jwQ") {
      const top = allHits.slice(0, 8);
      sugg.innerHTML = top.map((it) => `<li role="option" data-jwsugg="${esc(it.id)}"><b>${esc(it.title)}</b> <small>${esc([it.year || "", it.type ? "serial" : "film"].filter(Boolean).join(" • "))}</small></li>`).join("");
      sugg.hidden = !top.length;
    } else if (sugg) sugg.hidden = true;
  }
  async function renderJwDetail(id) {
    const el = $("#detail");
    el.dataset.id = id;
    let ev = findJwSource(id);
    if (!ev) {
      el.innerHTML = `<div class="dmiss"><button class="iconbtn" type="button" data-back aria-label="Wstecz">${icon("back")}</button><p>Wczytuję tytuł…</p></div>`;
      try { await loadJwIndex(); ev = findJwSource(id); } catch (e) { /* poniżej komunikat */ }
    }
    if (!ev) {
      el.innerHTML = `<div class="dmiss"><button class="iconbtn" type="button" data-back>${icon("back")}</button><h2>Nie znaleziono tytułu</h2><p>Może go nie być w katalogu najpopularniejszych pozycji.</p><a class="btn2" href="#streaming">Wróć do streamingu</a></div>`;
      return;
    }
    ev = Object.assign({}, ev, { jwId: id, cat: "streaming" });
    el.innerHTML = detailHTML(ev);
    enrichJwDetail(el, ev);
  }
  async function enrichJwDetail(el, ev) {
    const box = el.querySelector("#jwOffersBox");
    if (!box || !ev.jwId) return;
    box.innerHTML = `<p class="jw-load"><span class="jw-spin" aria-hidden="true"></span> Wczytuję oferty i ceny…</p>`;
    try {
      await loadJwMeta();
      const ch = await loadJwChunk(chunkIndexFor(ev.jwId));
      const d = ch[ev.jwId] || {};
      let html = "";
      if (d.desc) html += `<p class="jw-desc">${esc(d.desc)}</p>`;
      const extra = [];
      if (d.age) extra.push("od lat " + d.age);
      if (d.runtime) extra.push(d.runtime + " min");
      if (d.seasons) extra.push(d.seasons + (d.seasons === 1 ? " sezon" : d.seasons < 5 ? " sezony" : " sezonów"));
      if (d.genres && d.genres.length) extra.push(d.genres.join(", "));
      if (extra.length) html += `<p class="jw-meta">${esc(extra.join(" • "))}</p>`;
      html += jwOffersHTML(d.offers, JW.providers);
      const ext = [];
      if (d.path) ext.push(`<a href="https://www.justwatch.com${esc(d.path)}" target="_blank" rel="noopener">JustWatch ↗</a>`);
      if (d.imdbId) ext.push(`<a href="https://www.imdb.com/title/${esc(d.imdbId)}/" target="_blank" rel="noopener">IMDb ↗</a>`);
      ext.push(`<a href="${JW_SITE}#t/${encodeURIComponent(ev.jwId)}" target="_blank" rel="noopener">Otwórz w „Gdzie obejrzeć?” ↗</a>`);
      html += `<p class="jw-ext">${ext.join(" • ")}</p>`;
      box.innerHTML = html;
    } catch (e) {
      box.innerHTML = `<p class="empty">Nie udało się wczytać ofert. <a href="${JW_SITE}#t/${encodeURIComponent(ev.jwId)}" target="_blank" rel="noopener">Otwórz w „Gdzie obejrzeć?”</a></p>`;
    }
  }
  function syncJwHint() {
    const el = $("#jwHint");
    if (!el) return;
    const term = ($("#q") && $("#q").value ? $("#q").value : q).trim();
    const show = term.length >= 2 && !["streaming", "miasto"].includes(route.base) && !route.detail && !route.title;
    el.hidden = !show;
    const btn = el.querySelector("[data-jwsearch]");
    if (btn) btn.textContent = `Szukaj „${term}” w streamingu`;
  }
  function goJwSearch(term) {
    jwQ = String(term || "").trim();
    jwLimit = 50;
    if (route.base === "streaming") { const inp = $("#jwQ"); if (inp) inp.value = jwQ; ensureJwIndex(); }
    else location.hash = "#streaming";
  }


    function renderCatalog(kind) {
    const c = ctx();
    const meta = {
      gry: { title: "Premiery gier", lead: "Nadchodzące i niedawne premiery na PC, konsolach i urządzeniach mobilnych.", icon: "gamepad", src: "gry" },
      kino: { title: "Premiery kinowe", lead: "Nowe filmy w polskich kinach. Oferty online sprawdzisz też w „Gdzie obejrzeć?”.", icon: "clapper", src: "filmy" },
      streaming: { title: "Nowości w streamingu", lead: "Tytuły, które w ostatnich miesiącach pojawiły się w abonamencie lub za darmo w polskich serwisach.", icon: "play", src: "streaming" },
    }[kind];
    const src = SRC[meta.src] || {};
    const st = store[meta.src] || {};
    let items = catalogPool(kind).filter((it) => passCatalog(it, kind, c));
    if (q) {
      const words = norm(q).split(" ").filter(Boolean);
      items = items.filter((it) => words.every((w) => it.search.includes(w)));
    }
    items = sortItems(items, null, c);
    const key = kind;
    const shown = listShown[key] || PAGE;
    let chips = "";
    if (kind === "gry") {
      const plats = PLAT_GROUPS.filter((g) => catalogPool(kind).some((it) => (it.platforms || []).some((p) => g.match.includes(p))));
      const months = [...new Set(catalogPool(kind).map((it) => ymOf(it.date)).filter(Boolean))].sort();
      chips = `<div class="chipblock"><span class="chip-lbl">Platforma</span><nav class="chips">${catalogChip(!tabFilt.gryPlat, 'data-tabf="gryPlat" data-v=""', "Wszystkie")}${plats.map((g) => catalogChip(tabFilt.gryPlat === g.id, `data-tabf="gryPlat" data-v="${g.id}"`, g.label)).join("")}</nav></div>
        <div class="chipblock"><span class="chip-lbl">Miesiąc</span><nav class="chips">${catalogChip(!tabFilt.gryMonth, 'data-tabf="gryMonth" data-v=""', "Wszystkie")}${months.map((m) => catalogChip(tabFilt.gryMonth === m, `data-tabf="gryMonth" data-v="${m}"`, monthLabel(m))).join("")}</nav></div>`;
    } else if (kind === "kino") {
      chips = `<div class="chipblock"><span class="chip-lbl">Kiedy</span><nav class="chips">${[
        ["all", "Wszystkie"], ["week", "Ten tydzień"], ["month", "Ten miesiąc"],
      ].map(([id, lab]) => catalogChip(tabFilt.kinoRange === id, `data-tabf="kinoRange" data-v="${id}"`, lab)).join("")}</nav></div>`;
    } else {
      const provs = (st.items && store.streaming && (store.streaming.items[0] && true) ? null : null);
      const seen = new Map();
      for (const it of catalogPool(kind)) for (const o of (it.offers || [])) if (!seen.has(o.id)) seen.set(o.id, o.name);
      const provList = [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], "pl"));
      chips = `<div class="chipblock"><span class="chip-lbl">Typ</span><nav class="chips">${[
        ["all", "Wszystko"], ["film", "Filmy"], ["serial", "Seriale"],
      ].map(([id, lab]) => catalogChip(tabFilt.streamKind === id, `data-tabf="streamKind" data-v="${id}"`, lab)).join("")}</nav></div>
        <div class="chipblock"><span class="chip-lbl">Serwis</span><nav class="chips">${catalogChip(!tabFilt.streamProv, 'data-tabf="streamProv" data-v=""', "Wszystkie")}${provList.map(([id, name]) => catalogChip(tabFilt.streamProv === id, `data-tabf="streamProv" data-v="${esc(id)}"`, name)).join("")}</nav></div>`;
    }
    const g = groupedList(items, c, shown);
    const loading = !st.status || st.status === "load";
    const err = st.status === "err";
    const more = g.cards < items.length ? `<button class="morebtn" type="button" data-more="${key}">Pokaż więcej (${items.length - g.cards})</button>` : "";
    const empty = loading ? skeleton(4) : `<div class="empty">${icon("search")}<p>${err ? "Nie udało się wczytać danych. Spróbuj odświeżyć." : (q ? "Nic nie pasuje do wyszukiwania i filtrów." : "Brak tytułów dla wybranych filtrów.")}</p>${err ? `<button class="btn2" type="button" data-refresh>Odśwież dane</button>` : ""}</div>`;
    const sub = loading && !items.length ? "Wczytuję…" : `${items.length.toLocaleString("pl-PL")} ${plural(items.length, "tytuł", "tytuły", "tytułów")}`;
    const srcNote = kind === "streaming" ? `<p class="ssub">Źródło: JustWatch • <a href="${PAGES}gdzie-obejrzec/" target="_blank" rel="noopener">Gdzie obejrzeć?</a></p>` :
      (kind === "kino" ? `<p class="ssub">Źródło: Filmweb • <a href="${PAGES}gdzie-obejrzec/" target="_blank" rel="noopener">Sprawdź, gdzie obejrzeć online</a></p>` : "");
    const jwBox = kind === "streaming" ? `
      <div class="jw-search">
        <label class="searchbox jw-box">
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7.5"/><path d="m20.5 20.5-4.2-4.2"/></svg>
          <span class="sr">Gdzie obejrzeć</span>
          <input id="jwQ" type="search" placeholder="Gdzie obejrzeć? Wpisz tytuł" value="${esc(jwQ)}" autocomplete="off" enterkeyhint="search" aria-autocomplete="list" aria-controls="jwSugg">
          <button id="jwClear" class="qclear" type="button" aria-label="Wyczyść" ${jwQ ? "" : "hidden"}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
        </label>
        <ul id="jwSugg" class="jw-sugg" hidden role="listbox"></ul>
        <p id="jwStatus" class="jw-status" hidden></p>
      </div>` : "";
    const keepJwFocus = kind === "streaming" && document.activeElement && document.activeElement.id === "jwQ";
    const caret = keepJwFocus ? document.activeElement.selectionStart : null;
    view().innerHTML = `
      <div class="vhead"><div><h2>${icon(meta.icon, "sic")}${esc(meta.title)}</h2><p>${esc(meta.lead)}</p>${srcNote}<p class="vcount">${kind === "streaming" && jwQ.trim() ? "" : esc(sub)}</p></div></div>
      ${jwBox}
      <div class="tab-filters">${chips}</div>
      ${noticeHTML()}
      <div id="jwOut" class="jw-out" hidden></div>
      <div id="jwNews">${kind === "streaming" ? "<h3 class=\"dayh\">Nowości w serwisach</h3>" : ""}
      <div class="vlist">${g.html || empty}</div>
      ${more}
      </div>
      ${footerHTML()}`;
    if (kind === "streaming") {
      const inp = $("#jwQ");
      if (inp && keepJwFocus) { inp.focus(); if (caret != null) try { inp.setSelectionRange(caret, caret); } catch (e) { /* */ } }
      if (jwQ.trim()) ensureJwIndex();
      else paintJwStatus();
    }
  }

  function renderHome() {
    const c = ctx();
    const parts = [noticeHTML()];
    const shownIds = {};
    let any = false;
    for (const sec of SECTIONS) {
      if (sec.home === false) continue;
      const items = sectionItems(sec, c, false);
      if (!items.length) continue;
      any = true;
      const avoid = sec.avoidPrev ? new Set(shownIds[sec.avoidPrev] || []) : null;
      let pool = items;
      if (sec.id === "weekend" && c.we[0] === c.t) { const later = items.filter((it) => it.date > c.t); if (later.length >= 4) pool = later; }
      const pick = preview(pool, sec.n || 6, sec.mix, avoid);
      shownIds[sec.id] = pick.map((it) => it.id);
      const sub = sec.national ? "premiery w całej Polsce" : (sec.sub || "");
      const head = `<div class="sechead"><div><h2>${icon(sec.icon, "sic")}${esc(sec.title)}</h2>${sub ? `<p class="ssub">${esc(sub)}</p>` : ""}</div><a href="#lista/${sec.id}" class="seeall">Zobacz wszystkie <b>${items.length}</b></a></div>`;
      const body = (sec.layout || "row") === "list"
        ? `<div class="vlist">${pick.map((it) => cardList(it, c)).join("")}</div>`
        : `<div class="hrow">${pick.map((it) => cardTile(it, c)).join("")}<a class="tmore" href="#lista/${sec.id}">${icon("chev")}<span>Zobacz wszystkie<br><b>${items.length}</b></span></a></div>`;
      parts.push(`<section class="sec" data-sec="${sec.id}">${head}${body}</section>`);
    }
    if (!any) {
      parts.push(isLoading() ? `<div class="sechead"><h2>Wczytuję wydarzenia…</h2></div><div class="vlist">${skeleton(4)}</div>`
        : `<div class="empty">${icon("search")}<p>Brak wydarzeń dla tego miasta i filtrów.</p><button class="btn2" data-clear="all" type="button">Wyczyść filtry</button></div>`);
    } else {
      const total = sectionItems(SEC.wszystkie, c, false).length;
      parts.push(`<a class="allbtn" href="#lista/wszystkie">Wszystkie wydarzenia ${esc(cityLoc(effCity()))} <b>${total.toLocaleString("pl-PL")}</b> ${icon("chev")}</a>`);
    }
    parts.push(footerHTML());
    view().innerHTML = parts.join("");
  }

  function renderListView(secId) {
    const sec = SEC[secId] || SEC.wszystkie;
    const c = ctx();
    const items = sectionItems(sec, c, true);
    const key = "lista/" + sec.id;
    const shown = listShown[key] || PAGE;
    const g = groupedList(items, c, shown);
    view().innerHTML = `
      <div class="vhead"><button class="iconbtn" type="button" data-back aria-label="Wstecz">${icon("back")}</button>
        <div><h2>${esc(sec.title)}</h2><p>${isLoading() && !items.length ? "Wczytuję…" : esc(nEv(items.length))} · ${esc(sec.national ? "cała Polska" : cityName(effCity()))}</p></div></div>
      ${noticeHTML()}
      <div class="vlist">${g.html || (isLoading() ? skeleton(4) : `<div class="empty">${icon("search")}<p>Nic tu nie ma dla wybranych filtrów.</p></div>`)}</div>
      ${g.cards < items.length ? `<button class="morebtn" type="button" data-more="${key}">Pokaż więcej (${items.length - g.cards})</button>` : ""}
      ${footerHTML()}`;
  }

  function renderSearch() {
    const c = ctx();
    if (!q) {
      const tiles = SECTIONS.filter((s) => s.id !== "dzis" && s.id !== "weekend").map((s) => {
        const n = sectionItems(s, c, false).length;
        return n ? `<a class="stile" href="#lista/${s.id}"><span class="cbadge big">${icon(s.icon)}</span><b>${esc(s.short || s.title)}</b><small>${n.toLocaleString("pl-PL")}</small></a>` : "";
      }).join("");
      const catTiles = [
        ["#gry", "gamepad", "Premiery gier", all.filter((it) => it.cat === "gry").length],
        ["#kino", "clapper", "Premiery kinowe", all.filter((it) => it.cat === "film" && it.channel !== "vod").length],
        ["#streaming", "play", "Nowości w streamingu", all.filter((it) => it.cat === "streaming").length],
      ].map(([href, icn, title, n]) => `<a class="stile" href="${href}"><span class="cbadge big">${icon(icn)}</span><b>${esc(title)}</b><small>${n.toLocaleString("pl-PL")}</small></a>`).join("");
      view().innerHTML = `<div class="vhead"><div><h2>Szukaj</h2><p>Wpisz tytuł, artystę, miejsce lub dzielnicę ${esc(cityLoc(effCity()))}. Szukamy też w premierach gier, kinie i streamingu.</p></div></div>
        <h3 class="dayh">Premiery i streaming</h3><div class="stiles">${catTiles}</div>
        <h3 class="dayh">W mieście</h3><div class="stiles">${tiles || skeleton(2)}</div>${footerHTML()}`;
      return;
    }
    const words = norm(q).split(" ");
    const items = sortItems(all.filter((it) => inScope(it, { national: true }) && passGlobal(it, true) && upcoming(it, c) && words.every((w) => it.search.includes(w))), null, c);
    const key = "szukaj";
    const g = groupedList(items, c, listShown[key] || PAGE);
    view().innerHTML = `<div class="vhead"><div><h2>Wyniki dla „${esc(q)}”</h2><p>${esc(nEv(items.length))} · ${esc(cityName(effCity()))}</p></div></div>
      <div class="vlist">${g.html || `<div class="empty">${icon("search")}<p>Nic nie znaleziono. Spróbuj innego słowa${effCity() !== ALL ? " albo wybierz „Cała Polska”" : ""}.</p></div>`}</div>
      ${g.cards < items.length ? `<button class="morebtn" type="button" data-more="${key}">Pokaż więcej (${items.length - g.cards})</button>` : ""}
      ${footerHTML()}`;
  }

  function renderFavs() {
    const c = ctx();
    const list = Object.values(favs).map((s) => byId.get(s.id) || s).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    const up = list.filter((it) => (it.last || it.end || it.date) >= c.t);
    const past = list.filter((it) => (it.last || it.end || it.date) < c.t);
    const card = (it) => cardList(Object.assign({ tags: [], seed: hash(it.id), free: null, kids: null }, it), c);
    view().innerHTML = `<div class="vhead"><div><h2>Ulubione</h2><p>${esc(nEv(list.length))} zapisanych na tym urządzeniu</p></div></div>
      ${list.length ? "" : `<div class="empty">${icon("heart")}<p>Dotknij serduszka przy wydarzeniu, żeby je tu zapisać.</p><a class="btn2" href="#start">Przeglądaj wydarzenia</a></div>`}
      ${up.length ? `<div class="vlist">${up.map(card).join("")}</div>` : ""}
      ${past.length ? `<div class="sechead"><h2>Minione</h2><button class="linkbtn" type="button" data-clearpast>Usuń minione</button></div><div class="vlist past">${past.map(card).join("")}</div>` : ""}
      ${footerHTML()}`;
  }

  let deferredInstall = null;
  function sourcesListHTML() {
    return `<ul class="srclist">${SOURCES.map((s) => {
      const st = store[s.id] || {};
      const n = st.items ? st.items.length : null;
      const status = { load: "wczytuję…", ok: "aktualne", cache: "z pamięci (offline)", err: "błąd pobierania" }[st.status] || "";
      const m = String(st.updated || "").match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
      const upd = m ? ` · dane z ${parseISO(m[1]).getDate()}.${m[1].slice(5, 7)}, ${m[2]}` : "";
      return `<li><label><input type="checkbox" data-src="${s.id}" ${enabled.includes(s.id) ? "checked" : ""}>
        <span class="dot ${st.status || ""}"></span>
        <span class="srcn"><b>${esc(s.label)}</b>${n != null ? ` <em>${n.toLocaleString("pl-PL")}</em>` : ""}<small>${esc(s.hint)} · ${esc(status)}${esc(upd)}</small></span></label></li>`;
    }).join("")}</ul>`;
  }
  function renderSettings() {
    view().innerHTML = `<div class="vhead"><div><h2>Źródła i ustawienia</h2><p>${esc(nEv(all.length))} w bazach${dupCount ? ` · pominięto ${dupCount} powtórzeń` : ""}</p></div></div>
      ${noticeHTML()}
      <div class="panel"><div class="prow"><span class="tile">${icon("pin")}</span><div><b>Miasto</b><small>${esc(cityName(effCity()))}</small></div><a class="btn2 sm" href="#miasto">Zmień</a></div></div>
      <div class="panel"><div class="phead"><b>Źródła danych</b><span><button class="linkbtn" type="button" data-srcall="1">Wszystkie</button><button class="linkbtn" type="button" data-srcall="0">Żadne</button></span></div>${sourcesListHTML()}</div>
      <div class="panel">
        <button class="arow" type="button" data-refresh><span class="tile">${icon("refresh")}</span><span>Odśwież dane</span>${icon("chev")}</button>
        ${isStandalone() ? "" : `<button class="arow" type="button" data-install><span class="tile">${icon("download")}</span><span>Zainstaluj aplikację</span>${icon("chev")}</button>`}
      </div>
      <div class="panel about"><b>O aplikacji</b><p>„Czas na zabawę” łączy bazy WolandIT: wydarzenia Warszawy i Wrocławia, koncerty, teatry, wystawy w muzeach i galeriach, repertuar kin oraz osobne zakładki z premierami gier, premierami kinowymi i nowościami w streamingu, a także spotkania KMF Sagitta. Dane odświeżają się automatycznie w repozytoriach na GitHubie.</p></div>
      ${footerHTML()}`;
  }

  function renderCityPicker() {
    const c = ctx();
    const counts = {};
    for (const it of all) if (it.city && upcoming(it, c)) counts[it.city] = (counts[it.city] || 0) + 1;
    const tile = (x) => `<button type="button" class="ctile${effCity() === x.id && city ? " on" : ""}" data-city="${esc(x.id)}"><b>${esc(x.id === ALL ? "Cała Polska" : x.id)}</b><small>${counts[x.id] ? nEv(counts[x.id]) : (isLoading() ? "…" : (x.hint || ""))}${x.hint && counts[x.id] ? ` · ${x.hint}` : ""}</small></button>`;
    view().innerHTML = `<div class="picker">
      <span class="appic big">${icon("calendar")}</span>
      <h1>Gdzie szukasz rozrywki?</h1>
      <p>Wybierz miasto – zapamiętam je. Zmienisz je w każdej chwili, dotykając nagłówka.</p>
      <div class="ctiles">${CITY_LIST.map(tile).join("")}</div>
      <button type="button" class="ctile wide${city === ALL ? " on" : ""}" data-city="${ALL}"><b>Cała Polska</b><small>wszystkie miasta naraz${all.length ? ` · ${nEv(all.filter((it) => upcoming(it, c)).length)}` : ""}</small></button>
      ${footerHTML()}</div>`;
  }

  /* ---------- szczegóły ---------- */
  const TICKET_RE = /kupbilecik|ebilet|biletyna|bilety\.|systembiletowy|ticket|bilety\.helios|multikino\.pl\/(kup|rezerw)|going\.|eventim|biletomat/i;
  function detailHTML(it) {
    const c = ctx();
    const u = cui(it.cat);
    const src = SRC[it.src] || {};
    const d0 = it.date && validDate(it.date) ? it.date : c.t;
    let dateMain, dateSub;
    if (it.approx) { dateMain = it.label || ""; dateSub = "Data premiery przybliżona"; }
    else if (it.end) {
      dateMain = it.permanent ? "Wystawa stała" : (it.date <= c.t ? `Do ${fmtFull(it.end, true)}` : `${fmtFull(it.date)} – ${fmtFull(it.end, true)}`);
      dateSub = it.permanent ? "Bez daty zakończenia" : (it.date <= c.t ? (it.end === c.t ? "Dziś ostatni dzień" : "Trwa teraz") : `Od ${DAYS[parseISO(it.date).getDay()]}`);
    } else {
      dateMain = fmtFull(d0, true);
      const wd = DAYS[parseISO(d0).getDay()];
      const tt = timesText(it);
      dateSub = `${wd.charAt(0).toUpperCase() + wd.slice(1)}${d0 === c.t ? " (dziś)" : d0 === c.tomorrow ? " (jutro)" : ""}${tt ? ` • ${tt}` : ""}`;
    }
    const rows = [];
    rows.push(`<div class="drow"><span class="tile">${icon("calendar")}</span><div><b>${esc(dateMain)}</b><small>${esc(dateSub)}</small></div></div>`);
    const placeMain = it.cat === "gry" ? "Platformy" : (it.cat === "streaming" ? "Gdzie obejrzeć" : (it.district ? `Dzielnica ${it.district}` : (it.venue || "")));
    const cityTxt = it.locality && it.locality !== it.city && !String(it.city).startsWith(it.locality) ? `${it.locality}, ${it.city}` : it.city;
    const placeSub = it.cat === "gry" ? it.venue : it.cat === "streaming" ? (it.offers || []).map((o) => o.name).join(" · ") : [it.district && it.venue !== placeMain ? it.venue : "", it.address, it.address && norm(it.address).includes(norm(it.locality || it.city)) ? "" : cityTxt].filter(Boolean).join(" · ");
    if (placeMain) rows.push(`<div class="drow"><span class="tile">${icon(it.cat === "gry" ? "gamepad" : (it.cat === "streaming" ? "play" : "pin"))}</span><div><b>${esc(placeMain)}</b>${placeSub ? `<small>${esc(placeSub)}</small>` : ""}</div></div>`);
    let desc = it.desc ? esc(it.desc) : "";
    if (it.extra && it.extra.length) desc += (desc ? "<br>" : "") + it.extra.map(([k, v]) => `${esc(k)}: ${v}`).join("<br>");
    if (!desc) desc = it.cat === "gry" ? `Premiera gry${it.tags[0] ? ` (${esc(it.tags[0])})` : ""}. Szczegóły, zwiastuny i ceny znajdziesz w źródle.` :
      it.cat === "streaming" ? "Oferty w polskich serwisach (abonament, wypożyczenie, zakup albo za darmo) wczytują się poniżej." :
      `Pełny opis, ceny i godziny otwarcia znajdziesz na stronie organizatora${it.origin ? ` (źródło: ${esc(it.origin)})` : ""}.`;
    rows.push(`<div class="drow"><span class="tile">${icon("text")}</span><div><b>Opis wydarzenia</b><p>${desc}</p></div></div>`);
    let times = "";
    if (it.times && it.times.length) {
      times = `<div class="dtimes"><b>Seanse – dotknij godziny, aby kupić bilet</b><div>${it.times.map((t) => t.url
        ? `<a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.time)}<small>${esc((t.version || "").split(",")[0])}</small></a>`
        : `<span>${esc(t.time)}</span>`).join("")}</div></div>`;
    }
    const mapQ = [it.venue, it.address, it.locality || it.city].filter(Boolean).join(", ");
    const showMap = it.city && it.venue && !NO_DAY.includes(it.cat);
    const ticket = it.url && TICKET_RE.test(it.url);
    const goUrl = it.cat === "streaming" && it.jwId ? `${PAGES}gdzie-obejrzec/#t/${encodeURIComponent(it.jwId)}` : (it.cat === "film" ? `${PAGES}gdzie-obejrzec/` : "");
    let cta;
    if (it.times && it.times.length > 1) cta = `<a class="cta" href="${esc(it.url)}" target="_blank" rel="noopener">${icon("ticket")}Repertuar i bilety</a>`;
    else if (it.url && it.cat !== "streaming") cta = `<a class="cta" href="${esc(it.url)}" target="_blank" rel="noopener">${icon(ticket ? "ticket" : "ext")}${ticket ? "Kup bilet" : "Przejdź do źródła"}</a>`;
    else cta = "";
    if (goUrl && it.cat === "film") cta += `<a class="cta ghost" href="${esc(goUrl)}" target="_blank" rel="noopener">${icon("play")}Gdzie obejrzeć online</a>`;
    const jwBox = it.jwId ? `<div id="jwOffersBox" class="jw-box"></div>` : "";
    const chips = [`<span class="dchip" style="background:${u.tint};color:${u.ink}">${icon(u.icon)}${esc((CATS[it.cat] || CATS.inne).name)}</span>`];
    if (it.free === true) chips.push(`<span class="dchip tg-green">${icon("gift")}Darmowe</span>`);
    if (it.kids === true) chips.push(`<span class="dchip tg-yellow">${icon("smile")}Dla dzieci</span>`);
    (it.tags || []).forEach((t) => chips.push(`<span class="dchip tg-blue">${esc(t)}</span>`));
    return `<div class="hero" style="--cat:${u.ink}">${thumbHTML(it, "hero")}<div class="shade"></div>
        <div class="htop"><button class="rbtn" type="button" data-back aria-label="Wstecz">${icon("back")}</button>
          <span><button class="rbtn" type="button" data-share="${esc(it.id)}" aria-label="Udostępnij">${icon("share")}</button>${favBtn(it, "rbtn")}</span></div>
        <div class="htext"><span class="hcat">${icon(u.icon)}${esc(u.short)}</span><h1 id="dTitle">${esc(it.title)}</h1><p>${esc(whenText(it, c))}</p></div>
      </div>
      <div class="dbody">
        ${rows.join("")}
        ${times}
        <div class="dacts">
          <button class="arow" type="button" data-ics="${esc(it.id)}"><span class="tile">${icon("calplus")}</span><span>Dodaj do kalendarza</span>${icon("chev")}</button>
          <button class="arow" type="button" data-share="${esc(it.id)}"><span class="tile">${icon("share")}</span><span>Udostępnij</span>${icon("chev")}</button>
          ${showMap ? `<a class="arow" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQ)}" target="_blank" rel="noopener"><span class="tile">${icon("map")}</span><span>Pokaż na mapie</span>${icon("chev")}</a>` : ""}
        </div>
        ${jwBox}
        ${cta}
        <h3 class="dsub">Kategoria</h3><div class="dchips">${chips.join("")}</div>
        <p class="dsrc">${icon("info")}<span>Źródło: ${esc(it.origin || "")}${src.site ? ` · baza <a href="${esc(src.site)}" target="_blank" rel="noopener">${esc(src.label)}</a>` : ""}</span></p>
      </div>`;
  }
  function renderDetail(id) {
    const el = $("#detail");
    const it = getItem(id);
    if (it) {
      el.innerHTML = detailHTML(it);
      if (it.jwId) enrichJwDetail(el, it);
    } else if (isLoading()) el.innerHTML = `<div class="dmiss"><button class="iconbtn" type="button" data-back>${icon("back")}</button><p>Wczytuję wydarzenie…</p></div>`;
    else el.innerHTML = `<div class="dmiss"><button class="iconbtn" type="button" data-back>${icon("back")}</button><h2>Nie znaleziono wydarzenia</h2><p>Mogło się już odbyć albo zniknąć z bazy.</p><a class="btn2" href="#start">Przejdź do strony głównej</a></div>`;
    el.dataset.id = id;
  }

  /* ---------- kalendarz i udostępnianie ---------- */
  function icsFor(it) {
    const e = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
    const c = ctx();
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    let start, end, summary = it.title;
    if (!it.approx && !it.end && it.time) {
      const [h, m] = it.time.split(":").map(Number);
      const s = parseISO(it.date); s.setHours(h, m);
      const f = new Date(s.getTime() + 2 * 3600000);
      const fmt = (d) => `${iso(d).replace(/-/g, "")}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
      start = `DTSTART:${fmt(s)}`; end = `DTEND:${fmt(f)}`;
    } else {
      const day = it.end ? (it.date < c.t ? c.t : it.date) : it.date;
      start = `DTSTART;VALUE=DATE:${day.replace(/-/g, "")}`; end = `DTEND;VALUE=DATE:${addDays(day, 1).replace(/-/g, "")}`;
      if (it.end && !it.permanent) summary += ` (trwa do ${fmtFull(it.end)})`;
    }
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//WolandIT//Czas na zabawe//PL", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
      `UID:${it.id}@czas-na-zabawe`, `DTSTAMP:${stamp}`, start, end, `SUMMARY:${e(summary)}`,
      `LOCATION:${e([it.venue, it.address, it.locality || it.city].filter(Boolean).join(", "))}`,
      `DESCRIPTION:${e([it.url, it.origin ? "Źródło: " + it.origin : "", "Czas na zabawę – " + location.href.split("#")[0]].filter(Boolean).join("\n"))}`,
      it.url ? `URL:${it.url}` : "", "END:VEVENT", "END:VCALENDAR"].filter(Boolean);
    const fold = (l) => { const out = []; while (l.length > 73) { out.push(l.slice(0, 73)); l = " " + l.slice(73); } out.push(l); return out.join("\r\n"); };
    return lines.map(fold).join("\r\n") + "\r\n";
  }
  function downloadIcs(it) {
    const blob = new Blob([icsFor(it)], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (norm(it.title).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "wydarzenie") + ".ics";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Pobrano plik do kalendarza (.ics)");
  }
  async function shareIt(it) {
    const base = location.href.split("#")[0];
    const url = it ? `${base}${it.jwId ? "#t/" + it.jwId : "#e/" + it.id}` : base;
    const title = it ? it.title : "Czas na zabawę";
    const text = it ? `${it.title} – ${whenText(it)}${placeText(it) ? ", " + placeText(it) : ""}` : "Koncerty, teatr, wystawy i kino w jednym miejscu";
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); toast("Skopiowano link do schowka"); }
    catch (e) { window.prompt("Skopiuj link:", url); }
  }
  let toastT;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600);
  }

  /* ---------- ulubione ---------- */
  function toggleFav(id) {
    const it = getItem(id);
    if (!it) return;
    if (favs[id]) delete favs[id];
    else favs[id] = { id, title: it.title, date: it.date, end: it.end, last: it.last, time: it.time, venue: it.venue, address: it.address, city: it.city, locality: it.locality, district: it.district, cat: it.cat, url: it.url, src: it.src, origin: it.origin, approx: it.approx, label: it.label, permanent: it.permanent, tags: it.tags, free: it.free, kids: it.kids, jwId: it.jwId, poster: it.poster, kind: it.kind, offers: it.offers };
    lsSet("favs", favs);
    const on = !!favs[id];
    document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach((b) => { b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", on ? "Usuń z ulubionych" : "Dodaj do ulubionych"); });
    updateNav();
    toast(on ? "Dodano do ulubionych" : "Usunięto z ulubionych");
  }

  /* =====================================================================
     PASEK SZUKANIA, ARKUSZ FILTRÓW, NAWIGACJA
     ===================================================================== */
  const DATE_CHIPS = [["", "Wszystko"], ["dzis", "Dziś"], ["weekend", "Weekend"]];
  const CAT_CHIPS = [["koncerty", "Koncerty"], ["teatr", "Teatr"], ["wystawy", "Wystawy"], ["kino", "Kino"],
    ["dzieci", "Dla dzieci"], ["darmowe", "Za darmo"]];
  function activeSection() { return route.base === "lista" ? route.arg : (route.base === "start" ? "" : null); }
  function revealChip(el) {
    if (!el) return;
    const box = el.closest(".chips");
    if (box) box.scrollLeft = Math.max(0, el.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2);
  }
  function renderActiveBar() {
    const bar = $("#activeBar");
    if (!bar) return;
    const html = activeFiltersHTML(true);
    bar.innerHTML = html;
    bar.hidden = !html;
  }
  function renderChips() {
    const c = ctx();
    const loaded = !isLoading();
    const active = activeSection();
    const dateEl = $("#dateChips"), catEl = $("#catChips");
    if (dateEl) {
      dateEl.innerHTML = DATE_CHIPS.map(([id, label]) => {
        const on = (id === "" && active === "" && filt.range === "all") || (id && active === id);
        const href = id ? `#lista/${id}` : "#start";
        return `<a class="chip${on ? " on" : ""}" href="${href}">${esc(label)}</a>`;
      }).join("");
      revealChip(dateEl.querySelector(".chip.on"));
    }
    if (catEl) {
      catEl.innerHTML = CAT_CHIPS.map(([id, label]) => {
        if (loaded && SEC[id] && !sectionItems(SEC[id], c, false).length) return "";
        return `<a class="chip${active === id ? " on" : ""}" href="#lista/${id}">${esc(label)}</a>`;
      }).join("");
      revealChip(catEl.querySelector(".chip.on"));
    }
    renderActiveBar();
    renderSidebar();
    syncChrome();
  }
  function renderSidebar() {
    const el = $("#sidebar");
    if (!el) return;
    const show = ["start", "lista", "szukaj"].includes(route.base);
    document.body.classList.toggle("hasside", show);
    if (!show) { el.innerHTML = ""; return; }
    const c = ctx();
    const active = activeSection();
    const dates = [
      ["#start", "Wszystko", active === "" && filt.range === "all"],
      ["#lista/dzis", "Dziś", active === "dzis"],
      ["#lista/weekend", "Weekend", active === "weekend"],
      ["#lista/wszystkie", "7 dni", active === "wszystkie" && filt.range === "week", "week"],
    ];
    const catCount = {};
    for (const it of all) if (inScope(it) && upcoming(it, c) && passGlobal(it, false)) catCount[it.cat] = (catCount[it.cat] || 0) + 1;
    const areas = {};
    for (const it of all) if (inScope(it) && upcoming(it, c) && it.area && it.city === effCity()) areas[it.area] = (areas[it.area] || 0) + 1;
    const areaList = Object.keys(areas).sort((a, b) => a.localeCompare(b, "pl"));
    const sup = scopeSupport();
    const cats = [
      ["", "Wszystkie", "sparkle", Object.values(catCount).reduce((a, b) => a + b, 0), "#start"],
      ...SECTIONS.filter((s) => s.id !== "dzis" && s.id !== "weekend" && s.id !== "wszystkie").map((s) => {
        const n = sectionItems(s, c, false).length;
        return [s.id, s.short || s.title, s.icon, n, `#lista/${s.id}`];
      }).filter((x) => x[3] > 0 || active === x[0]),
    ];
    el.innerHTML = `<div class="sidecard">
      <h3>Kiedy</h3>
      <div class="side-dates">${dates.map(([href, label, on, range]) =>
        `<a href="${href}" class="${on ? "on" : ""}"${range ? ` data-siderange="${range}"` : (href === "#start" ? ' data-siderange="all"' : "")}>${esc(label)}</a>`).join("")}</div>
      <h3>Tylko</h3>
      <label class="sw${sup.free ? "" : " off"}"><span>${icon("gift")}Za darmo</span><input type="checkbox" id="sideFree" ${filt.free ? "checked" : ""} ${sup.free ? "" : "disabled"}><i></i></label>
      <label class="sw${sup.kids ? "" : " off"}"><span>${icon("smile")}Dla dzieci</span><input type="checkbox" id="sideKids" ${filt.kids ? "checked" : ""} ${sup.kids ? "" : "disabled"}><i></i></label>
      ${areaList.length ? `<h3>Dzielnica</h3><select id="sideArea"><option value="">Wszystkie dzielnice</option>${areaList.map((a) => `<option ${filt.district === a ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>` : ""}
      <h3>Kategoria</h3>
      <ul class="side-cat">${cats.map(([id, name, icn, n, href]) => {
        const catId = (SEC[id] && SEC[id].cats && SEC[id].cats[0]) || (id === "filmy" || id === "vod" ? "film" : id === "gry" ? "gry" : id === "trwa" || id === "wystawy" ? "wystawa" : id === "dzieci" || id === "spotkania" ? "spotkania" : id === "darmowe" ? "inne" : id);
        const u = cui(catId);
        return `<li><a href="${href}" class="${active === id ? "on" : ""}"><span class="cbadge" style="--cat:${u.ink};background:${u.ink}">${icon(icn)}</span><b>${esc(name)}</b><em>${n.toLocaleString("pl-PL")}</em></a></li>`;
      }).join("")}</ul>
    </div>`;
  }

  function scopeSupport() {
    const sc = all.filter(inScope);
    return { free: sc.some((it) => it.free !== null), kids: sc.some((it) => it.kids !== null) };
  }
  function sheetCount() {
    const c = ctx();
    if (route.base === "lista") return sectionItems(SEC[route.arg] || SEC.wszystkie, c, true).length;
    return sectionItems(SEC.wszystkie, c, true).length;
  }
  function renderSheet() {
    const c = ctx();
    const sup = scopeSupport();
    const catCount = {}, areas = {};
    for (const it of all) {
      if (!inScope(it) || !upcoming(it, c)) continue;
      catCount[it.cat] = (catCount[it.cat] || 0) + 1;
      if (it.area && it.city === effCity()) areas[it.area] = (areas[it.area] || 0) + 1;
    }
    const areaList = Object.keys(areas).sort((a, b) => a.localeCompare(b, "pl"));
    $("#sheetBody").innerHTML = `
      <div class="shead"><h2>Filtry</h2><button class="iconbtn" type="button" data-closesheet aria-label="Zamknij">${icon("x")}</button></div>
      <h3>Kiedy</h3><div class="seg">${RANGES.map(([k, l]) => `<button type="button" class="${filt.range === k ? "on" : ""}" data-range="${k}">${l}</button>`).join("")}</div>
      <h3>Kategoria</h3><select id="fCat"><option value="">Wszystkie kategorie</option>${Object.keys(CATS).filter((k) => catCount[k] || filt.cat === k).map((k) => `<option value="${k}" ${filt.cat === k ? "selected" : ""}>${esc(CATS[k].name)} (${catCount[k] || 0})</option>`).join("")}</select>
      ${areaList.length ? `<h3>Dzielnica</h3><select id="fArea"><option value="">Wszystkie dzielnice</option>${areaList.map((a) => `<option ${filt.district === a ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>` : ""}
      <h3>Tylko</h3>
      <label class="sw${sup.free ? "" : " off"}"><span>${icon("gift")}Za darmo</span><input type="checkbox" id="fFree" ${filt.free ? "checked" : ""} ${sup.free ? "" : "disabled"}><i></i></label>
      <label class="sw${sup.kids ? "" : " off"}"><span>${icon("smile")}Dla dzieci</span><input type="checkbox" id="fKids" ${filt.kids ? "checked" : ""} ${sup.kids ? "" : "disabled"}><i></i></label>
      <p class="shint">„Za darmo” i „Dla dzieci” działają dla baz, które mają tę informację (Warszawa, Wrocław; „za darmo” także część wystaw).${sup.free || sup.kids ? "" : " W tym mieście takich danych brak."}</p>
      <details class="ssrc"><summary>Źródła danych (${enabled.length} z ${SOURCES.length})</summary>${sourcesListHTML()}</details>
      <div class="sfoot"><button type="button" class="btn2" data-clear="all">Wyczyść</button><button type="button" class="cta small" data-closesheet="apply">Pokaż ${esc(nEv(sheetCount()))}</button></div>`;
  }
  function openSheet() { renderSheet(); const d = $("#sheet"); if (!d.open) d.showModal(); }
  function closeSheet(apply) {
    const d = $("#sheet"); if (d.open) d.close();
    if (apply && (filt.range !== "all" || filt.cat) && !["lista", "szukaj"].includes(route.base)) location.hash = "#lista/wszystkie";
  }
  function filtersChanged() {
    lsSet("filt", filt);
    Object.keys(listShown).forEach((k) => delete listShown[k]);
    const y = window.scrollY;
    renderBase();
    window.scrollTo(0, y);
    if ($("#sheet").open) renderSheet();
  }

  function openMenu() {
    const m = $("#moreMenu"), b = $("#moreBtn");
    if (!m) return;
    m.hidden = false;
    if (b) b.setAttribute("aria-expanded", "true");
  }
  function closeMenu() {
    const m = $("#moreMenu"), b = $("#moreBtn");
    if (!m || m.hidden) return;
    m.hidden = true;
    if (b) b.setAttribute("aria-expanded", "false");
  }

  function updateNav() {
    const b = route.detail ? (route.prevBase || "start") : route.base;
    const key = b === "lista" || b === "miasto" || b === "szukaj" ? "start" : b;
    document.querySelectorAll(".bnav a, .tnav a").forEach((a) => a.classList.toggle("on", a.dataset.nav === key));
    const n = Object.keys(favs).length;
    document.querySelectorAll(".fav-badge").forEach((badge) => { badge.textContent = n; badge.hidden = !n; });
  }

  /* =====================================================================
     ROUTER
     ===================================================================== */
  const BASES = ["start", "miasto", "szukaj", "ulubione", "ustawienia", "lista", "gry", "kino", "streaming"];
  const LIST_REDIRECT = { gry: "#gry", filmy: "#kino", vod: "#streaming" };
  let route = { base: "start", arg: "" };
  let baseKey = "";
  let histIdx = 0;
  let replacing = false;
  function replaceHash(h) { replacing = true; location.replace(h); }
  const scrollPos = {};
  function parseHash() {
    const h = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (h.startsWith("e/")) return { detail: h.slice(2) };
    if (h.startsWith("t/")) return { title: h.slice(2) };
    const [b, arg] = h.split("/");
    if (b === "lista" && LIST_REDIRECT[arg]) return { redirect: LIST_REDIRECT[arg] };
    return { base: BASES.includes(b) ? b : "start", arg: arg || "" };
  }
  function renderBase() {
    const b = route.base;
    document.body.dataset.view = b;
    const hero = $("#pageHero");
    if (hero) hero.innerHTML = b === "start" ? heroHTML() : "";
    if (b === "start") renderHome();
    else if (b === "lista") renderListView(route.arg);
    else if (b === "szukaj") renderSearch();
    else if (b === "ulubione") renderFavs();
    else if (b === "ustawienia") renderSettings();
    else if (b === "miasto") renderCityPicker();
    else if (b === "gry" || b === "kino" || b === "streaming") renderCatalog(b);
    renderChips();
    updateNav();
    syncChrome();
  }
  function onRoute() {
    if (!history.state || history.state.cnz == null) history.replaceState({ cnz: replacing ? histIdx : histIdx + 1 }, "");
    replacing = false;
    histIdx = history.state.cnz;
    const r = parseHash();
    if (r.redirect) { replaceHash(r.redirect); return; }
    const det = $("#detail");
    if (r.detail || r.title) {
      route.detail = r.detail || r.title;
      route.title = r.title || null;
      route.prevBase = route.base || (r.title ? "streaming" : "start");
      if (r.title) renderJwDetail(r.title);
      else renderDetail(r.detail);
      det.hidden = false; det.scrollTop = 0;
      document.body.classList.add("noscroll");
      if (!baseKey) { baseKey = r.title ? "streaming/" : "start/"; if (r.title) route.base = "streaming"; renderBase(); }
      updateNav();
      return;
    }
    route.detail = null;
    route.title = null;
    if (!det.hidden) { det.hidden = true; det.innerHTML = ""; document.body.classList.remove("noscroll"); }
    if (!city && !["miasto", "gry", "kino", "streaming"].includes(r.base)) { replaceHash("#miasto"); return; }
    const key = `${r.base}/${r.arg}`;
    if (key !== baseKey) {
      if (baseKey) scrollPos[baseKey] = window.scrollY;
      route = { base: r.base, arg: r.arg };
      baseKey = key;
      if (r.base !== "szukaj") { q = ""; $("#q").value = ""; syncClear(); }
      renderBase();
      window.scrollTo(0, scrollPos[key] || 0);
    } else updateNav();
    if (r.base === "szukaj" && !q) setTimeout(() => $("#q").focus(), 50);
  }
  function goBack() {
    if (histIdx > 0) history.back();
    else replaceHash("#start");
  }

  let renderPending = false;
  function scheduleRender() {
    if (renderPending) return;
    renderPending = true;
    requestAnimationFrame(() => {
      renderPending = false;
      const y = window.scrollY;
      if (baseKey) renderBase();
      window.scrollTo(0, y);
      if (route.detail) { const det = $("#detail"); const st = det.scrollTop; if (route.title) renderJwDetail(route.title); else renderDetail(route.detail); det.scrollTop = st; }
      if ($("#sheet").open) renderSheet();
    });
  }

  /* =====================================================================
     ZDARZENIA
     ===================================================================== */
  function syncClear() { $("#qClear").hidden = !$("#q").value; }
  function bind() {
    let qt;
    $("#q").addEventListener("input", (e) => {
      syncClear();
      clearTimeout(qt);
      qt = setTimeout(() => {
        q = e.target.value.trim();
        delete listShown.szukaj;
        syncJwHint();
        const local = ["gry", "kino"].includes(route.base);
        if (local) renderBase();
        else if (route.base === "streaming") { /* osobne pole #jwQ */ }
        else if (route.base !== "szukaj" || route.detail) location.hash = "#szukaj";
        else renderBase();
      }, 220);
    });
    $("#q").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });
    $("#qClear").addEventListener("click", () => { $("#q").value = ""; q = ""; syncClear(); syncJwHint(); if (["szukaj", "gry", "kino"].includes(route.base)) renderBase(); $("#q").focus(); });
    let jwQt = 0;
    document.addEventListener("focusin", (e) => { if (e.target && e.target.id === "jwQ") ensureJwIndex(); });
    document.addEventListener("input", (e) => {
      if (!e.target || e.target.id !== "jwQ") return;
      const clr = $("#jwClear");
      if (clr) clr.hidden = !e.target.value;
      clearTimeout(jwQt);
      jwQt = setTimeout(() => { jwQ = e.target.value.trim(); jwLimit = 50; if (JW.status === "idle" || JW.status === "err") ensureJwIndex(); else renderJwResults(); }, 180);
    });
    document.addEventListener("keydown", (e) => {
      if (!e.target || e.target.id !== "jwQ") return;
      if (e.key === "Enter") { e.preventDefault(); const first = $("#jwSugg [data-jwsugg]"); if (first) location.hash = "#t/" + first.getAttribute("data-jwsugg"); e.target.blur(); const s = $("#jwSugg"); if (s) s.hidden = true; }
      if (e.key === "Escape") { const s = $("#jwSugg"); if (s) s.hidden = true; }
    });
    document.addEventListener("click", (e) => {
      if (e.target && e.target.closest && e.target.closest("#jwClear")) {
        e.preventDefault(); jwQ = ""; jwLimit = 50; const inp = $("#jwQ"); if (inp) inp.value = ""; const clr = $("#jwClear"); if (clr) clr.hidden = true; renderJwResults(); return;
      }
      if (!e.target.closest || !e.target.closest(".jw-search")) { const s = $("#jwSugg"); if (s) s.hidden = true; }
    });
    $("#filterBtn").addEventListener("click", openSheet);
    const moreBtn = $("#moreBtn"), moreMenu = $("#moreMenu");
    if (moreBtn && moreMenu) {
      moreBtn.addEventListener("click", (e) => { e.stopPropagation(); moreMenu.hidden ? openMenu() : closeMenu(); });
    }
    document.addEventListener("pointerdown", (e) => {
      if (!moreMenu || moreMenu.hidden) return;
      if (moreMenu.contains(e.target) || moreBtn.contains(e.target)) return;
      closeMenu();
    });
    const about = $("#aboutDlg");
    if (about) about.addEventListener("click", (e) => { if (e.target.id === "aboutDlg") about.close(); });
    $("#sidebar").addEventListener("change", (e) => {
      const t = e.target;
      if (t.id === "sideArea") filt.district = t.value;
      else if (t.id === "sideFree") filt.free = t.checked;
      else if (t.id === "sideKids") filt.kids = t.checked;
      else return;
      filtersChanged();
    });
    $("#dateChips").addEventListener("click", (e) => {
      const a = e.target.closest("a");
      if (!a) return;
      if (a.getAttribute("href") === "#start" && filt.range !== "all") { filt.range = "all"; lsSet("filt", filt); }
    });
    window.addEventListener("resize", () => syncChrome());
    $("#sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") closeSheet(false); });
    $("#sheet").addEventListener("change", (e) => {
      const t = e.target;
      if (t.id === "fCat") filt.cat = t.value;
      else if (t.id === "fArea") filt.district = t.value;
      else if (t.id === "fFree") filt.free = t.checked;
      else if (t.id === "fKids") filt.kids = t.checked;
      else if (t.dataset.src) { toggleSource(t.dataset.src, t.checked); return; }
      filtersChanged();
    });
    document.addEventListener("change", (e) => {
      const t = e.target;
      if (t.dataset && t.dataset.src && !t.closest("#sheet")) toggleSource(t.dataset.src, t.checked);
    });
    document.addEventListener("click", (e) => {
      const t = e.target.closest("[data-fav],[data-back],[data-share],[data-ics],[data-more],[data-city],[data-clear],[data-range],[data-closesheet],[data-refresh],[data-install],[data-srcall],[data-clearpast],[data-go],[data-openfilters],[data-about],[data-closeabout],[data-closeinstall],[data-siderange],[data-tabf],[data-jwsearch],[data-jwretry],[data-jwmore],[data-jwsugg]");
      if (!t) return;
      const d = t.dataset;
      if (d.go) { closeMenu(); if (d.go === "miasto" || d.go === "ustawienia" || d.go === "start") { location.hash = "#" + d.go; } return; }
      if ("openfilters" in d) { closeMenu(); openSheet(); return; }
      if ("about" in d) { closeMenu(); const a = $("#aboutDlg"); if (a && !a.open) a.showModal(); return; }
      if ("closeabout" in d) { const a = $("#aboutDlg"); if (a && a.open) a.close(); return; }
      if ("closeinstall" in d) { closeInstallHelp(); return; }
      if ("tabf" in d) {
        const key = d.tabf, val = t.getAttribute("data-v") || "";
        if (key && key in tabFilt) {
          tabFilt[key] = val;
          saveTabFilt();
          delete listShown[route.base];
          renderBase();
        }
        return;
      }
      if ("jwsearch" in d) { e.preventDefault(); goJwSearch(($("#q") && $("#q").value) || q); return; }
      if ("jwretry" in d) { e.preventDefault(); JW.promise = null; JW.status = "idle"; ensureJwIndex(); return; }
      if ("jwmore" in d) { e.preventDefault(); jwLimit += 50; renderJwResults(); return; }
      if ("jwsugg" in d) { e.preventDefault(); location.hash = "#t/" + d.jwsugg; return; }
      if (d.siderange) {
        filt.range = d.siderange;
        lsSet("filt", filt);
        /* hash change will re-render; if staying on same hash, refresh */
        setTimeout(() => { if (location.hash === (t.getAttribute("href") || "").replace(/^[^#]*/, "") || (d.siderange === "all" && (location.hash === "" || location.hash === "#start"))) { const y = window.scrollY; renderBase(); window.scrollTo(0, y); } }, 0);
      }
      if (d.fav) { e.preventDefault(); e.stopPropagation(); toggleFav(d.fav); if (route.base === "ulubione" && !route.detail) renderBase(); return; }
      if ("back" in d) { e.preventDefault(); goBack(); return; }
      if (d.share) { shareIt(d.share === "app" ? null : getItem(d.share)); return; }
      if (d.ics) { const it = getItem(d.ics); if (it) downloadIcs(it); return; }
      if (d.more) { listShown[d.more] = (listShown[d.more] || PAGE) + PAGE; const y = window.scrollY; renderBase(); window.scrollTo(0, y); return; }
      if (d.city) {
        const first = !city;
        city = d.city; lsSet("city", city);
        filt.district = ""; lsSet("filt", filt);
        Object.keys(listShown).forEach((k) => delete listShown[k]);
        Object.keys(scrollPos).forEach((k) => delete scrollPos[k]);
        if (first || histIdx === 0) replaceHash("#start"); else history.back();
        return;
      }
      if (d.clear) {
        if (d.clear === "all") { Object.assign(filt, F_DEF); if (enabled.length !== SOURCES.length && t.closest("#sheet")) { enabled = SOURCES.map((s) => s.id); lsSet("sources", enabled); rebuild(); } }
        else filt[d.clear] = F_DEF[d.clear];
        filtersChanged(); return;
      }
      if (d.range) { filt.range = d.range; filtersChanged(); return; }
      if ("closesheet" in d) { closeSheet(d.closesheet === "apply"); return; }
      if ("refresh" in d) { closeMenu(); loadAll(); toast("Odświeżam dane…"); return; }
      if ("install" in d) { requestInstall(); return; }
      if (d.srcall) { enabled = d.srcall === "1" ? SOURCES.map((s) => s.id) : []; lsSet("sources", enabled); rebuild(); scheduleRender(); return; }
      if ("clearpast" in d) { const t0 = todayISO(); for (const [id, s] of Object.entries(favs)) if ((s.last || s.end || s.date) < t0) delete favs[id]; lsSet("favs", favs); renderBase(); }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (moreMenu && !moreMenu.hidden) { closeMenu(); e.preventDefault(); return; }
        const a = $("#aboutDlg"); if (a && a.open) { a.close(); e.preventDefault(); return; }
        const inst = $("#installDlg"); if (inst && inst.open) { inst.close(); e.preventDefault(); return; }
        if (route.detail) goBack();
      }
    });
    window.addEventListener("hashchange", onRoute);
    const installDlg = $("#installDlg");
    if (installDlg) installDlg.addEventListener("click", (e) => { if (e.target.id === "installDlg") closeInstallHelp(); });
    window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstall = e; syncInstallUI(); if (route.base === "ustawienia") renderBase(); });
    window.addEventListener("appinstalled", () => { deferredInstall = null; syncInstallUI(); toast("Aplikacja jest na ekranie głównym."); });
    if (window.matchMedia) {
      ["standalone", "fullscreen", "minimal-ui"].forEach((m) => {
        try { window.matchMedia(`(display-mode: ${m})`).addEventListener("change", syncInstallUI); } catch (err) { /* starsze przeglądarki */ }
      });
    }
  }
  function toggleSource(id, on) {
    enabled = on ? uniq([...enabled, id]) : enabled.filter((x) => x !== id);
    lsSet("sources", enabled);
    rebuild(); scheduleRender();
  }

  let loadingAll = false;
  async function loadAll() {
    if (loadingAll) return;
    loadingAll = true;
    document.body.classList.add("loading");
    await Promise.all(SOURCES.map((s) => loadSource(s).then(() => { rebuild(); scheduleRender(); })));
    document.body.classList.remove("loading");
    loadingAll = false;
    scheduleRender();
    window.__CNZ_READY = true;
  }

  // do testów
  window.__CNZ = { store, SOURCES, filt, tabFilt, JW, get all() { return all; }, get city() { return city; }, byId: (id) => byId.get(id), icsFor, installKind, installHelp, isStandalone, openInstallHelp, catalogPool, passCatalog, loadJwIndex, searchJw, get timings() { return JW.timings; } };

  document.body.insertAdjacentHTML("afterbegin", svgDefs());
  history.replaceState({ cnz: 0 }, "");
  bind();
  onRoute();
  loadAll();

  if ("serviceWorker" in navigator) {
    // Przeładuj raz, gdy nowy SW przejmie stronę (nie przy pierwszej instalacji).
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (window.__CNZ_RELOADING) return;
        window.__CNZ_RELOADING = true;
        location.reload();
      });
    }
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").then((reg) => {
        window.__CNZ_SW = reg;
        const poke = () => { if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" }); };
        poke();
        reg.addEventListener("updatefound", () => {
          const w = reg.installing;
          if (!w) return;
          w.addEventListener("statechange", () => { if (w.state === "installed") poke(); });
        });
      }).catch((e) => console.warn("SW", e));
    });
  }
})();
