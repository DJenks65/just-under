/* The big screen that everyone watches */
"use strict";
function Screen(room, preview) {
  const app = $("#app"); let S = null, bankShown = {}, ansT = null, confT = 0;
  const lamps = [[180, -24], [520, 15], [790, -13], [1130, 13], [1400, -15], [1740, 24]];
  const lights = lamps.map(([x, a], i) => `<div class="beam b${i > 1 && i < 4 ? 2 : 1}" style="left:${x - 260}px;--a:${a}deg;--i:${i};--d:${13 + (i * 5 % 7)}s"><i></i></div><div class="lamp b${i > 1 && i < 4 ? 2 : 1}" style="left:${x - 38}px;--i:${i}"></div>`).join("");
  const floor = `<svg id="floor" viewBox="0 0 1920 280" aria-hidden="true"><rect width="1920" height="280" fill="#0d1a33"/><g stroke="#1f5da8" stroke-width="3">${Array.from({ length: 27 }, (_, i) => `<path d="M${960 + (i - 13) * 70} 0L${960 + (i - 13) * 330} 280"/>`).join("")}${[1, 26, 66, 126, 210].map(y => `<path d="M0 ${y}H1920"/>`).join("")}</g></svg>`;
  app.innerHTML = `<div id="stage" data-mood="title"><div id="set">${floor}<div id="pulse"></div>${lights}<div class="aim"></div><div class="aim"></div><div class="aim"></div></div><div id="led"></div>
    <div class="scene" id="s-title"><svg id="str" viewBox="0 0 1920 1080"><path fill="none" stroke-width="14" stroke-linecap="round"/></svg><div id="t-name"></div><div id="t-sub"></div><div id="t-low"><div id="t-in"></div><div class="join" id="t-join"></div></div></div>
    <div class="scene" id="s-game"><div id="hud"><span id="h-n"></span><span id="h-mult" hidden></span><span class="grow"></span><span id="h-rule"></span><span id="h-code"></span></div>
      <div id="timer"><svg viewBox="0 0 124 124"><circle cx="62" cy="62" r="54" fill="none" stroke="#ffffff33" stroke-width="12"/><circle cx="62" cy="62" r="54" fill="none" stroke="#fff" stroke-width="12" stroke-dasharray="339.3" stroke-linecap="round"/></svg><b class="num"></b></div>
      <div id="q-wrap"><div id="q-text"></div></div><div id="answer"><small>The answer is</small><b class="num"></b></div><div id="pods"></div></div>
    <div class="scene" id="s-final"><h2><span>Final</span><span>Question</span></h2><p>Go big: you can play every point you have</p></div>
    <div class="scene" id="s-winner"><div id="w-lead"></div><div id="w-name"></div><div id="w-amt" class="num"></div><div id="w-rest" class="num"></div></div>
    <div id="wipe"></div><canvas id="conf" width="1920" height="1080"></canvas></div>`;
  const stage = $("#stage");
  const size = () => { const s = Math.min(innerWidth / 1920, innerHeight / 1080); stage.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px,${(innerHeight - 1080 * s) / 2}px) scale(${s})`; };
  addEventListener("resize", size); size();
  const txt = (el, v) => { if (el.textContent !== v) { el.textContent = v; return true; } };

  const put = (el, n) => { const v = num0(n); if (txt(el, v)) el.dataset.n = Math.min(11, v.length); };
  const setBank = (el, i, to) => {
    const from = bankShown[i] ?? to; bankShown[i] = to; cancelAnimationFrame(el._r); if (from === to || reduced()) return void put(el, to);
    const t0 = performance.now(), f = t => { const k = Math.min(1, (t - t0) / 1100), e = 1 - (1 - k) ** 3; put(el, from + (to - from) * e); if (k < 1) el._r = requestAnimationFrame(f); }; el._r = requestAnimationFrame(f);
  };
  const cell = (el, st, html) => { if (el.dataset.k === st + html) return; const first = !el.dataset.k; el.dataset.k = st + html; el.dataset.s = st; const v = $(".cv", el); v.innerHTML = html; v.style.fontSize = ""; if (v.scrollWidth > el.clientWidth - 12) fit(v, 38, 13, el.clientWidth - 12, 999); el.classList.remove("pop"); if (!first && st !== "wait") { void el.offsetWidth; el.classList.add("pop"); } };
  const mood = s => s.phase === "question" && s.round ? (s.round.stage === "answer" ? "answer" : s.round.final ? "finalround" : s.round.stage) : s.phase === "board" ? (s.final ? "finalround" : "wager") : s.phase;
  const scene = s => ({ title: "s-title", final: "s-final", winner: "s-winner" }[s.phase] || "s-game");

  /* How the teams fit: A = big cards, B = small cards, C = a wall of tiles for a crowd */
  const layout = n => {
    let D; if (n <= 4) D = { kind: "A", q: 520 };
    else if (n <= 12) { const cols = Math.ceil(n / 2); D = { kind: "B", cols, th: 184, q: 1080 - 140 - 52 - 26 - 2 * 184 - 14 }; }
    else { const cols = n <= 20 ? 5 : n <= 36 ? 6 : n <= 56 ? 8 : 10, rows = Math.ceil(n / cols), H = rows <= 4 ? 350 : rows <= 6 ? 440 : 540, th = Math.min(84, Math.floor((H - 6 * (rows - 1)) / rows)); D = { kind: "C", cols, th, fs: Math.min(28, Math.floor(th * .39)), q: 1080 - 140 - 52 - 26 - (th + 6) * rows }; }
    stage.style.setProperty("--qh", D.q + "px"); return D;
  };

  /* The big LED screen resizes to fit each scene, and spotlights can aim at anything on stage */
  let ledTitle = 560, ledGame = 526, aimT;
  const led = () => { const [t, h] = { title: [56, ledTitle], final: [150, 720], winner: [120, 820] }[S.phase] || [128, ledGame]; const l = $("#led"); l.style.top = t + "px"; l.style.height = h + "px"; };
  const aim = els => { const sc = stage.getBoundingClientRect(), k = sc.width / 1920; $$(".aim").forEach((a, i) => { const el = els[i]; if (!el) return a.classList.remove("on"); const b = el.getBoundingClientRect(), x = (b.left + b.width / 2 - sc.left) / k, y = (b.top + Math.min(b.height, 120 * k) / 2 - sc.top) / k, x0 = [960, 520, 1400][i], w = Math.max(.7, Math.min(2.2, b.width / k / 330)); a.style.left = x0 - 200 + "px"; a.style.transform = `rotate(${-Math.atan2(x - x0, y + 20) * 180 / Math.PI}deg) scale(${w},${Math.hypot(x - x0, y + 20) / 900 * 1.12})`; a.classList.add("on"); }); };

  function render(s) {
    const old = S; if (old && s.seq < old.seq) return; S = s; const isAns = s.phase === "question" && s.round?.stage === "answer", wasAns = old?.phase === "question" && old?.round?.stage === "answer" && old.round.id === s.round?.id;
    document.title = s.title; document.body.classList.toggle("ready", true);
    const apply = () => {
      stage.dataset.mood = mood(s); $$(".scene").forEach(x => x.classList.toggle("show", x.id === scene(s)));
    };
    if (old && scene(old) !== scene(s) && !reduced()) { const w = $("#wipe"); w.classList.remove("go"); void w.offsetWidth; w.classList.add("go"); setTimeout(() => S === s || scene(S) === scene(s) ? (stage.dataset.mood = mood(S), $$(".scene").forEach(x => x.classList.toggle("show", x.id === scene(S)))) : 0, 430); } else apply();

    /* title */
    const nm = $("#t-name"); if (nm.dataset.v !== s.title + "|" + s.sub) {
      nm.dataset.v = s.title + "|" + s.sub; nm.setAttribute("aria-label", s.title); nm.innerHTML = s.title.split(/\s+/).map((w, i, a) => `<span class="w ${i && i === a.length - 1 ? "hot" : ""}">${[...w].map(c => `<span class="l">${esc(c)}</span>`).join("")}</span>`).join(" ");
      const lay = () => { nm.style.whiteSpace = s.title.length <= 14 ? "nowrap" : ""; $$(".l", nm).forEach(l => l.style.transform = ""); fit(nm, 330, 50, 1660, 250); const L = $$(".l", nm); const cs = getComputedStyle(nm), cx = document.createElement("canvas").getContext("2d"), fs = parseFloat(cs.fontSize); cx.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`; const mt = cx.measureText("U"), fa = mt.fontBoundingBoxAscent, base = (fs * .74 - fa - mt.fontBoundingBoxDescent) / 2 + fa;
        nm.style.top = LINE + 9 - (base - mt.actualBoundingBoxAscent) * SC + "px"; const low = LINE + 9 + REST * SC + (L.at(-1).offsetTop + mt.actualBoundingBoxAscent) * SC, sb = $("#t-sub"); sb.textContent = s.sub; sb.style.top = low + 68 + "px"; ledTitle = low + 68 + (s.sub ? sb.offsetHeight + 40 : 0) - 56;
        letters = L.map(el => ({ el, x: nm.offsetLeft + el.offsetLeft + el.offsetWidth / 2, w: el.offsetWidth, top: el.offsetTop < 20 })); still(); };
      lay(); document.fonts?.ready.then(() => { lay(); led(); });
    }
    if (s.phase === "title" && (!old || old.phase !== "title")) { const set = $("#set"); set.classList.remove("open"); void set.offsetWidth; set.classList.add("open"); t0 = performance.now() + (reduced() ? 0 : old ? 1900 : 1600); cancelAnimationFrame(raf); raf = requestAnimationFrame(titleFrame); }
    const jn = $("#t-join"); if (jn.dataset.v !== s.url) { jn.dataset.v = s.url; jn.innerHTML = `${qrSvg(s.url)}<div>Scan to join<b>${esc(s.code)}</b><small>${esc(s.url.replace(/^\w+:\/\//, "").replace(/\?.*/, "")).slice(0, 80)}</small></div>`; }
    jn.hidden = !s.showCode; $("#t-low").classList.toggle("solo", !s.showCode);
    let spot = null; const ti = $("#t-in"), have = s.players.filter(p => p.on), crowd = have.length > 10, chips = crowd ? [{ i: "all", name: `${have.length} players are in` }] : have;
    $$("span", ti).forEach(x => { if (!chips.some(p => p.i == x.dataset.i)) x.remove(); });
    chips.forEach(p => { let x = $(`[data-i="${p.i}"]`, ti); if (!x) { x = document.createElement("span"); x.dataset.i = p.i; x.style.setProperty("--c", crowd ? "#c4402f" : COLORS[p.i]); ti.append(x); if (old && s.phase === "title") spot = x; } if (txt(x, p.name) && crowd && old) spot = x; }); if (spot && s.phase === "title") { aim([spot]); clearTimeout(aimT); aimT = setTimeout(() => S.phase === "title" && aim([]), 1900); }

    const D = layout(s.players.length), QH = D.q; ledGame = QH + 6; led();
    const bt = JSON.stringify(s.beat || (!preview && Snd.mus?.beat) || null), pu = $("#pulse"); if (pu.dataset.b !== bt) { pu.dataset.b = bt; const b = JSON.parse(bt), dur = b ? 120 / b.bpm : 5; pu.style.animation = "none"; void pu.offsetWidth; pu.style.animation = `roll ${dur}s linear ${b ? -(((Net.now() - b.t0) / 1000) % dur + dur) % dur : 0}s infinite`; pu.classList.toggle("on", !!b); }
    /* question */
    const r = s.phase === "question" ? s.round : null;
    txt($("#h-n"), r ? (r.final ? "Final question" : "Question " + r.n) : s.final ? "Final question" : s.title); txt($("#h-code"), s.showCode ? "Room " + s.code : ""); txt($("#h-rule"), r?.stage === "guess" ? ruleText(r.fmt, s.rule, r.np) : "");
    const m = $("#h-mult"); m.hidden = s.mult === 1; if (txt(m, s.mult + "x points") && s.mult > 1) { m.classList.remove("pop"); void m.offsetWidth; m.classList.add("pop"); }
    const qt = $("#q-text"), q = r ? r.text : "Get ready"; if (txt(qt, q) | (qt.dataset.h !== String(QH))) { qt.dataset.h = QH; fit(qt, 100, 30, 1620, QH * .56); }
    if (r && old?.round?.id !== r.id) { qt.classList.remove("in"); void qt.offsetWidth; qt.classList.add("in"); }
    if (isAns) { const a = $("#answer b"); if (txt(a, fmtVal(r.answer, r)) || !wasAns) fit(a, Math.min(250, QH * .46), 40, 1560, QH * .56); }
    stage.classList.toggle("ans", isAns);

    /* teams */
    const pods = $("#pods"), ids = D.kind + s.players.map(p => p.i).join(); if (pods.dataset.ids !== ids) {
      pods.dataset.ids = ids; pods.className = "k" + D.kind; pods.style.cssText = D.kind === "A" ? "" : `grid-template-columns:repeat(${D.cols},1fr);--th:${D.th}px;--fs:${D.fs}px`;
      pods.innerHTML = s.players.map(p => D.kind === "C" ? `<div class="pod tile" style="--c:${COLORS[p.i]}"><div class="pn"></div><div class="ts num"><b class="bank num"></b><span class="tv"></span></div></div>`
        : `<div class="pod" style="--c:${COLORS[p.i]}"><header><span class="pn"></span>${D.kind === "A" ? "<em hidden>Leader</em>" : '<b class="bank num"></b>'}</header>${D.kind === "A" ? '<div class="bank num"></div>' : ""}<div class="cells"><div class="cell"><small>Playing</small><div class="cv num"></div></div><div class="cell"><small>Guess</small><div class="cv num"></div></div></div><div class="res"></div></div>`).join("");
    }
    const results = () => {
      if (S.phase === "question") { const w = S.round?.stage === "answer" ? S.players.map((p, k) => p.res === "win" ? pods.children[k] : null).filter(Boolean) : []; aim(w.length < 4 ? w : []); }
      const P = S.players, top = Math.max(...P.map(p => p.bank)), tie = P.every(p => p.bank === top), ans = S.phase === "question" && S.round?.stage === "answer";
      P.forEach((p, k) => {
        const el = pods.children[k]; if (!el) return; setBank($(".bank", el), p.i, p.bank); const em = $("em", el), lead = !tie && p.bank === top; if (em) em.hidden = !lead; el.classList.toggle("lead", lead);
        const res = ans && !p.sit && p.res !== "hid" ? p.res : null, bad = ["over", "low", "last", "skip"].includes(res);
        el.classList.toggle("r", !!res); el.classList.toggle("win", res === "win"); el.classList.toggle("over", bad); el.classList.toggle("safe", !!res && !bad && res !== "win");
        const t = $(".res", el), d = p.d == null ? "" : " " + num0(p.d); if (t) { txt(t, res ? { win: (p.g === S.round.answer ? "Exactly right!" : "Closest!") + (p.d == null ? "" : " +" + num0(p.d)), over: "Over" + d, low: "Too low" + d, last: "Lowest" + d, skip: "No guess" + d, lowbest: "Closest, but too low", safe: "No change", none: "No guess" }[res] : ""); if (res) { t.style.fontSize = ""; if (t.scrollWidth > t.clientWidth) fit(t, 30, 14, t.clientWidth, 999); } }
      });
    };
    if (!isAns && s.phase !== "title" && s.phase !== "winner") aim([]);
    s.players.forEach((p, k) => {
      const el = pods.children[k]; txt($(".pn", el), p.name); const inQ = r && !p.sit;
      if (D.kind === "C") {
        const a = !inQ ? "" : p.w != null ? num0(p.w) : p.wl ? LOCK : "…", b = !inQ || r.stage === "wager" ? "" : p.gr ? `<b>${esc(fmtVal(p.g, r))}</b>` : p.gl ? LOCK : r.stage === "guess" ? "…" : "–", h = p.sit ? "Next question" : b ? `${a} <i>/</i> ${b}` : a, t = $(".tv", el);
        if (t.dataset.h !== h) { t.dataset.h = h; t.innerHTML = h; } el.classList.toggle("todo", !!inQ && (r.stage === "wager" ? !p.wl : r.stage === "guess" && !p.gl)); return;
      }
      const [w, g] = $$(".cell", el), lk = `${LOCK} <span style="font-size:.72em">Locked</span>`;
      cell(w, !inQ ? "wait" : p.w != null ? "show" : p.wl ? "lock" : "wait", p.sit ? "Next" : !r ? "–" : p.w != null ? num0(p.w) : p.wl ? lk : "…");
      cell(g, !inQ ? "wait" : p.gr ? "show" : p.gl ? "lock" : "wait", !inQ || r.stage === "wager" ? "–" : p.gr ? esc(fmtVal(p.g, r)) : p.gl ? lk : r.stage === "guess" ? "…" : "Hidden");
    });
    clearTimeout(ansT); if (isAns && (!wasAns || ansT)) { if (old && !old._late) { s._late = false; ansT = setTimeout(() => { ansT = null; results(); }, wasAns && !ansT ? 0 : 2400); } else results(); } else { ansT = null; results(); }

    /* winner */
    if (s.phase === "winner" && old?.phase !== "winner") {
      const top = Math.max(0, ...s.players.map(p => p.bank)), w = s.players.filter(p => p.bank === top), few = w.slice(0, 5).map(p => p.name);
      txt($("#w-lead"), w.length > 1 ? (w.length > 3 ? `A ${w.length}-way tie` : "It's a tie between") : "And the winner is"); txt($("#w-name"), few.join(" & ") + (w.length > 5 ? ` & ${w.length - 5} more` : "")); fit($("#w-name"), 210, 50, 1640, 420); txt($("#w-amt"), pts(top));
      $("#w-rest").innerHTML = s.players.filter(p => p.bank !== top).sort((a, b) => b.bank - a.bank).slice(0, 4).map(p => `<span>${esc(p.name)} ${num0(p.bank)}</span>`).join("");
      if (!reduced()) setTimeout(() => S.phase === "winner" && confetti(), 2300);
    }
    if (s.phase !== "winner") confT = 0;
    if (s.phase === "winner" && old?.phase !== "winner") { clearTimeout(aimT); aim([]); aimT = setTimeout(() => S.phase === "winner" && aim([$("#w-name")]), 1900); }

    /* sound, when it's set to come from this screen */
    if (!preview) { const mine = s.audio === "screen"; $("#hint").hidden = !!document.fullscreenElement && (!mine || !!Snd.c); $("#hint").textContent = mine && !Snd.c ? "Click for sound and full screen" : "Click for full screen"; Snd.setVol(s.vol / 100, s.mvol / 100); Snd.music(mine && s.music, s.song, s.phase !== "title"); if (mine && old && s.fx && s.fx.n !== old.fx?.n) Snd.play(s.fx.k); }
  }
  /* Title: letters jump at the line and it twangs like a string. Now and then one goes over. */
  let wasOver = false, letters = [], t0 = 0, raf = 0; const LINE = 196, REST = 9, CYCLE = 5.2, SC = 1.55;
  const string = (f, over) => { let d = ""; for (let x = 140; x <= 1780; x += 20) d += (d ? "L" : "M") + x + " " + (LINE + f(x) * Math.min(1, (x - 140) / 80, (1780 - x) / 80)).toFixed(1); const p = $("#str path"); p.setAttribute("d", d); p.style.stroke = over ? "#ff2d2d" : ""; if (over !== wasOver) { wasOver = over; stage.classList.toggle("whoa", !!over); } };
  const still = () => { letters.forEach(l => l.el.style.transform = `translateY(${REST}px)`); string(() => 0); };
  const titleFrame = now => {
    if (S?.phase !== "title") return string(() => 0, false); if (reduced()) return still();
    const T = (now - t0) / 1000, hits = []; let over = false;
    letters.forEach((l, i) => {
      let y = REST, rot = 0, red = false; const intro = T - i * .085;
      if (intro < .5) y = 1000 * (1 - Math.max(0, intro) / .5) ** 1.6 - 8;
      else if (intro < 1.6) { const q = intro - .5; y = REST - 22 * Math.exp(-6 * q) * Math.cos(20 * q); hits.push([l, q, 34]); }
      else if (l.top) {
        const c = T - 3.2, n = Math.floor(c / CYCLE), p = c - n * CYCLE - i * .07, first = letters.filter(k => k.top).length, bad = n % 2 === 1 && i === (n * 7 + 3) % first;
        if (c > 0 && p > 0 && p < 2.6) {
          if (p < .28) y = REST + 46 * Math.sin(p / .28 * Math.PI / 2);
          else if (p < .42) { const k = (p - .28) / .14; y = REST + 46 - (54 + (bad ? 62 : 0)) * k; }
          else if (bad && p < 1.5) { const q = p - .42; y = -48 - 34 * Math.sin(Math.min(1, q / .5) * Math.PI / 2); rot = 9 * Math.sin(q * 7) * Math.exp(-q) + 7; red = over = true; hits.push([l, q, 46]); }
          else if (bad) { const q = p - 1.5; y = q < .22 ? -82 + (REST + 110) * (q / .22) ** 2 : REST + 28 * Math.exp(-6 * (q - .22)) * Math.cos(18 * (q - .22)); hits.push([l, q, -40]); }
          else { const q = p - .42; y = REST - 22 * Math.exp(-6 * q) * Math.cos(18 * q); hits.push([l, q, 26]); }
        }
      }
      l.el.style.transform = `translateY(${y.toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`; l.el.classList.toggle("bad", red);
    });
    string(x => hits.reduce((a, [l, q, amp]) => a - amp * Math.exp(-4.2 * q) * Math.cos(24 * q) * Math.exp(-(((x - l.x) / (l.w * .9 + 40)) ** 2)), 0), over);
    raf = requestAnimationFrame(titleFrame);
  };
  const confetti = () => {
    const c = $("#conf").getContext("2d"), cols = ["#f2f6ff", "#ff5a1f", "#ffb08a", "#1a8cff", "#8cc8ff"], P = Array.from({ length: 230 }, () => ({ x: Math.random() * 1920, y: -Math.random() * 1300, v: 230 + Math.random() * 300, s: 14 + Math.random() * 18, a: Math.random() * 6, w: 1 + Math.random() * 4, c: cols[Math.random() * cols.length | 0], d: Math.random() * 6 }));
    let last = performance.now(); const end = confT = last + 14000;
    const f = t => { const dt = Math.min(.05, (t - last) / 1000); last = t; c.clearRect(0, 0, 1920, 1080); if (confT !== end) return; let any = false; P.forEach(p => { p.y += p.v * dt; p.a += p.w * dt; if (p.y > 1110 && t < end - 4000) p.y = -40; if (p.y < 1110) any = true; c.save(); c.translate(p.x + Math.sin(p.a + p.d) * 34, p.y); c.rotate(p.a); c.scale(1, Math.cos(p.a * 1.7)); c.fillStyle = p.c; c.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .66); c.restore(); }); if (any) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  };

  /* timer */
  let lastS = null;
  setInterval(() => {
    const T = S?.timer, el = $("#timer"), on = T && S.phase === "question" && S.round?.stage === "guess"; el.classList.toggle("show", !!on); if (!on) { lastS = null; return; }
    const left = Math.max(0, T.end - Net.now()) / 1000, s = Math.min(T.dur, Math.ceil(left)); txt($("b", el), String(s)); $$("circle", el)[1].style.strokeDashoffset = 339.3 * (1 - Math.min(1, left / T.dur)); el.classList.toggle("low", s <= 5);
    if (s !== lastS) { lastS = s; if (!preview && s > 0 && S.audio === "screen") Snd.play(s <= 5 ? "tock" : "tick"); }
  }, 100);

  const src = preview ? parent : window.opener;
  addEventListener("message", e => { if (e.source === src && src && e.data?.lii) render(e.data.lii); });
  try { src?.postMessage("lii-hello", "*"); } catch { }
  if (preview) return;
  const h = document.createElement("button"); h.id = "hint"; h.textContent = "Click for full screen"; document.body.append(h);
  const full = () => { Snd.unlock(); if (S) Snd.music(S.audio === "screen" && S.music, S.song, S.phase !== "title"); if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => { }); h.hidden = true; };
  addEventListener("click", full); addEventListener("keydown", e => { if (e.key === "f" || e.key === "Enter") full(); });
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) h.hidden = false; });
  if (!room) { h.textContent = "This link is missing a room code. Copy the screen link from the control panel."; return; }
  Net.on(`rooms/${room}/public`, v => v && render(JSON.parse(v)));
  let t; Net.onConn(c => { clearTimeout(t); $("#lost")?.remove(); if (!c && !src) t = setTimeout(() => document.body.insertAdjacentHTML("beforeend", '<div id="lost">Reconnecting…</div>'), 4000); });
}
