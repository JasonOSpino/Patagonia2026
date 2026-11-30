"use strict";
// Patagonia 2026 itinerary. All trip data arrives encrypted (data.json); nothing personal lives in this file.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const LS_PERSON = "trip.person", LS_SEEN_OV = "trip.seenOverview2";
  const CHILE_OFF = -3 * 3600e3; // Santiago and Magallanes are both UTC-3 in Dec 2026
  const SECTIONS = [
    { key: "santiago", n: 1, name: "Santiago" },
    { key: "puerto-natales", n: 2, name: "Puerto Natales" },
    { key: "w-trek", n: 3, name: "W Trek" },
  ];
  const DAYC = { 1: "var(--d1)", 2: "var(--d2)", 3: "var(--d3)" };
  const BIG = { base: 1, frances: 2, britanico: 3 }; // the numbered stops on the route
  let D = null, person = null, timer = null, lastRoute = null;

  // ---------- time (from the ISO strings' explicit offsets; phone timezone is ignored) ----------
  const params = new URLSearchParams(location.search);
  const debugNow = (() => {
    const v = params.get("now");
    if (!v) return null;
    const ms = Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(v) ? v : v + (v.length <= 10 ? "T12:00" : "") + "-03:00");
    return isNaN(ms) ? null : { base: ms, start: Date.now() };
  })();
  const now = () => (debugNow ? debugNow.base + (Date.now() - debugNow.start) : Date.now());
  const chileDate = (ms) => new Date(ms + CHILE_OFF).toISOString().slice(0, 10);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function wall(iso) {
    const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(iso);
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return { y: +m[1], mo: +m[2], d: +m[3], h: m[4] ? +m[4] : null, mi: m[5] ? +m[5] : null, dow: d.getUTCDay() };
  }
  const clock = (h, mi) => `${h % 12 || 12}:${String(mi).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  const fmtTime = (iso) => { const w = wall(iso); return clock(w.h, w.mi); };
  const fmtMD = (iso) => { const w = wall(iso); return `${MON[w.mo - 1]} ${w.d}`; };
  const dowOf = (iso) => DOW[wall(iso).dow];
  function dur(ms) {
    const m = Math.max(0, Math.round(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    return d ? `${d}d ${h}h` : h ? `${h}h ${mm}m` : `${mm}m`;
  }

  // ---------- text ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inline = (s) => esc(s)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, t, u) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/\bTBD\b/g, '<span class="tbd">TBD</span>');
  const isCode = (v) => /^(?:[A-Z]{2,5}\d{5,}|\d{8,})$/.test(v);
  const copyBtn = (v) => `<button class="cp" data-copy="${esc(v)}" aria-label="Copy ${esc(v)}">${esc(v)}</button>`;
  const isTime = (s) => /^~?\d{1,2}:\d\d\s?[AP]M$/i.test(s);
  const isPhone = (v) => /^(?:\+[\d ]{8,}|13\d)$/.test(v);
  function value(v) {
    const [main, sub] = v.split(" // ");
    const m = main.trim();
    const body = isCode(m) ? copyBtn(m) : isPhone(m) ? `<a class="tel" href="tel:${m.replace(/ /g, "")}">${esc(m)}</a>` : inline(m);
    return body + (sub ? `<small>${inline(sub)}</small>` : "");
  }
  // '> ' quote · '!> ' critical quote · 'Label :: value' · '!Label :: value' · 'a // b' · '- ' bullet · '[ ] ' checkbox
  function render(text, tabKey) {
    let out = "", mode = null, kvTimes = true, buf = [], ci = 0;
    const flush = () => {
      if (mode === "kv") out += `<dl class="kv${kvTimes ? " tl" : ""}">${buf.join("")}</dl>`;
      if (mode === "ul") out += `<ul class="b">${buf.join("")}</ul>`;
      if (mode === "chk") out += `<div class="chk">${buf.join("")}</div>`;
      mode = null; buf = []; kvTimes = true;
    };
    const open = (m) => { if (mode !== m) { flush(); mode = m; } };
    for (const raw of String(text || "").split("\n")) {
      const line = raw.trim();
      if (!line) { flush(); continue; }
      let m;
      if ((m = /^(!?)>\s?(.*)$/.exec(line))) {
        flush();
        out += m[1] ? `<p class="pull">\u201C${inline(m[2])}\u201D</p>` : `<p class="q">\u201C${inline(m[2])}\u201D</p>`;
      } else if ((m = /^(!?)(.+?)\s::\s(.*)$/.exec(line))) {
        open("kv");
        if (!isTime(m[2])) kvTimes = false;
        const c = m[1] ? ' class="crit"' : "";
        buf.push(`<dt${c}>${esc(m[2])}</dt><dd${c}>${value(m[3])}</dd>`);
      } else if ((m = /^- (.*)$/.exec(line))) {
        open("ul"); buf.push(`<li>${inline(m[1])}</li>`);
      } else if ((m = /^\[ \] (.*)$/.exec(line))) {
        open("chk");
        const k = `trip.chk.${person}.${tabKey}.${ci++}`;
        buf.push(`<label><input type="checkbox" data-chk="${esc(k)}"${localStorage.getItem(k) ? " checked" : ""}><span>${inline(m[1])}</span></label>`);
      } else { flush(); out += `<p class="lead">${inline(line)}</p>`; }
    }
    flush();
    return out;
  }

  // ---------- data helpers ----------
  const forMe = (people) => !people || people === "All" || String(people).split(",").map((s) => s.trim()).includes(person);
  const meta = (k) => (D.Meta.find((r) => r.key === k) || {}).value;
  const me = () => D.People.find((p) => p.short === person);
  const sectionOf = (date) => (D.Days.find((d) => d.date === date) || {}).section;
  const daysOf = (key) => D.Days.filter((d) => d.section === key).map((d) => d.date).sort();
  const secByKey = (k) => SECTIONS.find((s) => s.key === k);
  function datesLabel(key) { // e.g. "Dec 11–12 · Dec 18–19"
    const ds = daysOf(key).map((d) => wall(d).d), runs = [];
    for (const d of ds) { const r = runs[runs.length - 1]; if (r && d === r[1] + 1) r[1] = d; else runs.push([d, d]); }
    return runs.map(([a, b]) => (a === b ? `Dec ${a}` : `Dec ${a}\u2013${b}`)).join(" \u00b7 ");
  }
  const code = (s) => (/\(([A-Z]{3})\)/.exec(s || "") || [])[1] || s;

  // ---------- crypto ----------
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function deriveKey(pw, bundle) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: b64(bundle.salt), iterations: bundle.iter },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  }
  async function decrypt(key, bundle) {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(bundle.iv) }, key, b64(bundle.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  function idb(mode, fn) {
    return new Promise((res, rej) => {
      const r = indexedDB.open("trip", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("k");
      r.onerror = () => rej(r.error);
      r.onsuccess = () => {
        const tx = r.result.transaction("k", mode), q = fn(tx.objectStore("k"));
        tx.oncomplete = () => res(q && q.result);
        tx.onerror = () => rej(tx.error);
      };
    });
  }
  const saveKey = (k) => idb("readwrite", (s) => s.put(k, "key")).catch(() => {});
  const loadKey = () => idb("readonly", (s) => s.get("key")).catch(() => null);
  const forgetKey = () => idb("readwrite", (s) => s.delete("key")).catch(() => {});
  async function getBundle() {
    if (window.__BUNDLE__) return window.__BUNDLE__;
    const r = await fetch("data.json", { cache: "no-cache" }).catch(() => null) || await caches.match("data.json");
    if (!r || !r.ok) throw new Error("Couldn't load trip data. Open once while online.");
    return r.json();
  }

  // ---------- screens ----------
  function show(id) { for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id; window.scrollTo(0, 0); }

  async function boot() {
    let bundle;
    try { bundle = await getBundle(); } catch (e) { show("lock"); $("#lockMsg").textContent = e.message; return; }
    const key = await loadKey();
    if (key) { try { D = await decrypt(key, bundle); } catch { await forgetKey(); } }
    if (D) return afterUnlock();
    show("lock");
    $("#lockForm").onsubmit = async (e) => {
      e.preventDefault();
      $("#unlockBtn").disabled = true; $("#lockMsg").textContent = "Unlocking\u2026";
      try {
        const k = await deriveKey($("#pw").value, bundle);
        D = await decrypt(k, bundle);
        if ($("#remember").checked) await saveKey(k);
        $("#pw").value = "";
        afterUnlock();
      } catch { $("#lockMsg").textContent = "Wrong password."; }
      $("#unlockBtn").disabled = false;
    };
  }
  function afterUnlock() {
    person = localStorage.getItem(LS_PERSON);
    if (!D.People.some((p) => p.short === person)) return showPicker();
    if (!localStorage.getItem(LS_SEEN_OV)) return showOverview();
    showMain();
  }
  function showPicker() {
    const box = $("#people"); box.innerHTML = "";
    for (const p of D.People) {
      const b = document.createElement("button"); b.textContent = p.short;
      b.onclick = () => { person = p.short; localStorage.setItem(LS_PERSON, person); localStorage.getItem(LS_SEEN_OV) ? showMain() : showOverview(); };
      box.append(b);
    }
    show("pick");
  }

  // ---------- maps ----------
  const SHORT = { central: "Welcome|Center", chileno: "Chileno", base: "Base Las Torres", cuernos: "Los Cuernos",
    frances: "Camping Franc\u00e9s", italiano: "Italiano", britanico: "Mirador Brit\u00e1nico", painegrande: "Paine Grande" };
  // hand-placed label offsets [dx, dy, anchor]; badges and dots differ where they crowd
  const LBL = { central: [8, 58, "start"], chileno: [-18, 42, "end"], base: [-40, 13, "end"], cuernos: [10, -24, "start"],
    frances: [18, 46, "start"], britanico: [40, 13, "start"], painegrande: [26, 12, "start"] };
  const LBL_BADGE = { frances: [-26, 68, "start"] };
  const QUIET = { overview: ["chileno", "italiano"], day: ["italiano"] }; // dots without labels
  const VB = [60, 30, 920, 800];
  function stopSvg(st, day, extra, overview) {
    const [x, y] = st.xy, n = BIG[st.id] === day ? BIG[st.id] : 0;
    const [dx, dy, a] = (n && LBL_BADGE[st.id]) || LBL[st.id] || [14, -10, "start"];
    const quiet = QUIET[overview ? "overview" : "day"].includes(st.id);
    const lines = (SHORT[st.id] || st.name).split("|");
    const label = quiet ? "" : `<text class="lbl${n ? " big" : ""}" x="${x + dx}" y="${y + dy}" text-anchor="${a}">${lines.map((t, i) => `<tspan x="${x + dx}" dy="${i ? 34 : 0}">${esc(t)}</tspan>`).join("")}</text>`;
    if (n) return `<g class="badge ${extra}" data-stop="${st.id}" data-day="${day}"><rect x="${x - 28}" y="${y - 28}" width="56" height="56" style="fill:${DAYC[day]}"/><text x="${x}" y="${y + 1}">${n}</text></g>` +
      `<g class="${extra}" data-stop-l="${st.id}">${label}</g>`;
    return `<g class="${extra}" data-stop="${st.id}" data-day="${day}"><circle class="dot" cx="${x}" cy="${y}" r="10"/>${label}</g>`;
  }
  function mapSvg(day, overview) {
    const M = D.maps;
    let s = `<svg class="map" viewBox="${VB.join(" ")}" role="img" aria-label="Trek route map, not for navigation">`;
    for (const l of M.lakes) s += `<path class="lake" d="${l.d}"/>`;
    for (const n of [1, 2, 3]) s += `<path class="rt ghost" d="${M.days[n].d}"/>`;
    if (overview) for (const n of [1, 2, 3]) s += `<path class="rt on" data-day="${n}" style="stroke:${DAYC[n]}" d="${M.days[n].d}"/>`;
    else s += `<path class="rt on" style="stroke:${DAYC[day]}" d="${M.days[day].d}"/>`;
    const seen = new Set(), list = [];
    for (const n of overview ? [1, 2, 3] : [day]) for (const st of M.days[n].stops) if (!seen.has(st.id)) { seen.add(st.id); list.push([st, n]); }
    // badges last so they sit on top
    list.sort((a, b) => (BIG[a[0].id] === a[1] ? 1 : 0) - (BIG[b[0].id] === b[1] ? 1 : 0));
    for (const [st, n] of list) s += stopSvg(st, n, overview ? "pop" : "", overview);
    s += `<text class="attr" x="${VB[0] + VB[2] - 10}" y="${VB[1] + VB[3] - 12}" text-anchor="end">\u00a9 OpenStreetMap contributors \u00b7 not for navigation</text></svg>`;
    return s;
  }

  function showOverview() {
    const box = $("#ovMap");
    box.innerHTML = mapSvg(null, true);
    $("#legend").innerHTML = D.Trek.map((t) => `<li style="--c:${DAYC[t.day]}"><i></i>Day ${t.day} \u00b7 ${fmtMD(t.date)}</li>`).join("");
    $("#strip").textContent = "Santiago \u2192 Puerto Natales \u2192 W Trek \u2192 Puerto Natales \u2192 Santiago \u2192 home";
    const go = () => { localStorage.setItem(LS_SEEN_OV, "1"); location.hash = "#/"; showMain(); };
    $("#skipOv").onclick = go; $("#goItin").onclick = go;
    show("overview");
    requestAnimationFrame(() => animateRoute(box.querySelector("svg")));
  }
  // Draw day 1, then 2, then 3; each stop appears when its line reaches it.
  function animateRoute(svg) {
    const pops = [...svg.querySelectorAll(".pop")];
    const reveal = (id) => svg.querySelectorAll(`[data-stop="${id}"], [data-stop-l="${id}"]`).forEach((g) => g.classList.add("in"));
    const paths = [1, 2, 3].map((n) => svg.querySelector(`path[data-day="${n}"]`));
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !paths[0].getTotalLength) { pops.forEach((g) => g.classList.add("in")); return; }
    const lens = paths.map((p) => p.getTotalLength()), total = lens.reduce((a, b) => a + b, 0), SPEED = total / 6500, GAP = 350;
    let t = 400;
    paths.forEach((p, i) => {
      const L = lens[i], d = L / SPEED, n = i + 1;
      p.style.strokeDasharray = `${L} ${L}`; p.style.strokeDashoffset = L;
      p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: d, delay: t, easing: "linear", fill: "forwards" });
      // when does the line first reach each of this day's stops?
      const pts = []; for (let k = 0; k <= 400; k++) pts.push(p.getPointAtLength((L * k) / 400));
      let from = 0;
      for (const st of D.maps.days[n].stops) {
        let hit = from;
        for (let k = from; k <= 400; k++) { if (Math.hypot(pts[k].x - st.xy[0], pts[k].y - st.xy[1]) < 14) { hit = k; break; } }
        from = hit;
        setTimeout(() => reveal(st.id), t + (d * hit) / 400);
      }
      t += d + GAP;
    });
  }

  // ---------- tabs for a day ----------
  function stayTab(date) {
    const s = D.Stays.find((r) => r.night === date);
    if (!s) return null;
    const p = me(), field = date === "2026-12-12" ? "room_dec12" : date === "2026-12-18" ? "room_dec18" : null;
    let room = "";
    if (field) {
      const r = p[field], mates = D.People.filter((q) => q[field] === r && q.short !== person).map((q) => q.short);
      room = /^Room/.test(r) ? `<p class="room">Your room: <b>${esc(r)}</b>${mates.length ? ` \u00b7 with ${esc(mates.join(", "))}` : ""}</p>` : `<p class="room">${inline(r)}</p>`;
    }
    const name = s.website ? `<a href="${esc(s.website)}" target="_blank" rel="noopener">${esc(s.name.replace(/ \(TBD\)$/, ""))}</a>${/\(TBD\)$/.test(s.name) ? ' <span class="tbd">(TBD)</span>' : ""}` : esc(s.name);
    let h = `<p class="place">${name}</p>${room}<dl class="kv">`;
    h += `<dt>Address</dt><dd>${esc(s.address)}<span class="acts"><a href="${esc(s.map_url)}" target="_blank" rel="noopener">Open in Maps</a>${s.driver_card_es ? `<button data-driver="${esc(s.driver_card_es)}">Show to driver</button>` : ""}</span></dd>`;
    h += `<dt>Conf #</dt><dd>${value(s.conf)}</dd></dl>`;
    return { id: "stay", order: 0, title: "Stay", html: h };
  }
  function flightCard(f) {
    let h = `<div class="flight"><p class="fno"><a href="${esc(f.live_url)}" target="_blank" rel="noopener">${esc(f.flight)}</a><span class="arrow" aria-hidden="true">\u2197</span></p><dl class="kv">`;
    h += `<dt>Departs</dt><dd>${f.dep ? `<b>${fmtTime(f.dep)}</b> \u00b7 ${esc(code(f.from))}` : `<span class="tbd">TBD</span> \u00b7 ${esc(code(f.from))}`}`;
    h += `<small>as of ${fmtMD(f.checked_on)}${f.flag ? ` \u00b7 <span class="flag">${esc(f.flag)}</span>` : ""}</small></dd>`;
    h += `<dt>Gate</dt><dd><span class="tbd">TBD</span></dd><dt>Airline</dt><dd>${esc(f.airline)}</dd></dl></div>`;
    return h;
  }
  const noFlights = `<dl class="kv"><dt>Your flights</dt><dd><span class="tbd">TBD</span></dd></dl>`;
  function kindTab(t, date) {
    const mine = D.Flights.filter((f) => f.date === date && forMe(f.people)).sort((a, b) => (a.dep ? Date.parse(a.dep) : Infinity) - (b.dep ? Date.parse(b.dep) : Infinity));
    if (t.kind === "flights") {
      const list = date === "2026-12-18" ? mine.filter((f) => f.sky) : mine;
      return list.length ? list.map(flightCard).join("") : noFlights;
    }
    if (t.kind === "flighthome") {
      const list = mine.filter((f) => !f.sky);
      if (list.length) return list.map(flightCard).join("");
      return /^Not/.test(me().room_dec18) ? noFlights : null;
    }
    if (t.kind === "leave19") {
      const f = mine.find((x) => x.dep && /SCL/.test(x.from));
      let row = `Leave :: TBD`;
      if (f) {
        const ms = Date.parse(f.dep) - 3.75 * 3600e3, d = new Date(ms + CHILE_OFF);
        row = `Leave :: ${clock(d.getUTCHours(), Math.floor(d.getUTCMinutes() / 5) * 5)} // 3 h 45 min before ${f.flight}`;
      }
      return render(row + "\n" + t.body, t.id);
    }
    if (t.kind === "trek") return render(t.body, t.id) + trekExtras(date);
    return render(t.body, t.id);
  }
  function trekExtras(date) {
    const t = D.Trek.find((r) => r.date === date);
    if (!t) return "";
    const n = +t.day, c = DAYC[n];
    let h = `<div class="stats" style="--dc:${c}"><div><b>${esc(t.distance)}</b><span>${esc(t.km)}</span></div><div><b>${esc(t.gain)}</b><span>Gain</span></div><div><b>${esc(t.time)}</b><span>Moving</span></div></div>`;
    h += `<ol class="stops" style="--dc:${c}">`;
    const ids = D.maps.days[n].stops;
    D.TrekStops.filter((r) => +r.day === n).forEach((s, i) => {
      const km = +s.km, big = ids[i] && BIG[ids[i].id] === n;
      h += `<li class="${big ? "big" : ""}"><span class="mi">${(km * 0.621371).toFixed(1)}<small>${km ? `${km.toFixed(1)} km` : "mi"}</small></span><span class="ln"></span><span class="st"><b>${esc(s.stop)}</b>${s.note ? `<small>${esc(s.note)}</small>` : ""}</span></li>`;
    });
    h += `</ol><div class="daymap">${mapSvg(n, false)}</div><p class="mapnote">Simplified from OpenStreetMap. Not for navigation.</p>`;
    return h;
  }
  function tabsFor(date) {
    const out = [];
    const stay = stayTab(date);
    if (stay) out.push(stay);
    for (const t of D.Tabs) {
      if (t.date !== date || !forMe(t.people)) continue;
      const html = kindTab(t, date);
      if (html == null) continue;
      out.push({ id: t.id, order: +t.order, title: t.title, html, crit: t.id === "timing3" || t.id === "leave-park" });
    }
    return out.sort((a, b) => a.order - b.order);
  }
  function dayBlock(date, openDay, openSub, all) {
    const today = chileDate(now()) === date;
    let h = `<details class="day" id="day-${date}"${openDay || all ? " open" : ""}><summary><span class="cap dow">${dowOf(date)}</span><span class="dt">${fmtMD(date)}</span>${today ? '<span class="cap today">Today</span>' : ""}<span class="tog" aria-hidden="true"></span></summary><div class="day-body">`;
    for (const s of tabsFor(date)) {
      h += `<details class="sub${s.crit ? " crit" : ""}" id="sub-${date}-${esc(s.id)}"${openSub === s.id || all ? " open" : ""}><summary>${esc(s.title)}<span class="tog" aria-hidden="true"></span></summary><div class="sub-body">${s.html}</div></details>`;
    }
    return h + `</div></details>`;
  }

  // ---------- views ----------
  function renderHome() {
    const today = chileDate(now());
    let h = `<div class="home"><div class="home-title"><h1 class="mast">Patagonia <span>2026</span></h1></div><nav class="thirds">`;
    for (const s of SECTIONS) {
      h += `<a class="third${sectionOf(today) === s.key ? " now" : ""}" href="#/${s.key}"><span class="cap d">${datesLabel(s.key)}</span><span class="n">${s.n}</span><span class="t">${esc(s.name)}</span><span class="arr" aria-hidden="true">\u2192</span></a>`;
    }
    return h + `</nav></div>`;
  }
  function sectionHead(s) {
    return `<header class="head"><div class="head-in"><span class="badge-n">${s.n}</span><h1>${esc(s.name)}</h1><p class="cap">${datesLabel(s.key)}</p></div></header>`;
  }
  function renderSection(key, date, sub) {
    const s = secByKey(key), today = chileDate(now()), days = daysOf(key);
    const openDate = date || (days.includes(today) ? today : null);
    let h = sectionHead(s) + `<div class="body">`;
    days.forEach((d, i) => {
      if (i && wall(d).d - wall(days[i - 1]).d > 1) h += `<p class="cap divider">Back from the park</p>`;
      h += dayBlock(d, d === openDate, d === date ? sub : null);
    });
    h += `</div><nav class="chapnav">`;
    const i = SECTIONS.findIndex((x) => x.key === key), nx = SECTIONS[i + 1];
    if (nx) h += `<a class="next-card" href="#/${nx.key}"><span><span class="cap">Next</span><span class="t">${nx.n} \u00b7 ${esc(nx.name)}<small>${datesLabel(nx.key)}</small></span></span><span class="arr" aria-hidden="true">\u2192</span></a>`;
    else h += `<a class="next-card" href="#/santiago/2026-12-18"><span><span class="cap">Next</span><span class="t">Back to Santiago<small>Dec 18</small></span></span><span class="arr" aria-hidden="true">\u2192</span></a>`;
    return h + `<a class="back-link" href="#/">\u2190 All sections</a></nav>`;
  }
  function renderInfo() {
    const rate = +meta("usd_clp") || 1000;
    let h = `<header class="head"><div class="head-in"><h1>Info</h1><p class="cap">Numbers to have on hand</p></div></header><div class="body">`;
    h += `<details class="sec" open><summary>Reservation numbers<span class="tog" aria-hidden="true"></span></summary><div class="sec-body"><p class="hint">Tap a number to copy it.</p>`;
    for (const r of D.Reservations) {
      const real = r.number && r.number !== "TBD";
      h += `<div class="res"><span class="it">${esc(r.item)}${r.note ? `<small>${inline(r.note)}</small>` : ""}</span>${real ? copyBtn(r.number) : '<span class="tbd">TBD</span>'}</div>`;
    }
    h += `</div></details>`;
    h += `<details class="sec"><summary>Currency<span class="tog" aria-hidden="true"></span></summary><div class="sec-body">
      <p class="rate">1 USD \u2248 <b>${rate.toLocaleString("en-US")}</b> CLP <small>as of ${fmtMD(meta("usd_clp_as_of"))}</small></p>
      <div class="conv"><div><label for="clp">Pesos (CLP)</label><input id="clp" type="number" inputmode="decimal" value="10000"></div>
      <div><label for="usd">Dollars (USD)</label><input id="usd" type="number" inputmode="decimal" value="${(10000 / rate).toFixed(2)}"></div></div>
      <dl class="kv tl">${[1000, 5000, 10000, 20000].map((c) => `<dt>${c.toLocaleString("en-US")}</dt><dd>\u2248 $${(c / rate).toFixed(2)}</dd>`).join("")}</dl></div></details>`;
    for (const r of D.Info) h += `<details class="sec"><summary>${esc(r.title)}<span class="tog" aria-hidden="true"></span></summary><div class="sec-body">${render(r.body, r.id)}</div></details>`;
    return h + `</div><nav class="chapnav"><a class="back-link" href="#/">\u2190 Itinerary</a></nav>`;
  }

  // ---------- routing ----------
  function route() {
    if (!D || !person || $("#main").hidden) return;
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    const key = parts[0] || "", view = $("#view");
    const order = ["", ...SECTIONS.map((s) => s.key), "info"];
    const dir = lastRoute == null ? 1 : Math.sign(order.indexOf(key) - order.indexOf(lastRoute)) || 1;
    if (key === "info") view.innerHTML = renderInfo();
    else if (secByKey(key)) view.innerHTML = renderSection(key, parts[1], parts[2]);
    else view.innerHTML = renderHome();
    view.style.setProperty("--dir", dir);
    if (lastRoute !== key) { view.classList.remove("enter"); void view.offsetWidth; if (key) view.classList.add("enter"); }
    $("#railHome").classList.toggle("off", !key);
    $("#navItin").classList.toggle("on", key !== "info");
    $("#navInfo").classList.toggle("on", key === "info");
    if (key === "info") wireConverter();
    const target = parts[2] ? document.getElementById(`sub-${parts[1]}-${parts[2]}`) : parts[1] ? document.getElementById(`day-${parts[1]}`) : null;
    if (target) requestAnimationFrame(() => target.scrollIntoView({ block: "start", behavior: lastRoute === key ? "smooth" : "auto" }));
    else if (lastRoute !== key) window.scrollTo(0, 0);
    lastRoute = key;
  }
  function wireConverter() {
    const rate = +meta("usd_clp") || 1000, clp = $("#clp"), usd = $("#usd");
    clp.oninput = () => { usd.value = clp.value ? (clp.value / rate).toFixed(2) : ""; };
    usd.oninput = () => { clp.value = usd.value ? Math.round(usd.value * rate) : ""; };
  }

  // ---------- next cutoff (during the trip only) ----------
  function tickNext() {
    const b = $("#next"), t = now(), start = Date.parse(meta("trip_start") + "T00:00-03:00");
    const next = D.Deadlines.filter((d) => forMe(d.people) && d.when).map((d) => ({ ...d, ms: Date.parse(d.when) })).sort((a, c) => a.ms - c.ms).find((d) => d.ms > t);
    if (t < start || !next) { b.hidden = true; document.documentElement.style.removeProperty("--nl"); return; }
    b.hidden = false;
    b.classList.toggle("hot", next.ms - t < 3600e3);
    b.innerHTML = `<span class="cap">Next</span><span class="what"><b>${esc(next.label)}</b> <span class="nw">\u00b7 ${fmtTime(next.when)}</span></span><span class="in">in ${dur(next.ms - t)}</span>`;
    b.onclick = () => { location.hash = `#/${sectionOf(next.date)}/${next.date}/${next.target}`; };
    document.documentElement.style.setProperty("--nl", b.offsetHeight + "px");
  }

  function showMain() {
    show("main");
    lastRoute = null; route();
    clearInterval(timer); tickNext(); timer = setInterval(tickNext, 15000);
  }

  function setOfflineStatus() {
    const el = $("#menuOffline");
    if (window.__BUNDLE__) { el.textContent = "Single-file backup copy"; return; }
    if (!("serviceWorker" in navigator) || !window.caches) { el.textContent = "Offline not supported here"; return; }
    caches.match("data.json").then((r) => { el.textContent = r && navigator.serviceWorker.controller ? "Saved for offline" : "Not saved for offline yet. Reload once while online."; });
  }

  // ---------- print: every section, everything open ----------
  function renderPrint() {
    let h = "";
    for (const s of SECTIONS) h += `<section>${sectionHead(s)}<div class="body">${daysOf(s.key).map((d) => dayBlock(d, true, null, true)).join("")}</div></section>`;
    $("#print").innerHTML = h + `<section>${renderInfo().replace(/<details class="sec"/g, '<details class="sec" open')}</section>`;
  }
  window.addEventListener("beforeprint", () => { if (D && person) renderPrint(); });

  // ---------- events ----------
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-copy],[data-driver],[data-act]");
    if (!t) return;
    if (t.dataset.copy) {
      e.preventDefault();
      const done = () => { const c = $("#copied"); c.hidden = false; setTimeout(() => (c.hidden = true), 1200); };
      (navigator.clipboard ? navigator.clipboard.writeText(t.dataset.copy) : Promise.reject()).then(done, () => { prompt("Copy:", t.dataset.copy); });
    } else if (t.dataset.driver) {
      $("#driverText").textContent = t.dataset.driver; $("#driver").showModal();
    } else {
      const a = t.dataset.act;
      $("#menu").close();
      if (a === "switch") showPicker();
      else if (a === "overview") showOverview();
      else if (a === "print") { renderPrint(); window.print(); }
      else if (a === "lock") forgetKey().then(() => { localStorage.removeItem(LS_PERSON); localStorage.removeItem(LS_SEEN_OV); location.hash = ""; location.reload(); });
    }
  });
  document.addEventListener("change", (e) => {
    const k = e.target.dataset && e.target.dataset.chk;
    if (k) e.target.checked ? localStorage.setItem(k, "1") : localStorage.removeItem(k);
  });
  window.addEventListener("hashchange", route);
  window.addEventListener("DOMContentLoaded", () => {
    $("#menuBtn").onclick = () => {
      $("#menuWho").textContent = `You: ${person || "?"}`;
      $("#menuBuilt").textContent = D ? `Last updated ${fmtMD(D.built)}, ${fmtTime(D.built)} (Chile)` : "";
      setOfflineStatus(); $("#menu").showModal();
    };
    $("#driverClose").onclick = () => $("#driver").close();
    boot();
  });

  // ---------- service worker + update prompt ----------
  if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !window.__BUNDLE__) {
    navigator.serviceWorker.register("sw.js").then((reg) => {
      const offer = (w) => { const t = $("#updateToast"); t.hidden = false; t.onclick = () => w.postMessage("skipWaiting"); };
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) offer(w); });
      });
      setInterval(() => reg.update().catch(() => {}), 30 * 60e3);
    }).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded && document.querySelector("#updateToast:not([hidden])")) { reloaded = true; location.reload(); } });
  }
})();
