/* Czas na zabawę – agregator baz wydarzeń WolandIT. Czysty JS, bez frameworków. */
(() => {
  "use strict";

  const RAW = "https://raw.githubusercontent.com/Woland-IT/";
  const PAGES = "https://woland-it.github.io/";
  const PAGE_SIZE = 60;
  const LS = "czn.v1.";

  const CITY = { warszawa: "Warszawa", krakow: "Kraków", wroclaw: "Wrocław", lodz: "Łódź", poznan: "Poznań",
    trojmiasto: "Trójmiasto", katowice: "Katowice i okolice", szczecin: "Szczecin" };

  const CATS = {
    koncert: { name: "Muzyka i koncerty", color: "#7c3aed" },
    teatr: { name: "Teatr, opera, taniec", color: "#db2777" },
    wystawa: { name: "Wystawy", color: "#0891b2" },
    kino: { name: "Kino – seanse", color: "#ea580c" },
    film: { name: "Premiery filmów i seriali", color: "#dc2626" },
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
          venue: e.venue, address: e.address, city: "Warszawa", district: dist[e.district] || "",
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
          venue: e.venue, address: e.address, city: "Wrocław",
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
            city: "", cat: "film", tags: [e.channel === "vod" ? "streaming" : "w kinach", e.type === "serial" ? "serial" : "", ...(e.genres || []).slice(0, 3)],
            url: e.url, origin: "Filmweb", extra,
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
            title: e.title, ...p, time: "", venue: (e.platforms || []).join(", ") || "Gra", city: "", cat: "gry",
            tags: [e.genre, e.early_access ? "wczesny dostęp" : "", e.estimated ? "data szacunkowa" : ""],
            url: e.url, origin: e.source === "gry-online" ? "GRYOnline.pl" : (e.source === "wikipedia" ? "Wikipedia" : e.source),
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

  /* ---------- stan ---------- */
  const store = {}; // id -> {status, items, updated, error}
  const defaults = { range: "week", cat: "", city: "", free: false, kids: false, q: "" };
  const state = Object.assign({}, defaults, lsGet("filters", {}));
  state.q = "";
  let enabled = lsGet("sources", null);
  if (!Array.isArray(enabled)) enabled = SOURCES.map((s) => s.id);
  enabled = enabled.filter((id) => SRC[id]);
  let combined = [];     // po deduplikacji z włączonych źródeł
  let filtered = [];     // po filtrach (płaska lista z nagłówkami)
  let shown = 0;
  let dupCount = 0;
  let byId = new Map();

  /* ---------- pobieranie danych ---------- */
  function fetchWithTimeout(url, ms) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    return fetch(url, { signal: ctl.signal, cache: "no-cache" }).finally(() => clearTimeout(t));
  }

  async function loadSource(src, force) {
    store[src.id] = Object.assign(store[src.id] || {}, { status: "load" });
    renderSources();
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
    if (!data && "caches" in window) { // ostatnia deska ratunku: pamięć podręczna przeglądarki
      try {
        const r = (await caches.match(src.raw)) || (await caches.match(src.pages));
        if (r) { data = await r.json(); fromCache = true; }
      } catch (e) { /* brak cache */ }
    }
    if (!data) { store[src.id] = { status: "err", items: store[src.id].items || [], error: err }; return; }
    try {
      const items = normalize(src, src.adapt(data));
      store[src.id] = { status: fromCache ? "cache" : "ok", items, updated: data.updated_at || data.generated || "", raw: Array.isArray(data) ? data.length : null };
    } catch (e) {
      console.error(src.id, e);
      store[src.id] = { status: "err", items: [], error: "niezrozumiały format danych" };
    }
  }

  function normalize(src, list) {
    const out = [];
    let i = 0;
    for (const it of list) {
      i++;
      if (!it || !it.title || !validDate(it.date)) continue;
      const o = it;
      o.src = src.id;
      o.id = `${src.id}-${i}`;
      o.title = String(o.title).trim();
      o.time = cleanTime(o.time);
      o.end = validDate(o.end) && o.end > o.date ? o.end : "";
      o.approx = !!o.approx;
      o.tags = uniq((o.tags || []).map((t) => String(t || "").trim())).filter((t) => t.length <= 40);
      if (o.free === undefined) o.free = null;
      if (o.kids === undefined) o.kids = null;
      o.last = o.end || o.date;
      o.cityKey = o.city || "";
      o.search = norm([o.title, o.venue, o.address, o.locality, o.city, o.district].join(" "));
      const t = norm(o.title).replace(/[^a-z0-9]/g, "");
      // wydarzenia wielodniowe (wystawy) porównujemy po dacie końca – bazy różnie podają początek
      o.dedup = o.end ? `${t}|~${o.end}|${norm(o.city)}` : `${t}|${o.date}|${o.time}|${norm(o.city)}`;
      out.push(o);
    }
    return out;
  }

  function rebuild() {
    // Priorytet: kolejność SOURCES (bogatsze dane – np. Warszawa z dzielnicą – wygrywają z duplikatami z baz ogólnopolskich).
    // Duplikaty usuwamy tylko MIĘDZY bazami (w jednej bazie dwa kina mogą grać ten sam film o tej samej godzinie).
    const seen = new Map();
    combined = [];
    dupCount = 0;
    for (const s of SOURCES) {
      if (!enabled.includes(s.id) || !store[s.id] || !store[s.id].items) continue;
      for (const it of store[s.id].items) {
        const prev = seen.get(it.dedup);
        if (prev && prev !== s.id) { dupCount++; continue; }
        if (!prev) seen.set(it.dedup, s.id);
        combined.push(it);
      }
    }
    byId = new Map(combined.map((it) => [it.id, it]));
    buildSelects();
    apply();
  }

  /* ---------- filtry ---------- */
  function rangeFor(key) {
    const today = iso(new Date());
    if (key === "today") return [today, today];
    if (key === "week") return [today, addDays(today, 6)];
    if (key === "weekend") {
      const dow = new Date().getDay();
      if (dow === 0) return [today, today];
      const sat = addDays(today, 6 - dow);
      return [dow === 6 ? today : sat, addDays(sat, 1)];
    }
    return [today, "9999-12-31"];
  }

  function activeFlags() {
    const on = SOURCES.filter((s) => enabled.includes(s.id));
    return {
      free: on.filter((s) => s.flags && s.flags.free).map((s) => s.label),
      kids: on.filter((s) => s.flags && s.flags.kids).map((s) => s.label),
    };
  }

  function matchesBase(it, from, to, opts) {
    if (it.last < from || it.date > to) return false;
    if (it.approx && state.range !== "all") return false;
    if (opts.cat !== false && state.cat && it.cat !== state.cat) return false;
    if (opts.city !== false && state.city) {
      if (state.city === "__none" ? it.cityKey !== "" : it.cityKey !== state.city) return false;
    }
    if (state.free && it.free !== true) return false;
    if (state.kids && it.kids !== true) return false;
    return true;
  }

  function apply(keepShown) {
    const [from, to] = rangeFor(state.range);
    const q = norm(state.q);
    const words = q ? q.split(" ") : [];
    const dated = [], ongoing = [], approx = [];
    for (const it of combined) {
      if (!matchesBase(it, from, to, {})) continue;
      if (words.length && !words.every((w) => it.search.includes(w))) continue;
      if (it.approx) approx.push(it);
      else if (it.date < from) ongoing.push(it);
      else dated.push(it);
    }
    const byStart = (a, b) => (a.date + (a.time || "99:99")).localeCompare(b.date + (b.time || "99:99")) || a.title.localeCompare(b.title, "pl");
    dated.sort(byStart);
    ongoing.sort((a, b) => a.last.localeCompare(b.last) || a.title.localeCompare(b.title, "pl"));
    approx.sort((a, b) => a.end.localeCompare(b.end) || a.title.localeCompare(b.title, "pl"));
    filtered = [];
    let lastHead = "";
    for (const it of dated) {
      if (it.date !== lastHead) { lastHead = it.date; filtered.push({ head: dayHeading(it.date) }); }
      filtered.push(it);
    }
    if (ongoing.length) { filtered.push({ head: "Trwa teraz – wystawy i wydarzenia wielodniowe" }); filtered.push(...ongoing); }
    if (approx.length) { filtered.push({ head: "Premiery bez dokładnej daty" }); filtered.push(...approx); }
    const total = dated.length + ongoing.length + approx.length;
    shown = keepShown ? Math.max(shown, PAGE_SIZE) : PAGE_SIZE;
    renderList(total);
    lsSet("filters", { range: state.range, cat: state.cat, city: state.city, free: state.free, kids: state.kids });
  }

  function dayHeading(s) {
    const today = iso(new Date());
    const d = parseISO(s);
    const pre = s === today ? "Dziś, " : (s === addDays(today, 1) ? "Jutro, " : "");
    return `${pre}${DAYS[d.getDay()]}, ${fmtDay(s)}`;
  }

  /* ---------- render ---------- */
  function whenLabel(it, long) {
    if (it.approx) return `premiera: ${it.label}`;
    const today = iso(new Date());
    if (it.end) {
      if (it.permanent) return it.date <= today ? "wystawa stała – trwa" : `od ${fmtDay(it.date)} (bezterminowo)`;
      if (it.date <= today) return it.end === today ? "trwa – dziś ostatni dzień" : `trwa do ${fmtDay(it.end)}`;
      return `${fmtDay(it.date)} – ${fmtDay(it.end)}`;
    }
    const base = long ? `${DAYS[parseISO(it.date).getDay()]}, ${fmtDay(it.date, true)}` : fmtShort(it.date);
    if (it.times && it.times.length > 1) return base;
    return it.time ? `${base} · ${it.time}` : base;
  }

  function whereLabel(it) {
    const place = [it.venue];
    const loc = it.locality && it.locality !== it.city && !String(it.city).startsWith(it.locality) ? it.locality : "";
    const cityPart = [loc || "", it.city].filter(Boolean);
    if (it.district) cityPart.push(it.district);
    return [place.filter(Boolean).join(""), uniq(cityPart).join(", ")].filter(Boolean).join(" · ");
  }

  function cardHTML(it) {
    const c = CATS[it.cat] || CATS.inne;
    const tags = [`<span class="tag cat">${esc(c.name)}</span>`];
    if (it.free === true) tags.push('<span class="tag free">za darmo</span>');
    if (it.kids === true) tags.push('<span class="tag kids">dla dzieci</span>');
    it.tags.slice(0, 3).forEach((t) => tags.push(`<span class="tag">${esc(t)}</span>`));
    let times = "";
    if (it.times && it.times.length > 1) {
      times = `<div class="times">${it.times.slice(0, 8).map((t) => `<span>${esc(t.time)}</span>`).join("")}${it.times.length > 8 ? `<span>+${it.times.length - 8}</span>` : ""}</div>`;
    }
    return `<button class="card" type="button" data-id="${esc(it.id)}" style="--c:${c.color}">
      <div class="when">${esc(whenLabel(it))}</div>
      <div class="title">${esc(it.title)}</div>
      <div class="where">${esc(whereLabel(it))}</div>${times}
      <div class="tags">${tags.join("")}</div>
    </button>`;
  }

  function renderList(total) {
    const list = $("#list");
    const parts = [];
    let cards = 0, i = 0;
    for (; i < filtered.length; i++) {
      const it = filtered[i];
      if (it.head) {
        // nagłówek tylko gdy za nim jest jeszcze karta w tej porcji
        if (cards >= shown) break;
        parts.push(`<h3 class="day">${esc(it.head)}</h3>`);
        continue;
      }
      if (cards >= shown) break;
      parts.push(cardHTML(it));
      cards++;
    }
    const loading = SOURCES.some((s) => enabled.includes(s.id) && store[s.id] && store[s.id].status === "load");
    if (!total) {
      parts.push(`<div class="empty">${loading ? "Ładuję dane…" : (enabled.length ? "Brak wydarzeń dla wybranych filtrów. Spróbuj szerszego zakresu dat lub wyczyść filtry." : "Włącz przynajmniej jedno źródło danych w sekcji „Źródła danych”.")}</div>`);
    }
    list.innerHTML = parts.join("");
    const more = $("#moreBtn");
    more.hidden = cards >= total;
    more.textContent = `Pokaż więcej (${total - cards})`;
    const word = plural(total, "wydarzenie", "wydarzenia", "wydarzeń");
    $("#count").textContent = loading && !total ? "Ładuję dane…" : `${total.toLocaleString("pl-PL")} ${word}${dupCount ? ` · pominięto ${dupCount} duplikatów między bazami` : ""}${loading ? " · wczytuję kolejne źródła…" : ""}`;
  }

  function plural(n, one, few, many) {
    if (n === 1) return one;
    const d = n % 10, dd = n % 100;
    return d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many;
  }

  function buildSelects() {
    const [from, to] = rangeFor(state.range);
    const catCount = {}, cityCount = {};
    for (const it of combined) {
      if (matchesBase(it, from, to, { cat: false })) catCount[it.cat] = (catCount[it.cat] || 0) + 1;
      if (matchesBase(it, from, to, { city: false })) { const k = it.cityKey || "__none"; cityCount[k] = (cityCount[k] || 0) + 1; }
    }
    const catSel = $("#cat");
    const catOpts = Object.keys(CATS).filter((k) => catCount[k] || state.cat === k);
    catSel.innerHTML = `<option value="">Wszystkie kategorie</option>` + catOpts.map((k) => `<option value="${k}">${esc(CATS[k].name)} (${catCount[k] || 0})</option>`).join("");
    catSel.value = state.cat;
    const citySel = $("#city");
    const cities = Object.keys(cityCount).filter((k) => k !== "__none").sort((a, b) => cityCount[b] - cityCount[a] || a.localeCompare(b, "pl"));
    if (state.city && state.city !== "__none" && !cities.includes(state.city)) cities.push(state.city);
    citySel.innerHTML = `<option value="">Wszystkie miasta</option>` + cities.map((k) => `<option value="${esc(k)}">${esc(k)} (${cityCount[k] || 0})</option>`).join("") +
      (cityCount.__none || state.city === "__none" ? `<option value="__none">Bez miasta – premiery, online (${cityCount.__none || 0})</option>` : "");
    citySel.value = state.city;
    // flagi darmowe / dzieci – tylko gdy włączone źródło ma takie pole
    const f = activeFlags();
    setFlag("free", f.free);
    setFlag("kids", f.kids);
    const hints = [];
    if (state.free || state.kids) {
      const names = uniq([...(state.free ? f.free : []), ...(state.kids ? f.kids : [])]);
      hints.push(`Filtr „${[state.free ? "za darmo" : "", state.kids ? "dla dzieci" : ""].filter(Boolean).join("” i „")}” działa tylko dla baz, które mają tę informację: ${names.join(", ")}.`);
    }
    $("#flagHint").textContent = hints.join(" ");
  }

  function setFlag(name, supporters) {
    const box = $("#" + name), wrap = $("#" + name + "Wrap");
    const ok = supporters.length > 0;
    box.disabled = !ok;
    if (!ok && state[name]) state[name] = false;
    box.checked = !!state[name];
    wrap.classList.toggle("disabled", !ok);
    wrap.title = ok ? `Dostępne dla: ${supporters.join(", ")}` : "Żadne z włączonych źródeł nie ma tej informacji";
  }

  function renderSources() {
    const ul = $("#srcList");
    ul.innerHTML = SOURCES.map((s) => {
      const st = store[s.id] || {};
      const n = st.items ? st.items.length : null;
      const status = { load: "wczytuję…", ok: "aktualne", cache: "z pamięci (offline)", err: "błąd pobierania" }[st.status] || "";
      const upd = st.updated ? ` · dane z ${fmtUpdated(st.updated)}` : "";
      return `<li><label>
        <input type="checkbox" value="${s.id}" ${enabled.includes(s.id) ? "checked" : ""}>
        <span class="dot ${st.status || ""}" title="${esc(status)}"></span>
        <span class="src-name">${esc(s.label)}${n != null ? ` <b>(${n.toLocaleString("pl-PL")})</b>` : ""}<small>${esc(s.hint)} · ${esc(status)}${esc(upd)}</small></span>
      </label></li>`;
    }).join("");
    const on = enabled.length;
    $("#srcSummary").textContent = `(${on} z ${SOURCES.length} włączonych)`;
    const bad = SOURCES.filter((s) => enabled.includes(s.id) && store[s.id] && store[s.id].status === "err").map((s) => s.label);
    const cached = SOURCES.filter((s) => enabled.includes(s.id) && store[s.id] && store[s.id].status === "cache").map((s) => s.label);
    const msgs = [];
    if (bad.length) msgs.push(`Nie udało się pobrać: ${bad.join(", ")}. Pozostałe bazy działają normalnie.`);
    if (cached.length) msgs.push(`Brak połączenia – ${cached.join(", ")} pokazuję z zapisanej kopii.`);
    const n = $("#notice");
    n.hidden = !msgs.length;
    n.textContent = msgs.join(" ");
  }

  function fmtUpdated(s) {
    const m = String(s).match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
    if (!m) return s;
    return `${parseISO(m[1]).getDate()}.${m[1].slice(5, 7)}, ${m[2]}`;
  }

  /* ---------- szczegóły ---------- */
  function openDetail(id) {
    const it = byId.get(id);
    if (!it) return;
    const c = CATS[it.cat] || CATS.inne;
    const src = SRC[it.src];
    const rows = [];
    rows.push(["Kiedy", esc(whenLabel(it, true))]);
    if (it.end && !it.permanent && it.date <= iso(new Date())) rows.push(["Od", esc(fmtDay(it.date, true))]);
    if (it.venue) rows.push([it.cat === "gry" ? "Platformy" : (it.cat === "film" ? "Gdzie" : "Miejsce"), esc(it.venue)]);
    if (it.address) rows.push(["Adres", esc(it.address)]);
    const city = [it.locality && it.locality !== it.city ? it.locality : "", it.city].filter(Boolean);
    if (city.length) rows.push(["Miasto", esc(uniq(city).join(" – "))]);
    if (it.district) rows.push(["Dzielnica", esc(it.district)]);
    rows.push(["Kategoria", esc(c.name)]);
    if (it.free !== null) rows.push(["Wstęp", it.free ? "za darmo" : "płatny / sprawdź u organizatora"]);
    if (it.kids === true) rows.push(["Dla dzieci", "tak"]);
    (it.extra || []).forEach((r) => rows.push(r));
    if (it.tags.length) rows.push(["Tagi", it.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join(" ")]);
    rows.push(["Źródło", `${esc(it.origin || "")}${it.origin ? " · " : ""}baza <a href="${esc(src.site)}" target="_blank" rel="noopener">${esc(src.label)}</a>`]);
    let times = "";
    if (it.times && it.times.length) {
      times = `<p class="desc">Seanse (kliknij godzinę, aby kupić bilet):</p><div class="times">${it.times.map((t) => t.url
        ? `<a href="${esc(t.url)}" target="_blank" rel="noopener" title="${esc(t.version || "")}">${esc(t.time)}${t.version ? ` · ${esc(t.version.split(",")[0])}` : ""}</a>`
        : `<span>${esc(t.time)}</span>`).join("")}</div>`;
    }
    const mapQ = [it.venue, it.address, it.locality || it.city].filter(Boolean).join(", ");
    const showMap = it.city && it.venue && !["film", "gry"].includes(it.cat);
    $("#dBody").innerHTML = `
      <div class="when" style="color:${c.color};font-weight:700;font-size:.85rem">${esc(c.name)}</div>
      <h2 id="dTitle">${esc(it.title)}</h2>
      ${it.desc ? `<p class="desc">${esc(it.desc)}</p>` : ""}
      ${times}
      <dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>
      <div class="actions">
        ${it.url ? `<a class="btn" href="${esc(it.url)}" target="_blank" rel="noopener">Przejdź do źródła ↗</a>` : ""}
        ${showMap ? `<a class="btn ghost" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQ)}" target="_blank" rel="noopener">Mapa</a>` : ""}
      </div>`;
    const dlg = $("#detail");
    if (!dlg.open) {
      dlg.showModal();
      history.pushState({ detail: id }, "", "#szczegoly");
    }
  }
  function closeDetail(fromPop) {
    const dlg = $("#detail");
    if (!dlg.open) return;
    dlg.close();
    if (!fromPop && location.hash === "#szczegoly") history.back();
  }

  /* ---------- zdarzenia UI ---------- */
  function bind() {
    document.querySelectorAll("#dateChips button").forEach((b) => b.addEventListener("click", () => {
      state.range = b.dataset.range; syncChips(); buildSelects(); apply();
    }));
    let qTimer;
    $("#q").addEventListener("input", (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value; apply(); }, 180); });
    $("#cat").addEventListener("change", (e) => { state.cat = e.target.value; buildSelects(); apply(); });
    $("#city").addEventListener("change", (e) => { state.city = e.target.value; buildSelects(); apply(); });
    $("#free").addEventListener("change", (e) => { state.free = e.target.checked; buildSelects(); apply(); });
    $("#kids").addEventListener("change", (e) => { state.kids = e.target.checked; buildSelects(); apply(); });
    $("#resetBtn").addEventListener("click", () => {
      Object.assign(state, defaults); $("#q").value = ""; syncChips(); buildSelects(); apply();
    });
    $("#srcList").addEventListener("change", (e) => {
      if (e.target.type !== "checkbox") return;
      const id = e.target.value;
      enabled = e.target.checked ? uniq([...enabled, id]) : enabled.filter((x) => x !== id);
      lsSet("sources", enabled);
      renderSources(); rebuild();
    });
    $("#srcAll").addEventListener("click", () => { enabled = SOURCES.map((s) => s.id); lsSet("sources", enabled); renderSources(); rebuild(); });
    $("#srcNone").addEventListener("click", () => { enabled = []; lsSet("sources", enabled); renderSources(); rebuild(); });
    $("#moreBtn").addEventListener("click", () => {
      shown += PAGE_SIZE;
      const total = filtered.filter((x) => !x.head).length;
      renderList(total);
    });
    $("#list").addEventListener("click", (e) => {
      const card = e.target.closest(".card");
      if (card) openDetail(card.dataset.id);
    });
    $("#dClose").addEventListener("click", () => closeDetail());
    $("#detail").addEventListener("click", (e) => { if (e.target.id === "detail") closeDetail(); });
    $("#detail").addEventListener("cancel", (e) => { e.preventDefault(); closeDetail(); });
    window.addEventListener("popstate", () => closeDetail(true));
    $("#refreshBtn").addEventListener("click", () => loadAll(true));
    // instalacja PWA
    let deferred = null;
    window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; $("#installBtn").hidden = false; });
    $("#installBtn").addEventListener("click", async () => {
      if (!deferred) return;
      deferred.prompt();
      await deferred.userChoice.catch(() => null);
      deferred = null; $("#installBtn").hidden = true;
    });
    window.addEventListener("appinstalled", () => { $("#installBtn").hidden = true; });
  }

  function syncChips() {
    document.querySelectorAll("#dateChips button").forEach((b) => b.classList.toggle("on", b.dataset.range === state.range));
  }

  let loadingAll = false;
  async function loadAll(force) {
    if (loadingAll) return;
    loadingAll = true;
    $("#refreshBtn").classList.add("spin");
    // wszystkie źródła równolegle; każde po wczytaniu od razu odświeża listę
    await Promise.all(SOURCES.map((s) => loadSource(s, force).then(() => { renderSources(); rebuild(); })));
    $("#refreshBtn").classList.remove("spin");
    loadingAll = false;
    window.__CNZ_READY = true;
  }

  // eksport do testów / debugowania
  window.__CNZ = { store, SOURCES, state, get combined() { return combined; }, get filtered() { return filtered; } };

  if (location.hash === "#szczegoly") history.replaceState(null, "", location.pathname + location.search);
  syncChips();
  bind();
  renderSources();
  buildSelects();
  loadAll(false);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").then((reg) => { window.__CNZ_SW = reg; }).catch((e) => console.warn("SW", e));
    });
  }
})();
