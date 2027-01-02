/* APEX clan site — reads data.json (written by the server every 30 minutes). No build step. */
(() => {
  "use strict";
  let D = null;
  const $ = (s, el = document) => el.querySelector(s);
  const main = $("#main");
  const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];

  // ── helpers ──────────────────────────────────────────
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const big = (n) => {
    n = Number(n) || 0; const a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(a >= 1e10 ? 1 : 2).replace(/\.0+$/, "") + "B";
    if (a >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
    if (a >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    return n.toLocaleString("en-US");
  };
  const sp = (n, d = 1) => (Number(n) || 0).toFixed(d);
  const signed = (n, d = 1) => { n = Number(n) || 0; return (n > 0 ? "+" : n < 0 ? "−" : "±") + Math.abs(n).toFixed(d); };
  const pct = (x) => Math.round((x || 0) * 100);
  const fmtDate = (iso) => { if (!iso) return ""; const d = new Date(iso + (iso.length === 10 ? "T00:00:00Z" : "")); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); };
  const shortDate = (iso) => { if (!iso) return ""; const d = new Date(iso + "T00:00:00Z"); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }); };
  const weekLabel = (w) => (w ? w.replace(/^(\d{4})-GW(\d+)$/, "Week $2, $1") : "");
  const weekShort = (w) => (w ? "W" + Number(w.split("GW")[1]) : "");
  const rankColor = (r) => { const all = [...D.rules.ranks, ...D.rules.bypass]; return (all.find((x) => x.name === r) || {}).color || "var(--dust)"; };
  const chip = (rank, stars = 0) => `<span class="chip" style="--rank:${rankColor(rank)}"><i></i>${esc(rank)}${stars ? ` <span class="stars" aria-label="prestige ${stars}">${"★".repeat(stars)}</span>` : ""}</span>`;
  const plink = (name) => `<a href="#/p/${encodeURIComponent(name)}">${esc(name)}</a>`;
  // the Medallion: one medal in four tiers, drawn in its metal finish; Platinum sparkles
  const TIERS = ["Bronze", "Silver", "Gold", "Platinum"];
  const sparkles = (n) => Array.from({ length: n }, (_, i) => `<i class="spk" style="--d:${(i * 0.9) % 2.6}s;--x:${[18, 62, 38, 80, 52][i % 5]}%;--y:${[20, 64, 78, 30, 12][i % 5]}%"></i>`).join("");
  const medallion = (tier, size = "s", title = "") => tier
    ? `<span class="mdl mdl-${size} m-${tier}" role="img" aria-label="${esc(title || tier + " Medallion")}" title="${esc(title || tier + " Medallion")}">${tier === "Platinum" ? sparkles(size === "s" ? 1 : 3) : ""}</span>` : "";
  const tintRow = (tier) => (tier ? ` tint t-${tier}` : "");
  const rowSparkles = (tier) => (tier === "Platinum" ? `<span class="row-spk" aria-hidden="true">${sparkles(3)}</span>` : "");
  const medalWeekOf = (p, tier) => { const w = (p.medals.medallion.weeks || []).filter((x) => x.tier === tier).pop(); return w ? ` · ${weekLabel(w.week)}` : ""; };
  const who = (name) => plink(name);   // names stay clean; medals live on the player page and the Medals tab
  const byName = (n) => D.players.find((p) => p.name === n);
  const current = () => D.players.filter((p) => p.current);
  const activeSeason = () => D.seasons.find((s) => s.id === D.active_season_id);
  const statusLabel = (p) => `<span class="status ${p.activity_code}">${esc(p.activity)}</span>`;
  const dots = (recent, n = 12) => `<span class="dots" aria-label="${(recent.match(/1/g) || []).length} active of last ${n} weeks">${[...recent.slice(-n)].map((c) => `<i class="${c === "1" ? "on" : c === "0" ? "off" : ""}"></i>`).join("")}</span>`;
  const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };

  // ── charts (hand-built SVG, one hover layer each) ───────
  function lineChart(points, { height = 220, label = (p) => "", yFmt = (v) => v, xFmt = (p) => p.x } = {}) {
    const W = innerWidth < 640 ? 420 : 760, H = height, L = 44, R = 12, T = 12, B = 26;
    const ys = points.map((p) => p.y); let lo = Math.min(...ys), hi = Math.max(...ys);
    if (lo === hi) { lo -= 1; hi += 1; } const pad = (hi - lo) * 0.08; lo = Math.max(0, lo - pad); hi += pad;
    const x = (i) => L + (points.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (points.length - 1));
    const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const ticks = 4, grid = [];
    for (let i = 0; i <= ticks; i++) { const v = lo + ((hi - lo) * i) / ticks; grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${yFmt(v)}</text>`); }
    const step = Math.max(1, Math.ceil(points.length / (W < 500 ? 5 : 8)));
    const xl = points.map((p, i) => (i % step === 0 || i === points.length - 1 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(xFmt(p))}</text>` : "")).join("");
    const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join("");
    const last = points.length - 1;
    const root = el(`<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">
      <g class="axis grid">${grid.join("")}${xl}</g>
      <path d="${d}" fill="none" stroke="var(--hazard)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${x(last)}" cy="${y(points[last].y)}" r="4.5" fill="var(--hazard)" stroke="var(--asphalt)" stroke-width="2"/>
      <line class="cross" y1="${T}" y2="${H - B}" stroke="var(--dust)" stroke-dasharray="3 3" opacity="0"/>
      <circle class="dot" r="5" fill="var(--hazard)" stroke="var(--asphalt)" stroke-width="2" opacity="0"/>
      <rect x="${L}" y="0" width="${W - L - R}" height="${H}" fill="transparent"/></svg><div class="tip"></div></div>`);
    const svg = $("svg", root), tip = $(".tip", root), cross = $(".cross", root), dot = $(".dot", root);
    const move = (ev) => {
      const r = svg.getBoundingClientRect(); const px = ((ev.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(last, Math.round(((px - L) / (W - L - R)) * last)));
      const cx = x(i), cy = y(points[i].y);
      cross.setAttribute("x1", cx); cross.setAttribute("x2", cx); cross.setAttribute("opacity", 1);
      dot.setAttribute("cx", cx); dot.setAttribute("cy", cy); dot.setAttribute("opacity", 1);
      tip.innerHTML = label(points[i]); tip.style.display = "block";
      tip.style.left = (cx / W) * r.width + "px"; tip.style.top = (cy / H) * r.height + "px";
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerleave", () => { tip.style.display = "none"; cross.setAttribute("opacity", 0); dot.setAttribute("opacity", 0); });
    return root;
  }

  function barChart(points, { height = 180, label = (p) => "", yFmt = (v) => v, xFmt = (p) => p.x, color = (p, i) => (i === points.length - 1 ? "var(--hazard)" : "var(--bar)") } = {}) {
    const W = innerWidth < 640 ? 420 : 760, H = height, L = 44, R = 8, T = 10, B = 26;
    const hi = Math.max(1, ...points.map((p) => p.y)) * 1.08;
    const bw = (W - L - R) / points.length, gap = Math.min(6, bw * 0.25);
    const y = (v) => T + (H - T - B) * (1 - v / hi);
    const grid = []; for (let i = 0; i <= 3; i++) { const v = (hi * i) / 3; grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${yFmt(v)}</text>`); }
    const step = Math.max(1, Math.ceil(points.length / (W < 500 ? 5 : 10)));
    const bars = points.map((p, i) => {
      const bx = L + i * bw + gap / 2, h = Math.max(0, y(0) - y(p.y)), r = Math.min(4, (bw - gap) / 2, h);
      const top = y(p.y), w = bw - gap;
      const path = h > 0 ? `M${bx},${y(0)} V${top + r} Q${bx},${top} ${bx + r},${top} H${bx + w - r} Q${bx + w},${top} ${bx + w},${top + r} V${y(0)} Z` : "";
      return `<path class="bar-m" data-b="${i}" d="${path}" fill="${color(p, i)}"/><rect data-i="${i}" x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent"/>` +
        (i % step === 0 || i === points.length - 1 ? `<text x="${bx + w / 2}" y="${H - 6}" text-anchor="middle">${esc(xFmt(p))}</text>` : "");
    }).join("");
    const root = el(`<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart"><g class="axis grid">${grid.join("")}</g><g class="axis">${bars}</g></svg><div class="tip"></div></div>`);
    const svg = $("svg", root), tip = $(".tip", root);
    const show = (ev) => {
      const t = ev.target.closest("rect[data-i]"); if (!t) return;
      const i = +t.dataset.i, r = svg.getBoundingClientRect();
      svg.querySelectorAll(".bar-m.on").forEach((b) => b.classList.remove("on"));
      svg.querySelector(`.bar-m[data-b="${i}"]`)?.classList.add("on");
      tip.innerHTML = label(points[i]); tip.style.display = "block";
      tip.style.left = ((L + i * bw + bw / 2) / W) * r.width + "px"; tip.style.top = (y(points[i].y) / H) * r.height + "px";
    };
    svg.addEventListener("pointermove", show);
    svg.addEventListener("pointerdown", show);          // a tap on phones shows the value too
    svg.addEventListener("pointerleave", () => { tip.style.display = "none"; svg.querySelectorAll(".bar-m.on").forEach((b) => b.classList.remove("on")); });
    return root;
  }

  function compose(parts) {
    const total = parts.reduce((a, p) => a + Math.max(0, p.v), 0) || 1;
    return `<div class="compose" role="img" aria-label="${esc(parts.map((p) => `${p.k} ${sp(p.v)}`).join(", "))}">${parts.filter((p) => p.v > 0).map((p, i) => `<div style="width:${(100 * p.v) / total}%;background:${p.c}" title="${esc(p.k)}: ${sp(p.v)} SP"></div>`).join("")}</div>
      <div class="legend">${parts.map((p) => `<span><i style="background:${p.c}"></i>${esc(p.k)} <b>${sp(p.v)}</b></span>`).join("")}</div>`;
  }

  // ── the season road ─────────────────────────────────────
  function road(standings) {
    const field = standings.filter((t) => t.sp > 0).slice(0, 40);
    const max = Math.max(1, ...field.map((t) => t.sp));
    const lanes = 4;
    // square-root scale spreads out the pack at the back; tick labels show the real SP
    const pos = (v) => 2 + 92 * Math.sqrt(v / max);
    const ticks = [0, max / 16, max / 4, max].map((v) => `<span style="left:${pos(v).toFixed(1)}%">${sp(v, 0)} SP</span>`).join("");
    const wrap = el(`<div class="road-wrap"><div class="road" role="list" aria-label="Season race: members placed by Season SP"><div class="road-finish" aria-hidden="true"></div><div class="road-tip"></div></div>
      <div class="road-labels">${ticks}</div></div>`);
    const lane = $(".road", wrap), tip = $(".road-tip", wrap);
    field.slice().reverse().forEach((t) => {
      const p = byName(t.name) || {}; const i = t.place - 1;
      const left = pos(t.sp); const top = [20, 40, 60, 80][i % lanes];
      const b = el(`<button class="runner${t.place <= 3 ? " podium" : ""}" role="listitem" style="left:${left}%;top:${top}%;background:${rankColor(p.rank)}" aria-label="${esc(t.name)}, place ${t.place}, ${sp(t.sp)} Season SP">${t.place}</button>`);
      const show = () => { tip.innerHTML = `<b>#${t.place} ${esc(t.name)}</b><br>${sp(t.sp)} Season SP · ${t.active_weeks} active wk`; tip.style.display = "block"; tip.style.left = left + "%"; tip.style.top = top + "%"; };
      b.addEventListener("pointerenter", show); b.addEventListener("focus", show);
      b.addEventListener("pointerleave", () => (tip.style.display = "none")); b.addEventListener("blur", () => (tip.style.display = "none"));
      b.addEventListener("click", () => (location.hash = "#/p/" + encodeURIComponent(t.name)));
      lane.appendChild(b);
    });
    return wrap;
  }

  // the road, week by week: leader pinned to the right, everyone placed by how far behind they are
  function roadRace(season) {
    const t = season.trail || { weeks: [], rows: [] };
    if (!t.rows.length) return el(`<p class="muted">Nobody has Season SP yet. The race starts after the first week.</p>`);
    const n = t.weeks.length, LANES = 4, FIELD = 40;
    let idx = n - 1, timer = null;
    const wrap = el(`<div class="road-wrap">
      <div class="race-head"><div class="race-lead"></div><div class="race-climb"></div></div>
      <div class="road" role="list" aria-label="Season race: the leader is at the right, everyone else by how far behind"><div class="road-tip"></div></div>
      <div class="road-labels"></div>
      <div class="race-ctl">
        <button class="race-play" type="button" aria-label="Replay the season">▶ Replay</button>
        <input class="race-week" type="range" min="0" max="${n - 1}" value="${n - 1}" aria-label="Week">
        <span class="race-wk"></span>
      </div></div>`);
    const lane = $(".road", wrap), tip = $(".road-tip", wrap), slider = $(".race-week", wrap), play = $(".race-play", wrap);
    // square-root scale against the leader: the pack at the back spreads out, the leader is always at the right edge
    const pos = (v, max) => 3 + 93 * Math.sqrt(Math.max(0, v) / max);
    const runners = new Map();
    let tipFor = null;
    const showTip = (name) => {
      const r = t.rows.find((q) => q.name === name), p = r.places[idx], s = r.sp[idx] || 0;
      const b = runners.get(name);
      tip.innerHTML = `<b>#${p} ${esc(name)}</b><br>${sp(s)} Season SP`;
      tip.style.display = "block"; tip.style.left = b.style.left; tip.style.top = b.style.top; tipFor = name;
    };
    t.rows.forEach((r) => {
      const p = byName(r.name) || {};
      const b = el(`<button class="runner" role="listitem" style="background:${rankColor(p.rank)}"></button>`);
      b.addEventListener("pointerenter", () => showTip(r.name)); b.addEventListener("focus", () => showTip(r.name));
      const hide = () => { tip.style.display = "none"; tipFor = null; };
      b.addEventListener("pointerleave", hide); b.addEventListener("blur", hide);
      b.addEventListener("click", () => (location.hash = "#/p/" + encodeURIComponent(r.name)));
      lane.appendChild(b); runners.set(r.name, b);
    });
    const draw = () => {
      const ranked = t.rows.filter((r) => r.places[idx] && (r.sp[idx] || 0) > 0).sort((a, b) => a.places[idx] - b.places[idx]).slice(0, FIELD);
      const inField = new Set(ranked.map((r) => r.name));
      const lead = ranked[0], second = ranked[1], max = lead ? lead.sp[idx] || 1 : 1;
      t.rows.forEach((r) => {
        const b = runners.get(r.name), pl = r.places[idx], s = r.sp[idx] || 0;
        const on = inField.has(r.name);
        b.classList.toggle("off", !on);
        if (!on) { b.style.left = "0%"; return; }
        b.classList.toggle("podium", pl <= 3); b.classList.toggle("lead", pl === 1);
        b.textContent = pl === 1 ? "👑" : pl;
        b.style.left = pos(s, max).toFixed(2) + "%"; b.style.top = [20, 40, 60, 80][(pl - 1) % LANES] + "%";
        b.style.zIndex = String(100 - pl);
        b.setAttribute("aria-label", `${r.name}, place ${pl}, ${sp(s)} Season SP`);
      });
      if (tipFor) showTip(tipFor);
      const gaps = [max / 16, max / 4].map((v) => `<span style="left:${pos(v, max).toFixed(1)}%">−${sp(max - v, 0)} SP</span>`).join("");
      $(".road-labels", wrap).innerHTML = `<span style="left:0%">Start</span>${gaps}<span style="left:96%">👑 ${lead ? sp(max, 0) + " SP" : ""}</span>`;
      $(".race-wk", wrap).textContent = `${weekLabel(t.weeks[idx])} · week ${idx + 1} of ${n}`;
      $(".race-lead", wrap).innerHTML = lead ? (second
        ? `<span class="big">${esc(lead.name)}</span> leads by <span class="big">${sp((lead.sp[idx] || 0) - (second.sp[idx] || 0))} SP</span> <span class="muted">over ${esc(second.name)}</span>`
        : `<span class="big">${esc(lead.name)}</span> leads`) : `<span class="muted">Nobody has scored yet</span>`;
      let best = null;
      if (idx > 0) ranked.forEach((r) => { const pr = r.places[idx - 1]; if (pr && pr - r.places[idx] > 0 && (!best || pr - r.places[idx] > best.d)) best = { r, d: pr - r.places[idx] }; });
      $(".race-climb", wrap).innerHTML = best ? `Biggest climber this week: <b>${esc(best.r.name)}</b> <span class="up">▲${best.d}</span> to #${best.r.places[idx]}` : "";
    };
    const stop = () => { clearInterval(timer); timer = null; play.textContent = "▶ Replay"; };
    play.addEventListener("click", () => {
      if (timer) return stop();
      idx = Math.max(0, Math.min(...t.rows.map((r) => r.sp.findIndex((v) => v > 0)).filter((i) => i >= 0)));
      slider.value = idx; draw(); play.textContent = "❚❚ Pause";
      timer = setInterval(() => { if (idx >= n - 1) return stop(); idx++; slider.value = idx; draw(); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 1200 : 800);
    });
    slider.addEventListener("input", () => { stop(); idx = +slider.value; draw(); });
    draw();
    return wrap;
  }

  // race bars: one bar per member, sorted by Season SP; replay slides them week by week
  function raceBars(season) {
    const t = season.trail || { weeks: [], rows: [] };
    if (!t.rows.length) return el(`<p class="muted">Nobody has Season SP yet. The race starts after the first week.</p>`);
    const n = t.weeks.length, ROW = 44, TOP = 10;
    let idx = n - 1, showAll = false, timer = null;
    const box = el(`<div class="race">
      <div class="race-head"><div class="race-lead"></div><div class="race-climb"></div></div>
      <div class="race-board" role="list"></div>
      <div class="race-ctl">
        <button class="race-play" type="button" aria-label="Replay the season">▶ Replay</button>
        <input class="race-week" type="range" min="0" max="${n - 1}" value="${n - 1}" aria-label="Week">
        <span class="race-wk"></span>
        <div class="seg" role="group" aria-label="Who to show"><button data-r="top" aria-pressed="true">Top ${TOP}</button><button data-r="all" aria-pressed="false">Everyone</button></div>
      </div></div>`);
    const board = $(".race-board", box), slider = $(".race-week", box), play = $(".race-play", box);
    const bars = new Map();
    t.rows.forEach((r) => {
      const b = el(`<div class="race-row" role="listitem">
        <span class="race-place"></span>
        <a class="race-name" href="#/p/${encodeURIComponent(r.name)}">${esc(r.name)}</a>
        <span class="race-track"><span class="race-fill"></span></span>
        <span class="race-sp"></span><span class="race-move"></span></div>`);
      board.appendChild(b); bars.set(r.name, b);
    });
    const at = (r, i) => ({ p: r.places[i], s: r.sp[i] || 0 });
    const draw = () => {
      const ranked = t.rows.filter((r) => r.places[idx]).sort((a, b) => a.places[idx] - b.places[idx]);
      const lead = ranked[0], second = ranked[1], top = lead ? lead.sp[idx] || 1 : 1;
      const shown = showAll ? ranked.length : Math.min(TOP, ranked.length);
      board.style.height = shown * ROW + "px";
      t.rows.forEach((r) => {
        const b = bars.get(r.name), { p, s } = at(r, idx);
        const visible = p && p <= shown;
        b.classList.toggle("gone", !visible);
        b.classList.toggle("lead", p === 1);
        b.classList.toggle("pod", p === 2 || p === 3);
        b.style.transform = `translateY(${((visible ? p : shown + 1) - 1) * ROW}px)`;
        if (!p) return;
        $(".race-place", b).textContent = p === 1 ? "👑" : p;
        $(".race-fill", b).style.width = Math.max(1.5, (s / top) * 100) + "%";
        $(".race-sp", b).textContent = sp(s);
        const prev = idx > 0 ? r.places[idx - 1] : null, mv = $(".race-move", b);
        mv.className = "race-move" + (prev && prev > p ? " up" : prev && prev < p ? " down" : "");
        mv.textContent = !prev ? (idx > 0 ? "new" : "") : prev > p ? `▲${prev - p}` : prev < p ? `▼${p - prev}` : "";
      });
      $(".race-wk", box).textContent = `${weekLabel(t.weeks[idx])} · week ${idx + 1} of ${n}`;
      $(".race-lead", box).innerHTML = lead ? (second
        ? `<span class="big">${esc(lead.name)}</span> leads by <span class="big">${sp((lead.sp[idx] || 0) - (second.sp[idx] || 0))} SP</span> <span class="muted">over ${esc(second.name)}</span>`
        : `<span class="big">${esc(lead.name)}</span> leads`) : "";
      let best = null;
      if (idx > 0) ranked.forEach((r) => { const pr = r.places[idx - 1]; if (pr && pr - r.places[idx] > 0 && (!best || pr - r.places[idx] > best.d)) best = { r, d: pr - r.places[idx] }; });
      $(".race-climb", box).innerHTML = best ? `Biggest climber this week: <b>${esc(best.r.name)}</b> <span class="up">▲${best.d}</span> to #${best.r.places[idx]}` : "";
    };
    const stop = () => { clearInterval(timer); timer = null; play.textContent = "▶ Replay"; };
    play.addEventListener("click", () => {
      if (timer) return stop();
      idx = t.rows.length ? Math.max(0, Math.min(...t.rows.map((r) => r.places.findIndex(Boolean)).filter((i) => i >= 0))) : 0;
      slider.value = idx; draw(); play.textContent = "❚❚ Pause";
      timer = setInterval(() => { if (idx >= n - 1) return stop(); idx++; slider.value = idx; draw(); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 1200 : 750);
    });
    slider.addEventListener("input", () => { stop(); idx = +slider.value; draw(); });
    box.querySelectorAll("[data-r]").forEach((b) => b.addEventListener("click", () => {
      showAll = b.dataset.r === "all"; box.querySelectorAll("[data-r]").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw();
    }));
    draw();
    return box;
  }

  // bump chart: one line per member, place over the weeks (1st at the top)
  function bumpLines(season, maxWeeks = 16) {
    const t = season.trail || { weeks: [], rows: [] };
    if (!t.rows.length) return el(`<p class="muted">Nobody has Season SP yet. The chart fills in after the first week.</p>`);
    const n = t.weeks.length, from = Math.max(0, n - maxWeeks), weeks = t.weeks.slice(from), m = weeks.length;
    let showAll = false;
    const box = el(`<div class="bl"><div class="chart"><div class="tip"></div></div>
      <div class="controls" style="margin-top:6px"><div class="seg" role="group" aria-label="Who to show"><button data-bl="top" aria-pressed="true">Top 10</button><button data-bl="all">Everyone</button></div></div></div>`);
    const holder = box.querySelector(".chart"), tip = box.querySelector(".tip");
    const draw = () => {
      const rows = showAll ? t.rows : t.rows.filter((r) => (r.places[n - 1] || 99) <= 10);
      const cap = showAll ? Infinity : 11;          // top-10 view: everything below 10th sits on one "11+" line
      const maxPlace = Math.min(cap, Math.max(...rows.flatMap((r) => r.places.slice(from).filter(Boolean)), rows.length));
      const small = innerWidth < 640;
      const W = small ? 420 : 760, L = 26, R = small ? 118 : 190, T = 14, B = 26;
      const rowH = showAll ? 16 : 30, H = T + B + (maxPlace - 1) * rowH + 8;
      const x = (i) => L + (m === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (m - 1));
      const y = (p) => T + (p - 1) * rowH;
      const leader = t.rows[0] && t.rows[0].name;
      const lines = rows.map((r) => {
        const pts = r.places.slice(from).map((p, i) => (p ? [x(i), y(Math.min(p, cap)), p, i] : null)).filter(Boolean);
        if (!pts.length) return "";
        const d = pts.map(([px, py], k) => `${k ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("");
        const last = pts[pts.length - 1], cur = r.places[n - 1], prev = n > 1 ? r.places[n - 2] : null;
        const mv = prev && cur && prev !== cur ? (prev > cur ? ` ▲${prev - cur}` : ` ▼${cur - prev}`) : "";
        const cls = r.name === leader ? "lead" : (cur || 99) <= 3 ? "pod" : "";
        return `<g class="bl-line ${cls}" data-name="${esc(r.name)}" tabindex="0" role="listitem" aria-label="${esc(r.name)}, place ${cur || "none"}">
          <path d="${d}" fill="none"/>${pts.map(([px, py, p, i]) => `<circle cx="${px}" cy="${py}" r="${showAll ? 2.5 : 3.5}" data-i="${i}"/>`).join("")}
          <text x="${last[0] + 10}" y="${last[1] + 4}" class="bl-name">${cur ? cur + ". " : ""}${esc(r.name.length > (small ? 12 : 20) ? r.name.slice(0, small ? 11 : 19) + "…" : r.name)}<tspan class="${mv.includes("▲") ? "up" : "down"}">${mv}</tspan></text></g>`;
      }).join("");
      const step = Math.max(1, Math.ceil(m / (small ? 5 : 8)));
      const xl = weeks.map((w, i) => (i % step === 0 || i === m - 1 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(weekShort(w))}</text>` : "")).join("");
      const marks = showAll ? [1, 5, 10, 15, 20, 25, 30, 35, 40].filter((p) => p <= maxPlace) : [1, 5, 10, 11];
      const yl = marks.map((p) => `<text x="${L - 8}" y="${y(p) + 4}" text-anchor="end">${!showAll && p === 11 ? "11+" : p}</text><line x1="${L}" x2="${W - R}" y1="${y(p)}" y2="${y(p)}"${!showAll && p === 11 ? ' stroke-dasharray="3 4"' : ""}/>`).join("");
      holder.querySelectorAll("svg").forEach((n) => n.remove());
      holder.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 ${W} ${H}" role="list" aria-label="Season places by week"><g class="axis grid">${yl}${xl}</g>${lines}</svg>`);
      const svg = holder.querySelector("svg");
      const focus = (name) => svg.classList.toggle("has-focus", !!name) || svg.querySelectorAll(".bl-line").forEach((g) => g.classList.toggle("on", g.dataset.name === name));
      svg.querySelectorAll(".bl-line").forEach((g) => {
        const on = () => { svg.classList.add("has-focus"); svg.querySelectorAll(".bl-line").forEach((o) => o.classList.toggle("on", o === g)); g.parentNode.appendChild(g); };
        const off = () => { svg.classList.remove("has-focus"); g.classList.remove("on"); tip.style.display = "none"; };
        g.addEventListener("pointerenter", on); g.addEventListener("focus", on);
        g.addEventListener("pointerleave", off); g.addEventListener("blur", off);
        g.addEventListener("click", () => (location.hash = "#/p/" + encodeURIComponent(g.dataset.name)));
        g.addEventListener("pointermove", (ev) => {
          const c = ev.target.closest("circle"); if (!c) return;
          const r = t.rows.find((q) => q.name === g.dataset.name), i = +c.dataset.i, rect = svg.getBoundingClientRect();
          tip.innerHTML = `<b>${esc(r.name)}</b><br>${esc(weekLabel(weeks[i]))}: #${r.places[from + i]} · ${sp(r.sp[from + i])} Season SP`;
          tip.style.display = "block"; tip.style.left = (+c.getAttribute("cx") / W) * rect.width + "px"; tip.style.top = (+c.getAttribute("cy") / H) * rect.height + "px";
        });
      });
    };
    box.querySelectorAll("[data-bl]").forEach((b) => b.addEventListener("click", () => {
      showAll = b.dataset.bl === "all"; box.querySelectorAll("[data-bl]").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw();
    }));
    draw();
    return box;
  }

  // position chart: places week by week (rows = members, columns = weeks)
  function bumpChart(season, maxWeeks = 16) {
    const t = season.trail || { weeks: [], rows: [] };
    if (!t.rows.length) return el(`<p class="muted">Nobody has Season SP yet. The chart fills in after the first week.</p>`);
    const n = t.weeks.length, from = Math.max(0, n - maxWeeks);
    const weeks = t.weeks.slice(from);
    const limit = 15;
    const tierCls = (p) => (p === 1 ? "p1" : p <= 3 ? "p3" : p <= 10 ? "p10" : "");
    const rowHtml = (r) => {
      const cur = r.places[n - 1], prev = n > 1 ? r.places[n - 2] : null;
      const move = prev && cur ? prev - cur : 0;
      const mv = !prev ? `<span class="mv new" title="new">new</span>` : move > 0 ? `<span class="mv up" title="up ${move}">▲${move}</span>` : move < 0 ? `<span class="mv down" title="down ${-move}">▼${-move}</span>` : `<span class="mv">–</span>`;
      const p = byName(r.name) || {};
      const cells = r.places.slice(from).map((pl, i) => `<td class="wk ${pl ? tierCls(pl) : "none"}" title="${esc(weekLabel(weeks[i]))}: ${pl ? "#" + pl : "no SP yet"} · ${sp(r.sp[from + i])} SP">${pl || "·"}</td>`).join("");
      const mt = p.medals && p.medals.medallion.season_best;
      return `<tr class="${tintRow(mt).trim()}"><td class="place${cur === 1 ? " p1" : ""}">${cur || "–"}</td><td class="nm"><div class="who">${rowSparkles(mt)}${plink(r.name)}${mt ? " " + medallion(mt, "s", `Best this season: ${mt} Medallion${medalWeekOf(p, mt)}`) : ""}</div></td>
        <td class="r">${mv}</td><td class="r"><b>${sp(r.sp[n - 1])}</b></td>${cells}</tr>`;
    };
    const head = `<tr><th>#</th><th>Member</th><th class="r">Move</th><th class="r">Season SP</th>${weeks.map((w) => `<th class="wk">${esc(weekShort(w))}</th>`).join("")}</tr>`;
    const wrap = el(`<div><div class="table-wrap"><table class="bump"><thead>${head}</thead><tbody>${t.rows.slice(0, limit).map(rowHtml).join("")}</tbody></table></div>
      ${t.rows.length > limit ? `<button class="input" style="margin-top:12px;cursor:pointer" data-allbump>Show all ${t.rows.length} members</button>` : ""}</div>`);
    wrap.addEventListener("click", (e) => { if (e.target.closest("[data-allbump]")) { wrap.querySelector("tbody").innerHTML = t.rows.map(rowHtml).join(""); e.target.remove(); } });
    return wrap;
  }

  function standingsTable(s, limit) {
    const played = s.standings.filter((t) => t.sp > 0 || s.status === "active");
    const rows = (limit ? played.slice(0, limit) : played).map((t) => {
      const p = byName(t.name) || {};
      return `<tr><td class="place${t.place === 1 ? " p1" : ""}">${t.place}</td>
        <td><div class="who">${who(t.name)} ${p.rank ? chip(p.rank, p.stars) : ""}</div></td>
        <td class="r"><b>${sp(t.sp)}</b></td><td class="r hide-sm">${sp(t.clan)}</td><td class="r hide-sm">${sp(t.events)}</td>
        <td class="r hide-sm">${sp(t.lb)}</td><td class="r hide-sm">${sp(t.medals || 0)}</td><td class="r hide-sm">${sp(t.bonus)}</td><td class="r">${t.active_weeks}/${t.weeks}</td></tr>`;
    }).join("");
    return `<div class="table-wrap"><table><caption class="sr-only">${esc(s.name)} standings</caption><thead><tr><th>#</th><th>Member</th><th class="r">Season SP</th>
      <th class="r hide-sm">Weekly play</th><th class="r hide-sm">Events</th><th class="r hide-sm">Boards</th><th class="r hide-sm">Medals</th><th class="r hide-sm">Bonus</th><th class="r">Active wks</th></tr></thead><tbody>${rows}</tbody></table></div>${limit && played.length > limit ? `<button class="input" style="margin-top:12px;cursor:pointer" data-more>Show all ${played.length} members</button>` : ""}`;
  }

  // ── views ───────────────────────────────────────────────
  function viewSeason() {
    const s = activeSeason();
    const closed = D.seasons.filter((x) => x.status === "closed").sort((a, b) => b.start.localeCompare(a.start));
    const started = s && s.standings.some((t) => t.weeks > 0);
    const show = started ? s : closed[0];
    const r = D.rules.season;
    const upcoming = D.events.filter((e) => e.status === "ongoing" || e.status === "upcoming").sort((a, b) => (a.start || "").localeCompare(b.start || "")).slice(0, 3);

    let hero = "";
    if (s) {
      const remaining = Math.max(0, s.weeks_total - s.weeks_elapsed);
      const sk = seasonKey(s);
      hero = `<section class="season-hero" data-season="${sk}" aria-labelledby="sn">${seasonSky(sk)}
        <div class="season-head"><h1 class="season-name" id="sn">${esc(s.name.split(" ").slice(0, -1).join(" "))} <span class="nowrap">${esc(s.name.split(" ").slice(-1)[0])}<span class="season-art" aria-hidden="true">${SEASON_ART[sk]}</span></span></h1>
          <div class="season-meta"><strong>${started ? `Week ${s.weeks_elapsed} of ${s.weeks_total}` : "Starts " + shortDate(s.start_date)}</strong>
          <span>${started ? `${remaining ? remaining + " week" + (remaining > 1 ? "s" : "") + " to go · " : "Final week · "}ends ${s.next_event_date ? fmtDate(s.end_date) : "by " + fmtDate(s.end_date)}` : `Runs until ${s.next_event_date ? "" : "about "}${fmtDate(s.end_date)}`}</span></div></div>
        ${D.champions && D.champions.length ? `<p class="lede" style="margin:14px 0 0">Reigning champion: ${plink(D.champions[0].name)} 🏆 <span class="muted">(${esc(D.champions[0].season)}, ${sp(D.champions[0].sp)} Season SP)</span></p>` : ""}
        <div class="season-clock" aria-hidden="true"><div style="width:${started ? pct(s.weeks_elapsed / s.weeks_total) : 0}%"></div></div>
        ${started ? "" : `<div class="empty-season"><p><b>A new season starts on ${fmtDate(s.start_date)} at 12:00 UTC.</b> Everyone starts from zero Season SP. Your lifetime SP and rank stay exactly as they are.</p>
          <p class="muted">Until then, here is how ${esc(show ? show.name : "last season")} finished.</p></div>`}
      </section>`;
    }
    main.innerHTML = `${hero}
      ${show ? `<h2>${show === s ? "Standings, week by week" : `${esc(show.name)}: how it finished`}</h2>
      <div id="race"></div>
      <details class="fold"><summary>Places as a table</summary><div id="bump"></div></details>
      <details class="fold"><summary>How everyone's Season SP adds up</summary>${standingsTable(show)}</details>` : ""}
      <div class="cols-2" style="margin-top:28px">
          <div class="sign"><h3>How Season SP works</h3><ul>
            <li>Weekly play: the same SP your XP, kills and loots earn each week</li>
            <li>Event and weekly-run prizes, and global leaderboard SP</li>
            <li>Medals: +5 to +20 SP each week you win one</li>
            <li>+${r.bonus} for every week you're active</li></ul>
            <p class="muted" style="margin:8px 0 0">It resets each season. Lifetime SP never does. <a href="#/rules">Full rules</a></p></div>
          <div class="sign"><h3>Season rewards</h3><ul>
            ${r.rewards.map(([place, title, amount]) => `<li>${["1st", "2nd", "3rd"][place - 1] || "#" + place}: ${amount.toLocaleString("en-US")} ${esc(r.reward_unit)}</li>`).join("")}</ul>
            <p class="muted" style="margin:8px 0 0">The champion also gets a badge and the ${esc("Season Champion")} role in Discord.</p></div>
          ${upcoming.length ? `<div class="sign"><h3>Coming up</h3><ul>${upcoming.map((e) => `<li><a href="#/events">${esc(e.name)}</a> <span class="muted">${e.status === "ongoing" ? "now on" : shortDate(e.start)}</span></li>`).join("")}</ul></div>` : ""}
      </div>
      <h2>This week</h2><p class="lede">${weekLabel(D.meta.current_week)}. Updated ${new Date(D.meta.generated_at).toLocaleString()}.</p>
      ${weekStats()}
      <div class="cols-2">
        <div><h3>Biggest Season SP gains</h3>${seasonGains(show)}</div>
        <div><h3>Longest active streaks</h3>${miniList(current().filter((p) => p.streak > 1).sort((a, b) => b.streak - a.streak).slice(0, 5), (p) => `${p.streak} weeks`)}</div>
      </div>
      <h2>Clan activity</h2><p class="lede">Share of members who played each week.</p><div id="act"></div>
      ${closed.length ? `<h2>Past seasons</h2><div class="cols-3">${closed.map((c) => `<div class="panel"><h3>${esc(c.name)}</h3><p class="muted" style="margin:0 0 8px">${shortDate(c.start_date)} – ${fmtDate(c.end_date)}</p><ol style="margin:0;padding-left:20px">${c.standings.slice(0, 3).map((t) => `<li>${plink(t.name)} <span class="muted">${sp(t.sp)}</span></li>`).join("")}</ol></div>`).join("")}</div>` : ""}`;
    if (show) {
      $("#race").appendChild(roadRace(show));
      $("#bump").appendChild(bumpChart(show));
    }
    const weeks = D.weeks.slice(-20);
    $("#act").appendChild(barChart(weeks.map((w) => ({ x: w.week, y: w.rate, w })), { yFmt: (v) => Math.round(v) + "%", xFmt: (p) => weekShort(p.x), label: (p) => `<b>${weekLabel(p.x)}</b><br>${p.w.active} of ${p.w.members} active (${p.y}%)` }));
  }

  function weekStats() {
    const w = D.weeks[D.weeks.length - 1] || {};
    const c = current();
    const perfect = c.filter((p) => p.activity_code === "perfect").length;
    return `<div class="stats">
      <div class="stat"><b>${c.length}</b><span>members</span></div>
      <div class="stat"><b>${w.rate ?? 0}%</b><span>active this week</span></div>
      <div class="stat"><b>${perfect}</b><span>perfect last 4 weeks</span></div>
      <div class="stat"><b>${big(w.tpk)}</b><span>clan kills</span></div>
      <div class="stat"><b>${big(w.tl)}</b><span>clan loots</span></div>
      <div class="stat"><b>${big(w.ts)}</b><span>clan XP</span></div></div>`;
  }
  // this week's Season SP gain (this week's Season SP minus last week's), so all-time stats never inflate it
  const seasonGains = (season) => {
    const t = season && season.trail, n = t ? t.weeks.length : 0;
    if (!n) return `<p class="muted">Nothing yet this week.</p>`;
    const gains = t.rows.map((r) => ({ p: byName(r.name), g: (r.sp[n - 1] || 0) - (n > 1 ? r.sp[n - 2] || 0 : 0) }))
      .filter((x) => x.p && x.p.current && x.g > 0).sort((a, b) => b.g - a.g).slice(0, 5);
    const map = new Map(gains.map((x) => [x.p.name, x.g]));
    return miniList(gains.map((x) => x.p), (p) => `<span class="up">${signed(map.get(p.name), 2)}</span>`);
  };
  // ── seasonal weather on the Season page: snow, petals, sun, leaves ──
  const SEASON_KEYS = ["winter", "spring", "summer", "autumn"];
  function seasonKey(season) {
    const forced = new URLSearchParams(location.search).get("theme");
    if (SEASON_KEYS.includes(forced)) return forced;
    const first = ((season && season.name) || "").split(" ")[0].toLowerCase();
    if (SEASON_KEYS.includes(first)) return first;
    const m = new Date().getUTCMonth();               // fallback by calendar
    return m === 11 || m < 2 ? "winter" : m < 5 ? "spring" : m < 8 ? "summer" : "autumn";
  }
  const SEASON_ART = {
    winter: `<svg viewBox="0 0 100 120"><path d="M30 52 L10 36 M14 39 L8 40 M70 52 L90 36 M86 39 L92 40" stroke="#9eabc6" stroke-width="3" stroke-linecap="round" fill="none"/><circle cx="50" cy="92" r="26" fill="#edf0f7"/><circle cx="50" cy="55" r="19" fill="#edf0f7"/><circle cx="50" cy="27" r="13" fill="#edf0f7"/><rect x="39" y="2" width="22" height="14" rx="1.5" fill="#2a3352"/><rect x="34" y="14" width="32" height="4" rx="2" fill="#2a3352"/><rect x="39" y="11" width="22" height="3" fill="#ef7462"/><circle cx="45" cy="25" r="1.9" fill="#1a1f33"/><circle cx="55" cy="25" r="1.9" fill="#1a1f33"/><path d="M50 29 L65 32 L50 33Z" fill="#ef7462"/><path d="M34 39 Q50 45 66 39 L66 44 Q50 50 34 44Z" fill="#f2c26b"/><path d="M57 43 L63 62 L57 62 L53 45Z" fill="#f2c26b"/><circle cx="50" cy="55" r="2" fill="#1a1f33"/><circle cx="50" cy="64" r="2" fill="#1a1f33"/><circle cx="50" cy="85" r="2.2" fill="#1a1f33"/></svg>`,
    spring: `<svg viewBox="0 0 100 120"><path d="M50 62 Q47 90 52 118" stroke="#7fcf9f" stroke-width="4" fill="none"/><path d="M51 96 Q66 82 78 88 Q65 101 51 99Z" fill="#7fcf9f"/><path d="M49 84 Q35 74 25 79 Q35 90 49 87Z" fill="#7fcf9f"/><g fill="#f4a6c1">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="50" cy="29" rx="11" ry="17" transform="rotate(${a} 50 47)"/>`).join("")}</g><g fill="#f9d3e0">${[36, 108, 180, 252, 324].map((a) => `<ellipse cx="50" cy="35" rx="5" ry="9" transform="rotate(${a} 50 47)"/>`).join("")}</g><circle cx="50" cy="47" r="8" fill="#f2c26b"/></svg>`,
    summer: `<svg viewBox="0 0 100 120"><g class="sun-rays" stroke="#f2c26b" stroke-width="4" stroke-linecap="round">${Array.from({ length: 12 }, (_, i) => `<line x1="50" y1="8" x2="50" y2="17" transform="rotate(${i * 30} 50 48)"/>`).join("")}</g><circle cx="50" cy="48" r="22" fill="#f2c26b"/><circle cx="50" cy="48" r="15" fill="#f7dca4"/><path d="M0 120 Q28 92 58 104 Q80 112 100 98 L100 120Z" fill="#e3c08a"/><path d="M0 110 Q20 104 40 112" stroke="#c9a06a" stroke-width="2" fill="none"/></svg>`,
    autumn: `<svg viewBox="0 0 100 120"><g transform="rotate(-28 50 60)"><path d="M50 14 C68 32 76 54 62 78 C57 86 53 90 50 94 C47 90 43 86 38 78 C24 54 32 32 50 14Z" fill="#d9483b" transform="translate(-18 8) scale(.8)"/></g><path d="M50 6 C72 28 82 56 64 84 C58 92 54 96 50 100 C46 96 42 92 36 84 C18 56 28 28 50 6Z" fill="#e8743a"/><path d="M50 16 L50 118" stroke="#8a3b1c" stroke-width="3" stroke-linecap="round"/><path d="M50 40 L64 30 M50 56 L68 46 M50 72 L64 64 M50 40 L36 30 M50 56 L32 46 M50 72 L36 64" stroke="#8a3b1c" stroke-width="2" stroke-linecap="round"/></svg>`,
  };
  function seasonSky(key) {
    // fixed pseudo-random layout, so the page looks the same on every load
    let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const count = key === "summer" ? 18 : 30;
    const bits = Array.from({ length: count }, () => {
      const x = (rnd() * 100).toFixed(1), d = (9 + rnd() * 10).toFixed(1), dl = (-rnd() * 20).toFixed(1);
      const s = key === "winter" ? 3 + rnd() * 5 : key === "summer" ? 2 + rnd() * 4 : 9 + rnd() * 8;
      const sw = ((rnd() - 0.5) * 120).toFixed(0), rot = ((rnd() - 0.5) * 720).toFixed(0), c = Math.floor(rnd() * 3);
      return `<i class="c${c}" style="--x:${x}%;--d:${d}s;--dl:${dl}s;--s:${s.toFixed(1)}px;--sw:${sw}px;--rot:${rot}deg"></i>`;
    }).join("");
    return `<div class="sky" aria-hidden="true">${bits}</div>`;
  }

  const miniList = (ps, right) => ps.length ? `<table><tbody>${ps.map((p) => `<tr><td><div class="who">${who(p.name)} ${chip(p.rank, p.stars)}</div></td><td class="r">${right(p)}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">Nothing yet this week.</p>`;

  // roster
  const rosterState = { show: "current", sort: "sp", dir: -1, q: "" };
  function viewRoster() {
    main.innerHTML = `<h2 style="margin-top:36px">Roster</h2><p class="lede">Lifetime SP decides your rank and never goes down. Season SP is the race for this season's prizes. Click a name for the full record.</p>
      <div class="controls"><div class="seg" role="group" aria-label="Which members">
        <button data-show="current">In the clan</button><button data-show="former">Former members</button></div>
        <label class="sr-only" for="rq">Filter by name</label><input class="input" id="rq" type="search" placeholder="Filter by name" value="${esc(rosterState.q)}"></div>
      <div class="table-wrap"><table><thead><tr>
        <th>#</th><th><button data-sort="name">Member</button></th><th>Rank</th><th class="r"><button data-sort="sp">Lifetime SP</button></th>
        <th class="r"><button data-sort="sp_change">This week</button></th><th class="hide-sm">To next rank</th>
        <th class="r"><button data-sort="season">Season</button></th><th class="r"><button data-sort="streak">Streak</button></th>
        <th class="hide-sm">Last 12 weeks</th><th class="hide-sm">Status</th></tr></thead><tbody id="rb"></tbody></table></div>`;
    main.querySelectorAll("[data-show]").forEach((b) => b.addEventListener("click", () => { rosterState.show = b.dataset.show; drawRoster(); }));
    main.querySelectorAll("[data-sort]").forEach((b) => b.addEventListener("click", () => {
      rosterState.dir = rosterState.sort === b.dataset.sort ? -rosterState.dir : b.dataset.sort === "name" ? 1 : -1; rosterState.sort = b.dataset.sort; drawRoster();
    }));
    $("#rq").addEventListener("input", (e) => { rosterState.q = e.target.value; drawRoster(); });
    drawRoster();
  }
  function drawRoster() {
    main.querySelectorAll("[data-show]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.show === rosterState.show));
    main.querySelectorAll("[data-sort]").forEach((b) => b.dataset.sort === rosterState.sort ? b.setAttribute("aria-sort", rosterState.dir > 0 ? "ascending" : "descending") : b.removeAttribute("aria-sort"));
    const key = { sp: (p) => p.sp, sp_change: (p) => p.sp_change, streak: (p) => p.streak, name: (p) => p.name.toLowerCase(), season: (p) => (p.season ? p.season.sp : -1) }[rosterState.sort];
    const q = rosterState.q.toLowerCase();
    const list = D.players.filter((p) => (rosterState.show === "current" ? p.current : !p.current) && p.name.toLowerCase().includes(q))
      .sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * rosterState.dir);
    $("#rb").innerHTML = list.map((p, i) => { const mt = p.medals && p.medals.medallion.best; return `<tr class="${tintRow(mt).trim()}"><td class="muted">${i + 1}</td><td><div class="who">${rowSparkles(mt)}${who(p.name)}${mt ? " " + medallion(mt, "s", `Best ever: ${mt} Medallion${medalWeekOf(p, mt)}`) : ""}</div></td><td>${chip(p.rank, p.stars)}</td>
      <td class="r"><b>${sp(p.sp)}</b></td><td class="r ${p.sp_change > 0 ? "up" : ""}">${p.current ? signed(p.sp_change, 2) : "—"}</td>
      <td class="hide-sm">${p.progress != null ? `<div class="bar" title="${pct(p.progress)}% to ${esc(p.next)}"><div style="width:${pct(p.progress)}%"></div></div>` : `<span class="muted">—</span>`}</td>
      <td class="r">${p.season ? (p.season.weeks ? "#" + p.season.place : "—") : "—"}</td><td class="r">${p.streak}</td>
      <td class="hide-sm">${dots(p.recent)}</td><td class="hide-sm">${p.current ? statusLabel(p) : `<span class="muted">Left ${p.left ? fmtDate(p.left) : weekLabel(p.last_week)}</span>`}</td></tr>`; }).join("")
      || `<tr><td colspan="10" class="muted">No members match “${esc(rosterState.q)}”.</td></tr>`;
  }

  // player
  function viewPlayer(name) {
    const p = byName(name);
    if (!p) { main.innerHTML = `<h2 style="margin-top:36px">No member called “${esc(name)}”</h2><p class="lede">Check the spelling, or find them on the <a href="#/roster">roster</a>.</p>`; return; }
    const s = activeSeason();
    const parts = [{ k: "All-time stats", v: p.breakdown.alltime, c: SERIES[0] }, { k: "Weekly play", v: p.breakdown.clan, c: SERIES[1] },
      { k: "Events", v: p.breakdown.events, c: SERIES[2] }, { k: "Global boards", v: p.breakdown.leaderboard, c: SERIES[3] },
      { k: "Medals", v: p.breakdown.medals || 0, c: SERIES[4] }];
    const m = p.medals, mc = m.medallion.counts || {};
    const medalTiles = `<div class="p-mdls">${TIERS.map((t) => `<div class="p-mdl${mc[t] ? "" : " none"}">${mc[t] ? medallion(t, "m") : `<span class="mdl mdl-m m-${t}" aria-hidden="true"></span>`}<b>${t}</b><small>${mc[t] ? "×" + mc[t] : "not yet"}</small></div>`).join("")}</div>`
      + (m.event_wins || m.special.length ? `<ul class="p-honours">${m.event_wins ? `<li>🏆 Event winner <span class="muted">×${m.event_wins}</span></li>` : ""}${m.special.map((x) => `<li>${esc(x.icon)} ${esc(x.title)} <span class="muted">${esc(x.reason || "")}</span></li>`).join("")}</ul>` : "");
    const heatAll = p.history.map((h) => h[5]);
    main.innerHTML = `<section class="p-head">
        <div><h1 class="p-name">${esc(p.name)}</h1>
          <div class="p-sub">${chip(p.rank, p.stars)}<span>Level ${p.level}</span>${p.game_rank ? `<span>In-game rank: ${esc(p.game_rank)}</span>` : ""}
          <span>${p.current ? "Member since " + fmtDate(p.joined) : "Former member"}</span>${p.current ? statusLabel(p) : ""}</div></div>
        <div class="p-sp"><b>${sp(p.sp)}</b><span>Lifetime SP <span class="${p.sp_change > 0 ? "up" : ""}">${signed(p.sp_change, 2)} this week</span></span></div>
      </section>
      ${p.next ? `<div class="p-next"><div class="bar" role="progressbar" aria-valuenow="${pct(p.progress)}" aria-valuemin="0" aria-valuemax="100" aria-label="Progress to ${esc(p.next)}"><div style="width:${pct(p.progress)}%"></div></div>
        <p>${sp(Math.max(0, p.next_sp - p.sp))} SP to <b>${esc(p.next)}</b> (${p.next_sp} SP)</p></div>` : ""}
      <div class="stats">
        <div class="stat"><b>${p.season && p.season.weeks ? "#" + p.season.place : "—"}</b><span>${esc(s ? s.name : "Season")} place</span></div>
        <div class="stat"><b>${p.season ? sp(p.season.sp) : "0.0"}</b><span>Season SP</span></div>
        <div class="stat"><b>${p.streak}</b><span>week streak (best ${p.best_streak})</span></div>
        <div class="stat"><b>${big(p.week.ts)}</b><span>XP this week${p.week.ts && p.week.clan_ranks[0] ? `, #${p.week.clan_ranks[0]} in clan` : ""}</span></div>
        <div class="stat"><b>${big(p.week.tpk)}</b><span>kills this week${p.week.tpk && p.week.clan_ranks[1] ? `, #${p.week.clan_ranks[1]}` : ""}</span></div>
        <div class="stat"><b>${big(p.week.tl)}</b><span>loots this week${p.week.tl && p.week.clan_ranks[2] ? `, #${p.week.clan_ranks[2]}` : ""}</span></div>
      </div>
      <div class="cols"><div>
        <h2 style="margin-top:24px">Lifetime SP</h2><p class="lede">One point per game week since joining.</p><div id="spc"></div>
        <h2>Weekly output</h2><div class="controls"><div class="seg" role="group" aria-label="Stat"><button data-k="4" aria-pressed="true">Loots</button><button data-k="3">Kills</button><button data-k="2">XP</button></div></div><div id="wkc"></div>
      </div><aside>
        <h2 style="margin-top:24px">Where the SP comes from</h2>${compose(parts)}
        <p class="muted" style="font-size:14px">Weekly play earns ${p.multiplier}× while all-time SP is ${p.multiplier > 1 ? "low" : "high"}. <a href="#/rules">How it's calculated</a></p>
        ${p.season ? `<h3 style="margin-top:28px">This season</h3>${compose([{ k: "Weekly play", v: p.season.clan, c: SERIES[1] }, { k: "Events", v: p.season.events, c: SERIES[2] }, { k: "Global boards", v: p.season.lb, c: SERIES[3] }, { k: "Medals", v: p.season.medals || 0, c: SERIES[4] }, { k: "Activity bonus", v: p.season.bonus, c: SERIES[0] }])}` : ""}
        <h3 style="margin-top:28px">Best single weeks</h3>
        <table><tbody><tr><td>Loots</td><td class="r">${big(p.bests.tl)}</td></tr><tr><td>Kills</td><td class="r">${big(p.bests.tpk)}</td></tr><tr><td>XP</td><td class="r">${big(p.bests.ts)}</td></tr></tbody></table>
        <h3 style="margin-top:28px">Medallions</h3>${medalTiles}
        <h3 style="margin-top:28px">Activity</h3><p class="muted" style="font-size:14px;margin:0 0 8px">Every game week since ${esc(weekLabel(p.first_week))}. Green is active, red is a missed week.</p>
        <div class="heat-cells" style="max-width:100%">${heatAll.map((a, i) => `<i class="${a ? "on" : "off"}" title="${esc(weekLabel(p.history[i][0]))}: ${a ? "active" : "missed"}"></i>`).join("")}</div>
      </aside></div>
      <h2>Milestones</h2><ul class="timeline">${p.milestones.slice().reverse().map((x) => `<li class="k-${esc(x.kind)}"><small>${esc(weekShort(x.week))} ${esc((x.week || "").slice(0, 4))}</small>${esc(x.text)}</li>`).join("")}</ul>`;
    $("#spc").appendChild(lineChart(p.history.map((h) => ({ x: h[0], y: h[1], h })), { xFmt: (q) => weekShort(q.x), yFmt: (v) => Math.round(v), label: (q) => `<b>${weekLabel(q.x)}</b><br>${sp(q.y)} SP (${signed(q.h[7], 2)})<br>${esc(q.h[6])}` }));
    const drawWk = (k) => { const box = $("#wkc"); box.innerHTML = ""; const names = { 2: "XP", 3: "kills", 4: "loots" };
      box.appendChild(barChart(p.history.slice(-20).map((h) => ({ x: h[0], y: h[k] })), { yFmt: (v) => big(Math.round(v)), xFmt: (q) => weekShort(q.x), label: (q) => `<b>${weekLabel(q.x)}</b><br>${big(q.y)} ${names[k]}` })); };
    main.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => { main.querySelectorAll("[data-k]").forEach((x) => x.setAttribute("aria-pressed", x === b)); drawWk(+b.dataset.k); }));
    drawWk(4);
  }

  // events
  let evFilter = "all";
  function viewEvents() {
    const live = D.events.filter((e) => (e.status === "ongoing" || e.status === "upcoming") && !(D.runs && D.runs.current && D.runs.current.id === e.id)).sort((a, b) => (a.start || "").localeCompare(b.start || ""));
    const done = D.events.filter((e) => e.status === "completed");
    const totals = done.reduce((t, e) => { e.rewards.forEach((r) => { t.sp += r.sp; t.cash += r.cash; }); return t; }, { sp: 0, cash: 0 });
    const run = D.runs && D.runs.current, nextRun = D.runs && D.runs.next;
    const runBox = run ? (() => {
      const top = run.tiers[0][0];
      const fmtV = (v) => run.stat === "ts" ? big(v) : v.toLocaleString("en-US");
      const rows = run.standings.slice(0, 12).map((s) => `<tr><td><div class="who">${who(s.name)}</div></td>
        <td style="width:45%"><div class="bar" title="${fmtV(s.value)} ${run.unit}"><div style="width:${Math.min(100, (100 * s.value) / top)}%;background:${s.sp ? "var(--hazard)" : "var(--chalk)"}"></div></div></td>
        <td class="r">${fmtV(s.value)} ${run.unit}</td><td class="r">${s.sp ? `<b>+${s.sp} SP</b>` : ""}${(() => { const up = run.tiers.slice().reverse().find(([t]) => s.value < t);
          return up ? ` <span class="muted">${s.sp ? "· " : ""}${fmtV(up[0] - s.value)} to ${up[1]} SP</span>` : ""; })()}</td></tr>`).join("");
      return `<section class="sign" style="margin-top:28px;border-color:var(--hazard)"><h3>This week's run: ${esc(run.name)}</h3>
        <p class="muted" style="margin:0 0 6px">${fmtDate(run.starts.slice(0, 10))} 12:00 UTC to ${fmtDate(run.ends.slice(0, 10))} 12:00 UTC. ${esc(run.rule)}</p>
        ${rows ? `<table><tbody>${rows}</tbody></table>` : `<p>Nobody has started yet. The first numbers appear within 30 minutes of playing.</p>`}
        ${nextRun ? `<p class="muted" style="margin:10px 0 0">Next week: <b>${esc(nextRun.name)}</b>.</p>` : ""}</section>`;
    })() : "";
    const clanBox = clanStanding(run && run.stat);
    main.innerHTML = `<h2 style="margin-top:36px">Events</h2><p class="lede">Weekly runs are scored automatically; officers post clan events. Prizes add SP to both Lifetime and Season SP.</p>
      ${clanBox}${runBox}
      <div class="stats"><div class="stat"><b>${done.filter((e) => !e.weekly_run).length}</b><span>clan events held</span></div>
        <div class="stat"><b>${done.filter((e) => e.weekly_run).length}</b><span>weekly runs</span></div>
        <div class="stat"><b>${sp(totals.sp, 0)}</b><span>SP handed out</span></div><div class="stat"><b>${big(totals.cash)}</b><span>cash handed out</span></div></div>
      ${live.length ? `<h2>Now and next</h2><div class="ev-live">${live.map(evCard).join("")}</div>` : `<div class="empty-season" style="margin-top:28px"><p><b>No events planned right now.</b></p><p class="muted">Officers can post one in Discord with <code>/event create</code>.</p></div>`}
      <h2>History</h2><div class="controls"><div class="seg" role="group" aria-label="Show"><button data-f="all">Everything</button><button data-f="ev">Clan events</button><button data-f="run">Weekly runs</button></div></div>
      <div class="ev-list" id="evl"></div>`;
    const draw = () => {
      main.querySelectorAll("[data-f]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.f === evFilter));
      const list = done.filter((e) => evFilter === "all" || (evFilter === "run") === e.weekly_run);
      $("#evl").innerHTML = list.map((e) => `<details class="ev-row"><summary><span class="e-date muted">${fmtDate(e.start)}</span><span class="e-emoji" aria-hidden="true">${e.emoji}</span>
        <span class="e-name">${esc(e.name)}<small>${esc(e.type)}</small></span><span class="muted">${e.rewards.length ? e.rewards.length + " rewarded" : "no rewards"}</span></summary>
        <div class="ev-detail">${e.description ? `<p style="margin-top:0;max-width:70ch">${esc(e.description)}</p>` : ""}${rewardsTable(e)}</div></details>`).join("") || `<p class="muted">Nothing here yet.</p>`;
    };
    main.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { evFilter = b.dataset.f; draw(); }));
    draw();
  }
  // DF's weekly clan rankings: #1, the clans around APEX, and what it takes to move up
  const clanFmt = (s, v) => v == null ? "" : s === "ts" ? big(v) : Number(v).toLocaleString("en-US");
  function clanStanding(runStat) {
    const cb = D.clan_board;
    if (!cb || !cb.boards) return "";
    const card = (s) => {
      const b = cb.boards[s];
      if (!b) return "";
      const hot = s === runStat;
      const rows = b.rows.map((r) => r.gap ? `<li class="cl-gap" aria-label="clans in between"><span></span><span></span><span></span></li>`
        : `<li class="${r.me ? "me" : ""}"><span>${r.rank ? "#" + r.rank : "–"}</span><span class="cl-n">${esc(r.name)}<i class="cl-bar" style="width:${r.value && b.top ? Math.max(1, (100 * r.value) / b.top) : 0}%"></i></span><span class="cl-v">${clanFmt(s, r.value)}</span></li>`).join("");
      const n = b.note, note = !n ? "" : n.kind === "pass" ? `${clanFmt(s, n.amount)} ${b.unit} to pass #${n.rank}`
        : n.kind === "lead" ? `Lead over #2: ${clanFmt(s, n.amount)} ${b.unit}` : `More than ${clanFmt(s, n.amount)} ${b.unit} to enter the top 100`;
      return `<div class="cl-card${hot ? " hot" : ""}"><div class="cl-head"><b>${esc(b.name)}</b>${hot ? `<span class="cl-tag">This week's run</span>` : ""}</div>
        <div class="cl-big">${b.rank ? "#" + b.rank : "Not ranked"}</div><ol class="cl-list">${rows}</ol>${note ? `<p class="cl-note">↑ ${note}</p>` : ""}</div>`;
    };
    return `<section style="margin-top:28px"><h3>Clan standing this week</h3><p class="muted" style="margin:0 0 12px">DF's top 100 clans. Only compete members count.</p>
      <div class="cl-grid">${["ts", "loots", "tpk"].map(card).join("")}</div></section>`;
  }
  const evCard = (e) => `<article class="ev-card ${e.status}">${e.image ? `<img src="${esc(e.image)}" alt="" loading="lazy">` : ""}<div class="body">
      <span class="ev-badge ${e.status}">${e.status === "ongoing" ? "On now" : "Upcoming"}</span>
      <h3 style="margin-top:10px">${e.emoji} ${esc(e.name)}</h3><p class="ev-when">${fmtDate(e.start)}${e.end && e.end !== e.start ? " – " + fmtDate(e.end) : ""} · ${esc(e.type)}</p>
      ${e.description ? `<p style="margin:0">${esc(e.description)}</p>` : ""}${e.rewards.length ? rewardsTable(e) : ""}</div></article>`;
  const rewardsTable = (e) => e.rewards.length ? `<table><thead><tr><th>Member</th><th class="r">SP</th><th class="r">Cash</th><th class="hide-sm">Note</th></tr></thead><tbody>${e.rewards.map((r) =>
    `<tr><td>${plink(r.name)}${r.role !== "winner" ? ` <span class="muted">(${esc(r.role)})</span>` : ""}</td><td class="r">${r.sp ? sp(r.sp, 0) : "—"}</td><td class="r">${r.cash ? big(r.cash) : "—"}</td><td class="hide-sm muted">${esc(r.notes)}</td></tr>`).join("")}</tbody></table>` : "";

  // medals: the Medallion shelf
  function viewMedals() {
    const shelf = D.medal_shelf || [];
    const num = (path, v) => (path === "xp" ? big(v) : Number(v).toLocaleString("en-US"));
    const unit = { xp: "XP", loots: "loots", pvp: "PvP points" };
    const cards = shelf.map((t) => `<div class="shelf-card s-${t.tier}">
        ${medallion(t.tier, "l")}
        <h3>${t.tier}</h3><div class="shelf-sp">+${t.sp} SP</div>
        <ul class="shelf-how"><li><b>${big(t.xp)}</b> XP</li><li><b>${num("loots", t.loots)}</b> loots</li><li><b>${num("pvp", t.pvp)}</b> PvP points</li></ul>
        <div class="shelf-who">${t.holders.length ? t.holders.map((h) => `<span class="shelf-nm">${plink(h.name)}${h.n > 1 ? ` <i>×${h.n}</i>` : ""}</span>`).join("")
          : `<p class="muted">Nobody yet</p>${t.closest ? `<p class="shelf-close">Closest: ${plink(t.closest.name)}, ${num(t.closest.path, t.closest.value)} ${unit[t.closest.path]}</p>` : ""}`}</div>
      </div>`).join("");
    const winners = D.players.filter((p) => p.current && p.medals.event_wins).sort((a, b) => b.medals.event_wins - a.medals.event_wins);
    const specials = D.players.flatMap((p) => p.medals.special.map((x) => ({ ...x, name: p.name })));
    main.innerHTML = `<h2 style="margin-top:36px">Medallions</h2>
      <p class="lede">Have a huge week: reach <b>any one</b> of a tier's three numbers in a single game week to earn that Medallion. You get one per week, your highest tier, and its SP counts in both your season and lifetime totals once the week ends.</p>
      <div class="shelf">${cards}</div>
      <p class="muted" style="font-size:14px">Names show every current member who has earned the tier, with ×N for repeat weeks.</p>
      <section><h2>Event winners</h2>${winners.length ? `<p>${winners.map((p) => `${plink(p.name)} <span class="muted">×${p.medals.event_wins}</span>`).join(", ")}</p>` : `<p class="muted">No event wins yet.</p>`}</section>
      <section><h2>Season and special awards</h2>${specials.length ? `<ul class="p-honours">${specials.map((x) => `<li>${esc(x.icon)} <b>${esc(x.title)}</b> ${plink(x.name)} <span class="muted">${esc(x.reason || "")}</span></li>`).join("")}</ul>` : `<p class="muted">None awarded yet.</p>`}</section>`;
  }

  // guides: written by members, checked by an Apex Officer; each has its own page under guides/<slug>/
  const EYE = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const THUMB = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11v9H4v-9h3zm0 0 4-8c1.7 0 3 1.3 3 3v3h5a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7"/></svg>`;
  function viewGuides() {
    const list = D.guides || [];
    const pinned = list.filter((g) => g.pinned), rest = list.filter((g) => !g.pinned);
    const row = (g) => `<li class="gl-item${g.pinned ? " gl-pin" : ""}" data-gid="${g.id}">
        ${g.pinned ? `<span class="gl-flag">Pinned</span>` : ""}
        <h3><a href="guides/${encodeURIComponent(g.slug)}/">${esc(g.title)}</a></h3>
        ${g.summary ? `<p class="gl-sum">${esc(g.summary)}</p>` : ""}
        <p class="gl-meta"><span>by ${byName(g.author) ? plink(g.author) : `<b>${esc(g.author)}</b>`}</span><span>${esc(fmtDate(g.published))}</span>
          <span class="gl-n" title="Views">${EYE}<b class="gv">${g.views.toLocaleString("en-US")}</b><span class="sr-only"> views</span></span>
          <span class="gl-n" title="Found it helpful">${THUMB}<b class="gh">${g.helpful}</b><span class="sr-only"> found it helpful</span></span></p></li>`;
    main.innerHTML = `<h2 style="margin-top:36px">Guides</h2>
      <p class="lede">Written by APEX members and checked by an Apex Officer. Every guide has its own link, so share the ones that helped you.</p>
      ${D.member_url ? `<p><a class="btn-ghost" href="${esc(D.member_url)}#guides">Write a guide</a> <span class="muted" style="margin-left:8px">APEX members, log in with Discord</span></p>` : ""}
      ${list.length ? `${pinned.length ? `<ul class="gl gl-pinned">${pinned.map(row).join("")}</ul>` : ""}
        ${rest.length ? `${pinned.length ? `<h3 class="gl-h">More guides</h3>` : ""}<ul class="gl">${rest.map(row).join("")}</ul>` : ""}`
        : `<div class="empty-season" style="margin-top:28px"><p><b>No guides yet.</b></p><p class="muted">Be the first: write one from the members' page.</p></div>`}`;
    // fresher counts straight from the members' server; the numbers above are from the last website update
    if (D.member_url && list.length) fetch(`${D.member_url.replace(/\/$/, "")}/pub/guides/stats?ids=${list.map((g) => g.id).join(",")}`)
      .then((r) => (r.ok ? r.json() : {})).then((st) => {
        main.querySelectorAll("[data-gid]").forEach((li) => { const x = st[li.dataset.gid]; if (!x) return;
          li.querySelector(".gv").textContent = Number(x.views).toLocaleString("en-US"); li.querySelector(".gh").textContent = x.helpful; });
      }).catch(() => {});
  }

  // records
  function viewRecords() {
    const names = D.rules.stat_names, X = D.record_extra || {};
    const units = { tl: "loots", tpk: "kills", ts: "XP" };
    const card = (k) => {
      const rows = D.records[k] || [], top = rows[0], extra = X[k] || {};
      if (!top) return `<div class="rec"><h3>${esc(names[k])}</h3><p class="muted">No record yet.</p></div>`;
      const second = rows[1];
      const now = extra.this_week;
      const pctNow = now ? Math.min(100, (100 * now.value) / top.value) : 0;
      return `<section class="rec"><h3>${esc(names[k])}</h3>
        <div class="crown"><span class="crown-label">Record holder</span>
          <b class="crown-name">${plink(top.name)}</b>
          <span class="crown-value">${big(top.value)} <small>${units[k]}</small></span>
          <span class="muted">${esc(weekLabel(top.week))}</span></div>
        ${second ? `<p class="chase">Closest challenger: ${plink(second.name)} with ${big(second.value)}, ${big(top.value - second.value)} short.</p>` : ""}
        ${now ? `<div class="now"><span>Best this week: ${plink(now.name)} ${big(now.value)}${now.value >= top.value ? " · <b>record set this week</b>" : ` · ${Math.round(pctNow)}% of the record`}</span>
          <div class="bar"><div style="width:${pctNow}%;background:var(--hazard)"></div></div></div>` : ""}
        <ol class="rest" start="2">${rows.slice(1).map((r) => `<li><span>${plink(r.name)} <small class="muted">${esc(weekShort(r.week))} ${esc(r.week.slice(0, 4))}</small></span><span>${big(r.value)}</span></li>`).join("")}</ol></section>`;
    };
    const s = activeSeason();
    const seasonBest = (k) => { const l = (X[k] || {}).season || []; return `<div><h3>${esc(names[k])}</h3>${l.length ? `<ol class="rest">${l.map((r) => `<li><span>${plink(r.name)} <small class="muted">${esc(weekShort(r.week))}</small></span><span>${big(r.value)}</span></li>`).join("")}</ol>` : `<p class="muted">No weeks played yet.</p>`}</div>`; };
    main.innerHTML = `<h2 style="margin-top:36px">Records</h2><p class="lede">The biggest single game weeks in APEX history. Beat one and Discord hears about it.</p>
      <div class="cols-3">${["tl", "tpk", "ts"].map(card).join("")}</div>
      ${s ? `<h2>${esc(s.name)} bests</h2><p class="lede">The best weeks this season: a #1 anyone can still take.</p><div class="cols-3">${["tl", "tpk", "ts"].map(seasonBest).join("")}</div>` : ""}
      <h2>Clan records</h2><p class="lede">APEX's best finishes in DF's weekly clan rankings.</p>
      <div class="cols-3">${["ts", "loots", "tpk"].map((k) => { const l = (D.clan_records || {})[k] || [];
        return `<div><h3>${{ ts: "Weekly TS", loots: "Weekly Loots", tpk: "Weekly TPK" }[k]}</h3>${l.length ? `<ol class="cl-rec">${l.map((r) =>
          `<li><b>#${r.rank}</b><span class="muted">${esc(weekLabel(r.week))}</span><span class="cl-v">${clanFmt(k, r.value)}</span></li>`).join("")}</ol>` : `<p class="muted">The first record is set when this week ends.</p>`}</div>`; }).join("")}</div>
      <h2>Season champions</h2>${D.champions && D.champions.length ? (() => {
        const titles = {}; D.champions.forEach((c) => { titles[c.name] = (titles[c.name] || 0) + 1; });
        return `<div class="table-wrap"><table><thead><tr><th>Season</th><th>Champion</th><th>Rank then</th><th class="r">Season SP</th><th class="r">Titles</th></tr></thead><tbody>${D.champions.map((c) =>
          `<tr><td>${esc(c.season)}</td><td><div class="who">🏆 ${plink(c.name)}</div></td><td>${c.rank ? chip(c.rank, c.stars) : ""}</td><td class="r">${sp(c.sp)}</td><td class="r">${titles[c.name]}</td></tr>`).join("")}</tbody></table></div>`;
      })() : `<p class="muted">The first champion is crowned when this season ends.</p>`}
      <h2>Clan totals by week</h2><div class="controls"><div class="seg" role="group" aria-label="Stat"><button data-k="tl" aria-pressed="true">Loots</button><button data-k="tpk">Kills</button><button data-k="ts">XP</button></div></div><div id="ct"></div>`;
    const draw = (k) => { const box = $("#ct"); box.innerHTML = ""; box.appendChild(barChart(D.weeks.map((w) => ({ x: w.week, y: w[k], w })), { yFmt: (v) => big(Math.round(v)), xFmt: (q) => weekShort(q.x), label: (q) => `<b>${weekLabel(q.x)}</b><br>${big(q.y)} from ${q.w.members} members` })); };
    main.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => { main.querySelectorAll("[data-k]").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw(b.dataset.k); }));
    draw("tl");
  }

  // armory & loans (public; requests happen on the members' page, logged in with Discord)
  const armState = { use: "all", avail: "all", q: "" };
  const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00Z") - new Date(a + "T00:00:00Z")) / 864e5);
  const todayIso = () => new Date().toISOString().slice(0, 10);
  function viewArmory() {
    const A = D.armory, url = D.member_url;
    const out = A.items.filter((i) => i.status !== "available"), late = A.items_out.filter((x) => x.overdue);
    const free = A.items.length - out.length;
    main.innerHTML = `<section class="arm-hero">
        <div><h2 style="margin:36px 0 6px">Armory and loans</h2>
        <p class="lede">Clan gear you can borrow for ${A.item_days} days, and interest-free loans for ${A.loan_days} days. Ask on the members' page; an officer hands it over in-game.</p>
        ${url ? `<p class="arm-cta"><a class="btn-primary" href="${esc(url)}#armory">Borrow an item</a><a class="btn-ghost" href="${esc(url)}#loans">Ask for a loan</a></p>` : ""}</div>
        <div class="arm-stats" aria-label="Armory at a glance">
          <div><b>${A.items.length}</b><span>items</span></div>
          <div><b class="up">${free}</b><span>available</span></div>
          <div><b>${out.length}</b><span>lent out</span></div>
          <div><b class="${late.length ? "down" : ""}">${late.length}</b><span>overdue</span></div>
        </div></section>
      ${late.length ? `<div class="overdue-box"><h3>Overdue</h3><ul>${late.map((x) => `<li><b>${esc(x.item)}</b> with ${plink(x.member)} <span class="down">${daysBetween(x.due, todayIso())} days late</span> <span class="muted">(due ${shortDate(x.due)})</span></li>`).join("")}</ul></div>` : ""}
      <div class="controls"><div class="seg" role="group" aria-label="Availability"><button data-a="all">All</button><button data-a="free">Available</button><button data-a="out">Lent out</button></div>
      <div class="seg" role="group" aria-label="Best for"><button data-u="all">Any use</button>${A.uses.map((u) => `<button data-u="${esc(u)}">${esc(u)}</button>`).join("")}</div>
      <label class="sr-only" for="aq">Search items</label><input id="aq" class="input" type="search" placeholder="Search items" value="${esc(armState.q)}"></div>
      <div id="arm"></div>
      <h2>Loans</h2>
      <div class="cols-2 loans">
        <div>${A.loans.length ? `<div class="table-wrap"><table><thead><tr><th>Member</th><th class="r">Amount</th><th>Status</th></tr></thead><tbody>${A.loans.map((l) =>
          `<tr><td><div class="who">${who(l.member)}</div></td><td class="r">${big(l.amount)}</td><td class="${l.overdue ? "down" : ""}">${l.status === "requested" ? "Waiting for an officer" : l.overdue ? "Overdue since " + shortDate(l.due) : "Due " + shortDate(l.due)}</td></tr>`).join("")}</tbody></table></div>`
          : `<p class="muted" style="margin-top:0">No loans out right now. Interest-free, one at a time, repaid within ${A.loan_days} days.</p>`}</div>
        <div class="limits"><h3>How much you can borrow</h3>
          <div class="limit-grid">${Object.entries(A.limits).filter(([r]) => !["Officer", "Apex Officer", "Axiom"].includes(r)).map(([r, v]) => `<div>${chip(r)}<b>${big(v)}</b></div>`).join("")}</div>
          <p class="muted" style="margin:10px 0 0">Officers and Axiom: up to ${big(A.limits["Apex Officer"] || 0)}.</p></div>
      </div>`;
    main.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => { armState.avail = b.dataset.a; drawArmory(); }));
    main.querySelectorAll("[data-u]").forEach((b) => b.addEventListener("click", () => { armState.use = b.dataset.u; drawArmory(); }));
    $("#aq").addEventListener("input", (e) => { armState.q = e.target.value; drawArmory(); });
    drawArmory();
  }
  function drawArmory() {
    const A = D.armory, url = D.member_url, t = todayIso();
    main.querySelectorAll("[data-a]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.a === armState.avail));
    main.querySelectorAll("[data-u]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.u === armState.use));
    const q = armState.q.toLowerCase();
    const rankAt = (r) => { const k = A.ranks.indexOf(r || "Scout"); return k < 0 ? 0 : k; };
    const list = A.items.filter((i) => (armState.avail === "all" || (armState.avail === "out") === (i.status !== "available"))
      && (armState.use === "all" || i.uses.includes(armState.use)) && i.name.toLowerCase().includes(q))
      .sort((a, b) => rankAt(a.min_rank) - rankAt(b.min_rank) || a.name.localeCompare(b.name));
    const card = (i) => {
      const late = i.status !== "available" && i.due_date && i.due_date < t;
      const state = i.status === "available" ? `<span class="arm-state free">Available</span>`
        : late ? `<span class="arm-state late">Overdue</span>` : `<span class="arm-state out">Lent out</span>`;
      const foot = i.status === "available"
        ? (url ? `<a class="arm-ask" href="${esc(url)}#armory">Request</a>` : "")
        : `<span class="arm-holder">${late ? "Was due " : "Back "}${shortDate(i.due_date)} · ${plink(i.holder)}</span>`;
      const anyRank = !i.min_rank || i.min_rank === "Scout";
      const rank = anyRank ? `<span class="arm-rank any">Any rank</span>`
        : `<span class="arm-rank" style="--rank:${rankColor(i.min_rank)}">${esc(i.min_rank)}+</span>`;
      return `<article class="arm ${i.status === "available" ? "" : "is-out"}" title="${i.donated_by ? "Donated by " + esc(i.donated_by) : ""}">
        <div class="arm-pic">${state}${i.image_url ? `<img src="${esc(i.image_url)}" alt="" loading="lazy" onerror="this.remove()">` : ""}<span class="arm-ph" aria-hidden="true">${esc(i.category[0])}</span></div>
        <div class="arm-body"><b>${esc(i.name)}</b>
          <div class="arm-meta">${rank}${i.uses.map((u) => `<span class="arm-use">${esc(u)}</span>`).join("")}</div>
          <div class="arm-foot">${foot}${i.requests.length ? `<span class="muted">${i.requests.length} waiting</span>` : ""}</div></div></article>`;
    };
    $("#arm").innerHTML = A.categories.map((g) => { const l = list.filter((i) => i.category === g); return l.length
      ? `<h3 class="arm-cat">${g === "Armor" ? "Armour" : esc(g) + "s"} <span class="muted">${l.length}</span></h3><div class="arm-grid">${l.map(card).join("")}</div>` : ""; }).join("")
      || `<p class="muted">${A.items.length ? "No items match these filters." : "The armory is empty. Officers add items on the members' page."}</p>`;
  }

  // rules + simulator
  function viewRules() {
    const R = D.rules, S = R.sp;
    const ladder = R.ranks.map((r) => `<div style="--rank:${r.color}"><b>${esc(r.name)}</b><span>${r.sp} SP</span></div>`).join("");
    main.innerHTML = `<h2 style="margin-top:36px">How Star Points work</h2>
      <p class="lede">Star Points (SP) measure what you've done in Dead Frontier and for APEX. Lifetime SP only goes up and decides your rank. Season SP starts from zero every season, so there's always a race to win.</p>
      <h3>Ranks</h3><div class="ladder">${ladder}</div>
      <p>Officers, Apex Officers and Axiom keep their title whatever their SP. Past ${R.prestige.start} SP you earn a prestige star for every ${R.prestige.step} SP: Apex Templar ★, ★★ and so on.</p>
      <h2>Lifetime SP</h2><p class="lede">Lifetime SP decides your rank. It adds up five things and never goes down.</p>
      <div class="cols-2">
        <div class="formula"><b>All-time stats</b>: up to ${S.level_weight} for your level (level ${S.level_cap} is the maximum), plus up to ${S.alltime_weight} each for all-time TS, kills and loots. Each stat gives half its points at ${big(S.alltime_ts_half)} TS, ${big(S.alltime_tpk_half)} kills and ${big(S.alltime_tl_half)} loots.</div>
        <div class="formula"><b>Weekly play</b>: every week, up to ${S.weekly_weight} each for that week's XP, kills and loots (half at ${big(S.weekly_ts_half)} XP, ${big(S.weekly_tpk_half)} kills, ${big(S.weekly_tl_half)} loots). Newer players earn ${S.clan_multipliers.map(([b, m]) => `${m}× while all-time SP is under ${b}`).join(" and ")}. A week's kills and loots are the rise in your all-time totals, and from 28 Dec 2026 a week's XP is the rise in your Total Exp (before that it was DFProfiler's weekly TS), so compete and non-compete members are counted the same way. The week you join counts from your first reading in the clan.</div>
        <div class="formula"><b>Events</b>: prize SP that officers give out for clan events and weekly runs.</div>
        <div class="formula"><b>Global boards</b>: placing on DFProfiler's weekly global leaderboards earns ${R.leaderboard_sp.map(([r, p]) => `${p} SP for top ${r}`).join(", ")}, paid once the week is over.</div>
        <div class="formula"><b>Medallion</b>: reach any one of a tier's numbers in a single game week: ${(R.medallion || []).map((t) => `${t.tier} ${big(t.xp)} XP, ${t.loots.toLocaleString("en-US")} loots or ${t.pvp.toLocaleString("en-US")} PvP points (+${t.sp} SP)`).join("; ")}. One Medallion per week, the highest tier, paid once the week is over.</div>
      </div>
      <h2>Seasons</h2><p class="lede">Four seasons a year: ${R.season.names.join(", ")}. Each starts on the first Monday after a Dead Frontier event begins, and runs until the next one.</p>
      <div class="cols-2"><div class="formula">Season SP = weekly play + events + global boards earned during the season, plus ${R.season.bonus} for each week you're active. The week you join doesn't count as active.</div>
      <div class="formula">A season ends at the Monday reset after the next DF event begins (officers enter the date), or after ${R.season.max_weeks} weeks if no date is set. The top three win ${R.season.rewards.map(([p, t, a]) => a).join(" / ")} ${esc(R.season.reward_unit)}; the champion also gets a badge and the Season Champion role.</div></div>
      <h3>Activity</h3><p>You count as active in a week when your all-time kills or loots went up. Your status looks at the last 4 weeks: Perfect is 4 of 4, Active is 3 of 4, Spotty is 2 of 4, At Risk is 1 of 4.</p>
      <h2>Simulator</h2><p class="lede">Try a week and see what it would earn.</p>
      <div class="sim"><div>
        <label>Start from<select id="sp-who" class="input"><option value="">A new member</option>${current().map((p) => `<option>${esc(p.name)}</option>`).join("")}</select></label>
        ${slider("sts", "Weekly XP", 0, 5e9, 5e7, 0)}${slider("stpk", "Weekly kills", 0, 60000, 500, 0)}${slider("stl", "Weekly loots", 0, 20000, 100, 0)}
        <label>Best global leaderboard place<select id="slb" class="input"><option value="0">Not on a board</option>${R.leaderboard_sp.map(([r, p]) => `<option value="${p}">Top ${r} (${p} SP)</option>`).join("")}</select></label>
        ${slider("sev", "Event prize SP", 0, 50, 5, 0)}
      </div><div class="sim-out panel" aria-live="polite" id="simout"></div></div>`;
    ["sp-who", "sts", "stpk", "stl", "slb", "sev"].forEach((id) => $("#" + id).addEventListener("input", sim));
    sim();
  }
  const slider = (id, label, min, max, step, val) => `<label for="${id}"><span>${label}<output id="${id}-o">${big(val)}</output></span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
  function sim() {
    const S = D.rules.sp, sat = (v, h, w) => (v ? (w * v) / (v + h) : 0);
    ["sts", "stpk", "stl", "sev"].forEach((id) => ($("#" + id + "-o").textContent = big(+$("#" + id).value)));
    const p = byName($("#sp-who").value);
    const alltime = p ? p.breakdown.alltime : 0;
    const mult = (S.clan_multipliers.find(([b]) => alltime < b) || [0, 1])[1];
    const week = (sat(+$("#sts").value, S.weekly_ts_half, S.weekly_weight) + sat(+$("#stpk").value, S.weekly_tpk_half, S.weekly_weight) + sat(+$("#stl").value, S.weekly_tl_half, S.weekly_weight)) * mult;
    const gain = week + +$("#slb").value + +$("#sev").value;
    const active = +$("#stpk").value > 0 || +$("#stl").value > 0;
    const total = (p ? p.sp : 0) + gain;
    const rank = D.rules.ranks.filter((r) => total >= r.sp).pop();
    $("#simout").innerHTML = `<p class="muted" style="margin:0">This week would earn</p><b>+${sp(gain, 2)}</b><p class="muted" style="margin:4px 0 16px">lifetime SP${mult > 1 ? ` (weekly play at ${mult}×)` : ""}</p>
      <table><tbody><tr><td>Weekly play</td><td class="r">${sp(week, 2)}</td></tr><tr><td>Global boards</td><td class="r">${$("#slb").value}</td></tr><tr><td>Events</td><td class="r">${$("#sev").value}</td></tr>
      <tr><td>Season SP this week</td><td class="r"><b>${sp(gain + (active ? D.rules.season.bonus : 0), 2)}</b></td></tr>
      <tr><td>${p ? "New lifetime total" : "Total"}</td><td class="r"><b>${sp(total)}</b> ${p && p.rank && D.rules.bypass.some((b) => b.name === p.rank) ? chip(p.rank) : rank ? chip(rank.name) : ""}</td></tr></tbody></table>`;
  }

  // ── search box ──────────────────────────────────────────
  function setupFind() {
    const input = $("#find"), list = $("#find-list"); let hl = -1;
    const close = () => { list.classList.remove("open"); input.setAttribute("aria-expanded", "false"); hl = -1; };
    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase(); if (!q) return close();
      const hits = D.players.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8);
      list.innerHTML = hits.map((p) => `<li role="option"><a href="#/p/${encodeURIComponent(p.name)}"><span>${esc(p.name)}</span><small>${p.current ? esc(p.rank) : "former"}</small></a></li>`).join("") || `<li class="muted" style="padding:8px">No match</li>`;
      list.classList.add("open"); input.setAttribute("aria-expanded", "true"); hl = -1;
    });
    input.addEventListener("keydown", (e) => {
      const links = [...list.querySelectorAll("a")]; if (!links.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); hl = (hl + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length; links.forEach((a, i) => a.classList.toggle("hl", i === hl)); }
      if (e.key === "Enter") { e.preventDefault(); (links[hl] || links[0]).click(); }
      if (e.key === "Escape") close();
    });
    list.addEventListener("click", () => { input.value = ""; close(); });
    document.addEventListener("click", (e) => { if (!e.target.closest(".find")) close(); });
  }

  // ── router ──────────────────────────────────────────────
  function route() {
    const h = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
    const [page, ...rest] = h.split("/");
    const views = { "": viewSeason, roster: viewRoster, events: viewEvents, medals: viewMedals, records: viewRecords, armory: viewArmory, guides: viewGuides, rules: viewRules };
    document.querySelectorAll(".nav a").forEach((a) => a.removeAttribute("aria-current"));
    const navKey = page === "p" ? "roster" : page;
    const link = document.querySelector(`.nav a[href="#/${navKey}"]`); if (link) link.setAttribute("aria-current", "page");
    if (page === "p") viewPlayer(rest.join("/")); else (views[page] || viewSeason)();
    document.title = (page === "p" ? rest.join("/") + " — " : page ? link?.textContent + " — " : "") + "APEX";
    window.scrollTo(0, 0);
  }

  fetch("data.json", { cache: "no-cache" }).then((r) => r.json()).then((data) => {
    D = data;
    $("#footer").innerHTML = `<span>Updated ${new Date(D.meta.generated_at).toLocaleString()} (${esc(weekLabel(D.meta.current_week))})</span><span>Stats from <a href="${esc(D.meta.clan_url)}">DFProfiler</a></span><span>The page refreshes every 30 minutes</span>${D.member_url ? `<a class="foot-login" href="${esc(D.member_url)}">Officer login</a>` : ""}`;
    setupFind(); route(); window.addEventListener("hashchange", route);
  }).catch((e) => { console.error(e); main.innerHTML = `<div class="notice">The clan data couldn't be loaded. Refresh the page in a minute.</div>`; });
})();
