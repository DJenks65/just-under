/* The control panel. This is the only place game decisions and money changes are made. */
"use strict";
async function Host() {
  const app = $("#app");
  if (!PRACTICE && !Net.uid) {
    app.innerHTML = `<form class="login"><h1>Host sign-in</h1><p class="note">Use the host email and password you added in Firebase.</p>
      <label class="fld">Email<input type="email" name="e" autocomplete="username" required></label>
      <label class="fld">Password<input type="password" name="p" autocomplete="current-password" required></label>
      <div class="err" role="alert"></div><button class="b go">Sign in</button></form>`;
    await new Promise(ok => $("form").onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target; $(".err").textContent = "";
      try { await Net.login(f.e.value.trim(), f.p.value); ok(); }
      catch (e) { $(".err").textContent = /network/.test(e.code || "") ? "No connection. Check the internet and try again." : /too-many/.test(e.code || "") ? "Too many tries. Wait a few minutes and try again." : /operation-not-allowed|configuration/.test(e.code || "") ? "Email sign-in isn't turned on in Firebase yet. See SETUP.md, step 2." : "That email and password didn't match."; }
    });
  }

  /* ----- saved data ----- */
  const Q = (text, answer, fmt = "num", unit = "") => ({ id: uid(), text, answer, fmt, unit });
  const sample = () => {
    const questions = [Q("How many bones are in the adult human body?", 206), Q("In what year did the first iPhone go on sale?", 2007, "year"), Q("How many keys are on a standard piano?", 88), Q("How many squares are on a chessboard, counting only the small ones?", 64), Q("In what year did the Titanic sink?", 1912, "year"), Q("How tall is the Statue of Liberty, from the ground to the tip of the torch?", 305, "num", "feet"), Q("How many member countries are in the United Nations?", 193), Q("How many seconds are in one week?", 604800)];
    return { name: "Sample questions", questions, finalId: questions[7].id };
  };
  let lib = store.get("lii-lib", null);
  if (!lib) { const id = uid(); lib = { updated: 0, active: id, sets: { [id]: sample() } }; }
  if (!PRACTICE) await new Promise(ok => {
    const off = Net.on("library/" + Net.uid, v => { if (v) { const c = JSON.parse(v); if (c.updated >= lib.updated) lib = c; } setTimeout(() => off()); ok(); }, () => ok());
  });
  const newCode = () => Array.from({ length: 4 }, () => "BCDFGHJKLMNPQRSTVWXZ"[Math.random() * 20 | 0]).join("");
  const teamName = i => "Team " + (i + 1), fill = f => Array.from({ length: MAXP }, (_, i) => f(i));
  const DEF = { title: "Just Under", sub: "Get as close as you can. Just don't go over.", count: 4, names: fill(teamName), start: 1000, min: 100, timer: 30, audio: "host", vol: 80, rule: "low", pct: 50, yr: 50, rise: 0, song: "prime", mvol: 80, showCode: true, nameMode: "host", joinedOnly: true };
  let G = store.get("lii-game", null) || { code: newCode(), cfg: DEF, banks: fill(() => DEF.start), mult: 1, phase: "title", final: false, round: null, played: [], lastId: null, nextId: null, music: false, no: 0, timer: null };
  G.cfg = { ...DEF, ...G.cfg };
  if (G.cfg.title === "Lock It In") Object.assign(G.cfg, { title: DEF.title, sub: DEF.sub });
  // Games saved by an older version had four seats; make room for all of them.
  G.cfg.names = fill(i => G.cfg.names[i] || teamName(i)); G.banks = fill(i => G.banks[i] ?? G.cfg.start); G.seen ||= {}; G.raw ||= {};
  if (G.round && G.round.p.length < MAXP) { G.round = null; G.timer = null; if (G.phase === "question") G.phase = "board"; }
  if (["hours", "burn", "drive"].includes(G.cfg.song)) G.cfg.song = "prime";
  let claims = {}, joins = {}, online = {}, inputs = {}, connected = true, saveErr = "";
  const wins = {}; let displays = null, saveT;

  const saveLib = () => {
    lib.updated = Date.now();
    if (!store.set("lii-lib", lib)) saveErr = "This browser is blocking storage, so export your questions to keep them.";
    if (!PRACTICE) { clearTimeout(saveT); saveT = setTimeout(() => Net.set("library/" + Net.uid, JSON.stringify(lib)).then(() => { saveErr = ""; draw(); }, () => { saveErr = "Questions are saved on this computer, but not online yet."; draw(); }), 500); }
  };
  const set = () => lib.sets[lib.active];
  const R = () => G.round;
  const seats = () => [...Array(G.cfg.count).keys()];
  const ids = () => seats().filter(i => !G.cfg.joinedOnly || claims["p" + i] || G.seen[i]); // everyone in the game
  const rids = () => { const r = R(); return ids().filter(i => r.stage === "wager" || r.p[i].w != null); }; // everyone in this question (late arrivals wait for the next one)
  const minNow = () => G.cfg.min + G.cfg.rise * Math.max(0, G.no - 1);
  const many = () => ids().length > 6;
  const findQ = r => (lib.sets[r.setId]?.questions.find(q => q.id === r.qid)) || r.copy;
  const live = () => R() && R().stage !== "answer";
  const nextQ = () => {
    const s = set(), qs = s.questions;
    if (G.nextId) { const q = qs.find(q => q.id === G.nextId); if (q) return q; }
    if (G.final && s.finalId) { const q = qs.find(q => q.id === s.finalId); if (q && !G.played.includes(q.id)) return q; }
    const i = qs.findIndex(q => q.id === G.lastId), ok = q => !G.played.includes(q.id) && q.id !== R()?.qid && (G.final || q.id !== s.finalId);
    return qs.slice(i + 1).find(ok) || null;
  };

  /* ----- sending state to every screen and device ----- */
  const publicState = () => {
    const r = R(), q = r && findQ(r), c = G.cfg;
    const rule = { mode: c.rule, pct: c.pct, yr: c.yr };
    return {
      seq: Net.now(), code: G.code, url: joinUrl(), showCode: c.showCode, title: c.title, sub: c.sub, phase: G.phase, final: G.final, mult: G.mult, min: minNow(), rule, music: G.music, song: c.song, mvol: c.mvol, beat: c.audio === "host" ? Snd.mus?.beat || null : null, audio: c.audio, vol: c.vol, fx: G.fx || null, timer: G.timer,
      round: r && { id: r.id, n: r.n, final: r.final, stage: r.stage, text: q.text, fmt: q.fmt, unit: q.unit || "", late: !!r.late, np: rids().length, ...(r.stage === "answer" ? { answer: q.answer } : {}) },
      players: ids().map(i => { const p = r?.p[i], out = r && r.stage !== "wager" && p.w == null; return { i, name: c.names[i], bank: r?.stage === "answer" && !out && !(p.wr && p.gr) ? r.snap[i] : G.banks[i], on: !!online["p" + i], ...(out ? { sit: true } : p ? { wl: p.w != null, gl: p.g != null, w: p.wr ? p.w : null, g: p.gr ? p.g : null, gr: p.gr, ...(r.stage === "answer" ? { res: p.gr ? p.res : "hid", d: p.wr && p.gr ? p.d : null } : {}) } : {}) }; })
    };
  };
  // Phones get a small shared message plus one line about themselves, so 100 players don't each download everybody's scores.
  let sent = {}, rulesErr = false;
  const publish = () => {
    const { players, seq, fx, url, sub, music, song, mvol, beat, audio, vol, showCode, ...lite } = pub, top = Math.max(0, ...players.map(p => p.bank)), out = {};
    lite.top = top; lite.tops = players.filter(p => p.bank === top).length; lite.nameMode = G.cfg.nameMode; lite.count = G.cfg.count;
    const all = { public: JSON.stringify(pub), lite: JSON.stringify(lite), names: G.cfg.nameMode === "host" ? JSON.stringify(G.cfg.names.slice(0, G.cfg.count)) : "[]" };
    players.forEach(p => all["you/p" + p.i] = JSON.stringify({ ...p, on: undefined, rid: R()?.id, named: G.cfg.nameMode !== "typed" || !!G.raw[p.i] }));
    for (const k in all) if (sent[k] !== all[k]) sent[k] = out[k] = all[k];
    Promise.resolve(Net.update("rooms/" + G.code, out)).then(() => { if (rulesErr) { rulesErr = false; draw(); } }, e => { sent = {}; if (/permission/i.test(e.code || e.message || "")) { rulesErr = true; draw(); } });
  };
  const base = () => location.href.split(/[?#]/)[0];
  const joinUrl = () => base() + "?room=" + G.code;
  let pub, dragging = null;
  const push = fx => {
    if (fx) { G.fx = { n: Net.now(), k: fx }; if (G.cfg.audio === "host") Snd.play(fx); }
    Snd.setVol(G.cfg.vol / 100, G.cfg.mvol / 100);
    Snd.music(G.cfg.audio === "host" && G.music, G.cfg.song, G.phase !== "title");
    store.set("lii-game", G); pub = publicState();
    clearTimeout(soonT); soonT = soonFx = null; publish(); relay(); draw();
  };
  // With a crowd, answers arrive in bursts. Bundle them instead of updating every screen for each one.
  let soonT = null, soonFx = null;
  const soon = fx => { if (!many()) return push(fx); soonFx = fx || soonFx; soonT ||= setTimeout(() => push(soonFx), 300); };
  const relay = () => [$("#pv")?.contentWindow, ...Object.values(wins)].forEach(w => { try { if (w && !w.closed) w.postMessage({ lii: pub }, "*"); } catch { } });
  addEventListener("message", e => { if (e.data === "lii-hello") relay(); });

  /* ----- game actions ----- */
  const A = {
    begin() { G.phase = "board"; G.music = false; push("start"); },
    title() { G.phase = "title"; push(); },
    show() {
      const q = nextQ(); if (!q) return;
      G.no++; G.nextId = null; G.lastId = q.id; G.phase = "question"; G.timer = null;
      G.round = { id: uid(), setId: lib.active, qid: q.id, copy: { ...q }, n: G.no, final: G.final, stage: "wager", p: fill(i => ({ w: G.banks[i] <= 0 ? 0 : null, g: null, wr: false, gr: false })) };
      push("question");
    },
    unlock() { R().stage = "guess"; push("unlock"); },
    lock(late) { const r = R(); r.stage = "locked"; r.late = !!late; r.at = Net.now(); G.timer = null; push(late ? "timeup" : "locked"); },
    reopen() { R().stage = "guess"; push("unlock"); },
    revW(i) { R().p[i].wr = true; push("wager"); },
    revG(i) { R().p[i].gr = true; push("guess"); },
    revB(i) { Object.assign(R().p[i], { wr: true, gr: true }); push("guess"); },
    hideW(i) { R().p[i].wr = false; push(); },
    hideG(i) { R().p[i].gr = false; push(); },
    allW() { rids().forEach(i => R().p[i].wr = true); push("wager"); },
    allG() { rids().forEach(i => R().p[i].gr = true); push("guess"); },
    fillMin() { const r = R(); ids().forEach(i => { if (r.p[i].w == null) { r.p[i].w = minBet(G.banks[i], minNow()); sendInput(i); } }); push("lock"); },
    answer() {
      const r = R(), q = findQ(r), a = +q.answer, c = G.cfg, who = rids(), gs = who.map(i => r.p[i].g).filter(g => g != null), under = gs.filter(g => g <= a), best = under.length ? Math.max(...under) : null, lowest = Math.min(...gs);
      const on = c.rule !== "off", low = on && (c.rule !== "last" || gs.length < 3), last = on && c.rule !== "low" && gs.length >= 3, isLow = g => low && tooLow(g, a, q.fmt, c);
      r.snap = [...G.banks];
      who.forEach(i => {
        const p = r.p[i], lose = k => { p.res = k; p.d = -p.w; }, keep = k => { p.res = k; p.d = 0; };
        if (p.g == null) on ? lose("skip") : keep("none"); else if (p.g > a) lose("over");
        else if (p.g === best) { if (isLow(p.g)) keep("lowbest"); else { p.res = "win"; p.d = p.w * G.mult; } } // closest always survives, but a wild lowball earns nothing
        else if (isLow(p.g)) lose("low"); else if (last && p.g === lowest) lose("last"); else keep("safe");
        G.banks[i] = Math.max(0, G.banks[i] + p.d);
      });
      r.stage = "answer"; if (!G.played.includes(r.qid)) G.played.push(r.qid);
      push(who.some(i => r.p[i].res === "win") ? "answerWin" : "answerLose");
    },
    undoAnswer() { const r = R(); G.banks = r.snap; r.stage = "locked"; G.phase = "question"; G.played = G.played.filter(x => x !== r.qid); r.p.forEach(p => { delete p.res; delete p.d; }); push(); },
    cancelQ() { const q = R().qid; G.round = null; G.timer = null; G.nextId = q; G.no--; G.phase = "board"; push(); },
    board() { G.phase = "board"; if (R()?.stage === "answer") G.round = null; push(); },
    final() { if (G.final) { G.final = false; G.phase = "board"; G.round = null; push(); } else { if (set().questions.some(q => q.id === set().finalId && !G.played.includes(q.id))) G.nextId = null; G.final = true; G.phase = "final"; G.round = null; G.music = false; push("final"); } },
    winner() { if (G.phase === "winner") { G.phase = "board"; G.round = null; push(); } else { G.phase = "winner"; G.music = false; push("winner"); } },
    mult(m) { G.mult = m; push(m > 1 ? "mult" : null); },
    timer() { if (G.timer) G.timer = null; else G.timer = { dur: G.cfg.timer, end: Net.now() + G.cfg.timer * 1000 + 200 }; push(); },
    music() { G.music = !G.music; push(); },
    showCode() { G.cfg.showCode = !G.cfg.showCode; push(); },
    joinedOnly() { G.cfg.joinedOnly = !G.cfg.joinedOnly; push(); },
    nameMode(m) {
      const c = G.cfg; if (c.nameMode === "host") c.ownNames = [...c.names]; c.nameMode = c.nameMode === m ? "host" : m; G.raw = {};
      if (c.nameMode === "code") { const used = new Set(), pick = a => a[Math.random() * a.length | 0]; while (used.size < MAXP) used.add(pick(CODE_A) + " " + pick(CODE_B)); c.names = [...used]; }
      else if (c.nameMode === "typed") { c.names = fill(i => "Player " + (i + 1)); readJoins(); } else c.names = fill(i => c.ownNames?.[i] || teamName(i));
      push();
    },
    newGame() { G.banks = fill(() => G.cfg.start); G.seen = {}; seats().forEach(i => { if (claims["p" + i]) G.seen[i] = 1; }); Object.assign(G, { mult: 1, phase: "title", final: false, round: null, played: [], lastId: null, nextId: null, no: 0, timer: null }); push(); },
    redoW(i) { Object.assign(R().p[i], { w: null, wr: false }); sendInput(i); push(); },
    redoG(i) { Object.assign(R().p[i], { g: null, gr: false }); if (R().stage === "locked") R().stage = "guess"; sendInput(i); push(); }
  };
  const sendInput = i => Net.set(`rooms/${G.code}/inputs/p${i}`, JSON.stringify({ rid: R().id, w: R().p[i].w, g: R().p[i].g }));
  const allIn = k => rids().every(i => R().p[i][k] != null);
  const setGuess = (i, g) => { const r = R(); r.p[i].g = g; if (r.stage === "guess" && allIn("g")) { r.stage = "locked"; r.at = Net.now(); G.timer = null; } };
  const onInput = () => {
    const r = R(); if (!r) return; let fx = null;
    ids().forEach(i => {
      let v; try { v = JSON.parse(inputs["p" + i]); } catch { return; } if (!v || v.rid !== r.id) return;
      const p = r.p[i], b = G.banks[i]; if (r.stage !== "wager" && p.w == null) return;
      if (r.stage === "wager" && p.w == null && Number.isInteger(v.w) && v.w >= minBet(b, minNow()) && v.w <= maxBet(b, minNow(), r.final)) { p.w = v.w; fx = "lock"; }
      // A guess typed when the lock lands still counts for a moment, to allow for network delay.
      const open = r.stage === "guess" || (r.stage === "locked" && !p.gr && Net.now() - r.at < 2500);
      if (open && p.g == null && typeof v.g === "number" && isFinite(v.g) && v.g >= 0) { setGuess(i, v.g); fx = "lock"; }
    });
    if (fx) soon(fx);
  };
  const readJoins = () => {
    if (G.cfg.nameMode !== "typed") return false; let ch = false;
    seats().forEach(i => {
      const raw = joins["p" + i]; if (!raw || !claims["p" + i] || raw === G.raw[i]) return; G.raw[i] = raw; ch = true;
      const n = String(raw).replace(/\s+/g, " ").trim().slice(0, 22) || "Player " + (i + 1); let t = n, k = 2; while (ids().some(j => j !== i && G.cfg.names[j].toLowerCase() === t.toLowerCase())) t = n.slice(0, 19) + " " + k++;
      G.cfg.names[i] = t;
    });
    return ch;
  };

  /* ----- room ----- */
  let offs = [];
  const openRoom = async () => {
    offs.forEach(f => f()); offs = [];
    for (let k = 0; k < 6; k++) { try { await Net.set(`rooms/${G.code}/owner`, Net.uid); break; } catch (e) { if (k === 5) throw Error("Firebase refused to open a room. Check that you published the rules in SETUP.md, step 2."); G.code = newCode(); } }
    const r = `rooms/${G.code}/`;
    sent = {};
    offs = [Net.on(r + "claims", v => {
      const n = v || {}, fresh = Object.keys(n).some(k => !claims[k]); claims = n;
      if (G.phase === "title") G.seen = {}; seats().forEach(i => { if (n["p" + i]) G.seen[i] = 1; }); readJoins();
      soon(fresh && G.phase === "title" ? "join" : null);
    }),
    Net.on(r + "joins", v => { joins = v || {}; if (readJoins()) soon(); }),
    Net.on(r + "presence", v => { online = v || {}; soon(); }),
    Net.on(r + "inputs", v => { inputs = v || {}; onInput(); })];
    push();
  };

  /* ----- what the big button does next ----- */
  const step = () => {
    const r = R(), names = l => l.slice(0, 5).map(i => G.cfg.names[i]).join(", ") + (l.length > 5 ? ` and ${l.length - 5} more` : "");
    if (G.phase === "title") return ["Start the game", A.begin, `Title screen · ${seats().filter(i => claims["p" + i]).length} of ${G.cfg.count} joined`];
    if (G.phase === "winner") return ["Set up a new game", () => ask("Start a new game?", "Every score goes back to the starting points.", "New game", A.newGame), "Winner on screen"];
    if (r && r.stage !== "answer") {
      if (!ids().length) return ["Waiting for players", null, "Nobody has joined yet"];
      if (r.stage === "wager") { const w = ids().filter(i => r.p[i].w == null); return w.length ? ["Waiting for points", null, "Still choosing: " + names(w)] : ["Unlock guesses", A.unlock, "All points are locked in. Reveal them now or later."]; }
      if (r.stage === "guess") { const w = rids().filter(i => r.p[i].g == null); return ["Lock guesses now", () => A.lock(), "Still guessing: " + names(w)]; }
      const w = rids().find(i => !r.p[i].wr && !r.p[i].gr), g = rids().find(i => !r.p[i].gr);
      if (many() && w != null) return ["Reveal everyone's points", A.allW, "Guesses are locked"];
      if (many() && g != null) return ["Reveal everyone's guesses", A.allG, "Guesses are locked"];
      if (w != null) return [`Reveal ${G.cfg.names[w]}'s points`, () => A.revW(w), "Guesses are locked"];
      if (g != null) return [`Reveal ${G.cfg.names[g]}'s guess`, () => A.revG(g), "Guesses are locked"];
      return ["Reveal the answer", A.answer, "All guesses are on screen"];
    }
    if (r?.final) return ["Reveal the winner", A.winner, "Final question complete"];
    const q = nextQ();
    if (!q) return set().questions.some(q => q.id === set().finalId && !G.played.includes(q.id)) && !G.final ? ["Go to the final question", A.final, "That was the last regular question"] : ["No question is up next", null, "Click any question in the list to use it"];
    return [G.final ? "Show the final question" : r ? "Show the next question" : "Show the question", A.show, r ? "Answer on screen" + (rids().some(i => !(r.p[i].wr && r.p[i].gr)) ? ". Some teams still have hidden numbers, so their score change is hidden too" : "") : G.final ? "Final question intro on screen" : "Ready"];
  };

  /* ----- layout ----- */
  app.innerHTML = `
  <div class="top"><h1 id="h1"></h1><span class="code" id="hc"></span><button class="b sm ghost" data-a="copy">Copy join link</button><span class="grow"></span>
    <button class="b" data-a="music" id="bm"></button><button class="b" data-a="title" id="bt">Title screen</button><button class="b red" data-a="final" id="bf"></button><button class="b gold" data-a="winner" id="bw"></button><button class="b" data-a="settings">Settings</button><button class="b" data-a="new">New game</button></div>
  <div id="warn"></div>
  <div class="cols">
    <section class="col"><div class="setbar"><select class="sel" id="ss" aria-label="Question set"></select>
      <div class="row"><button class="b go sm" data-a="addq">Add question</button><button class="b sm" data-a="sets">Manage sets</button></div></div><div id="ql"></div></section>
    <section class="col mid"><div class="now" id="now"></div><div class="ctl"><span>Points</span><div class="row" id="mu"></div><label for="ts">Timer</label><div class="row"><input class="sel num" id="ts" type="number" min="3" max="600"><span class="note">seconds</span><button class="b" data-a="timer" id="tb"></button><span class="tl num" id="tl"></span></div></div><div class="teams" id="tms"></div></section>
    <section class="col"><h2>On screen now</h2><div class="prev"><iframe id="pv" src="?screen&preview" title="Game screen preview" tabindex="-1"></iframe></div><div id="scr"></div><div id="mz"></div><div id="jn"></div><input type="file" id="af" accept="audio/*,.mp3,.m4a,.wav,.ogg" multiple hidden></section>
  </div><dialog id="dlg"></dialog>`;
  const cache = {}; const put = (id, h) => { if (cache[id] !== h) { cache[id] = h; $("#" + id).innerHTML = h; } };
  const size = () => { const p = $(".prev"); $("#pv").style.transform = `scale(${p.clientWidth / 1920})`; }; addEventListener("resize", size); size();
  const sw = (a, on, label) => `<button class="sw" role="switch" aria-checked="${on}" data-a="${a}"><i></i><span>${label}</span></button>`;
  const ansTxt = q => esc(fmtVal(+q.answer, q));

  function draw() {
    const r = R(), s = set(), nq = nextQ(), [label, act, status] = step();
    document.title = G.cfg.title + " (host)";
    put("h1", esc(G.cfg.title)); put("hc", "Room " + G.code);
    put("bm", G.music ? "Music: on" : "Music: off"); $("#bm").classList.toggle("on", G.music);
    $("#bt").hidden = G.phase === "title"; $("#bt").disabled = !!live();
    put("bf", G.final ? "Undo final question" : "Final question"); $("#bf").disabled = !!live() || (G.final && r?.stage === "answer");
    put("bw", G.phase === "winner" ? "Back to game" : "Winner"); $("#bw").disabled = !!live();
    put("warn", (PRACTICE ? `<div class="warn"><span><b>Practice mode.</b> Everything runs on this computer only. Open test players here; phones can join after you finish SETUP.md.</span><a class="b sm" style="text-decoration:none" target="_blank" rel="noopener" href="${esc(joinUrl())}">Open a test player</a></div>` : "") + (!connected ? `<div class="warn">Connection lost. The game will catch up when the internet returns.</div>` : "") + (saveErr ? `<div class="warn">${saveErr}</div>` : "") + (rulesErr ? `<div class="warn"><span><b>Phones can't connect yet.</b> Firebase needs the new rules: paste database.rules.json into Realtime Database, Rules, then click Publish.</span></div>` : ""));
    put("ss", Object.entries(lib.sets).map(([id, x]) => `<option value="${id}"${id === lib.active ? " selected" : ""}>${esc(x.name)} (${x.questions.length})</option>`).join("")); $("#ss").value = lib.active; $("#ss").disabled = !!live();
    if (!dragging) put("ql", s.questions.map((q, i) => { const cur = r?.qid === q.id, nx = nq?.id === q.id && G.phase !== "winner"; return `<div class="q ${cur ? "cur" : ""} ${nx ? "next" : ""} ${G.played.includes(q.id) ? "done" : ""}" draggable="true" data-id="${q.id}"><button class="grip" data-grip="${q.id}" aria-label="Move question ${i + 1}. Use the up and down arrow keys." title="Drag to reorder">⠿</button><button class="qb" data-a="next" data-v="${q.id}" title="Make this the next question"><span class="qt">${i + 1}. ${esc(q.text)}</span><span class="qa">${cur ? '<span class="tag c">On screen</span>' : nx ? '<span class="tag n">Up next</span>' : G.played.includes(q.id) ? '<span class="tag d">Played</span>' : ""}${s.finalId === q.id ? '<span class="tag f">Final</span>' : ""}${ansTxt(q)}</span></button><button class="b sm" data-a="edit" data-v="${q.id}">Edit</button></div>`; }).join("") || '<p class="note">No questions in this set yet. Add your first one above.</p>');
    const show = r ? findQ(r) : (G.phase !== "title" && G.phase !== "winner") ? nq : null;
    const top = Math.max(0, ...ids().map(i => G.banks[i]));
    put("now", `<div class="st">${r ? (r.final ? "Final question" : "Question " + r.n) + " · " : ""}${esc(status)}</div>${show ? `<div class="big">${r ? "" : "Up next: "}${esc(show.text)}</div><div class="row ans"><span>Answer: <b>${ansTxt(show)}</b></span><button class="b sm" data-a="edit" data-v="${show.id}">Edit</button></div>${show.note ? `<div class="note">Host note: ${esc(show.note)}</div>` : ""}` : ""}
      <button class="main" data-a="step" ${act ? "" : "disabled"}>${esc(label)}</button>${r ? `<div class="row">${r.stage === "locked" && !rids().some(i => r.p[i].gr) ? '<button class="b sm" data-a="reopen">Reopen guesses</button>' : ""}${r.stage === "wager" && ids().some(i => r.p[i].w == null) ? '<button class="b sm" data-a="fillMin">Use the minimum for anyone still choosing</button>' : ""}${r.stage !== "wager" && rids().some(i => !r.p[i].wr) ? '<button class="b sm" data-a="allW">Reveal all points</button>' : ""}${/locked|answer/.test(r.stage) && rids().some(i => !r.p[i].gr) ? '<button class="b sm" data-a="allG">Reveal all guesses</button>' : ""}${r.stage === "locked" && rids().some(i => !r.p[i].gr) ? '<button class="b sm" data-a="answer">Reveal the answer now</button>' : ""}${r.stage === "answer" ? '<button class="b sm" data-a="undoAnswer">Take back answer</button><button class="b sm" data-a="board">Show standings only</button>' : '<button class="b sm ghost" data-a="cancelQ">Cancel this question</button>'}</div>` : ""}`);
    put("mu", [1, 2, 3, 4].map(m => `<button class="b ${G.mult === m ? "on" : ""}" aria-pressed="${G.mult === m}" data-a="mult" data-v="${m}">${m}x</button>`).join("") + `<span class="note">${G.mult === 1 ? "Closest team gains the points they played" : `Closest team gains ${G.mult} times the points they played`}</span>`);
    put("tb", G.timer ? "Stop timer" : "Start timer"); $("#tb").disabled = r?.stage !== "guess"; if (document.activeElement !== $("#ts")) $("#ts").value = G.cfg.timer;
    const missing = seats().filter(i => !claims["p" + i]), left = G.cfg.joinedOnly && missing.length ? `<p class="note" style="grid-column:1/-1">${missing.length === G.cfg.count ? "No one has joined yet." : `${G.cfg.count - missing.length} of ${G.cfg.count} joined.`} Players appear here as they join.</p>` : "";
    const resTxt = p => ({ win: "Won " + pts(p.d || 0), over: "Over, lost " + pts(-p.d), low: "Too low, lost " + pts(-p.d), last: "Lowest guess, lost " + pts(-p.d), skip: "No guess, lost " + pts(-p.d), lowbest: "Closest but too low, no change", safe: "Not closest, no change", none: "No guess, no change" }[p.res]), resCls = p => p.res === "win" ? "win" : p.d < 0 ? "lose" : "note";
    $("#tms").classList.toggle("list", many());
    put("tms", ids().map(i => {
      const out = r && r.stage !== "wager" && r.p[i].w == null, p = out ? null : r?.p[i], on = online["p" + i], cl = claims["p" + i];
      const line = (lab, v, rev, wait, k, can, show) => `<div class="ln"><span>${lab}</span><span class="v num ${v == null ? "wait" : ""}">${v ?? wait}</span><span class="row" style="flex-wrap:nowrap">${can ? `<button class="b sm ghost" data-a="${v == null ? "force" : "redo"}${k}" data-v="${i}">${v == null ? "Enter" : "Redo"}</button>` : ""}${show ? (rev ? `<button class="b sm" data-a="hide${k}" data-v="${i}">Hide</button>` : `<button class="b sm go" data-a="rev${k}" data-v="${i}">Reveal</button>`) : ""}</span></div>`;
      const done = r && /locked|answer/.test(r.stage);
      if (many()) {
        const btn = (k, v, rev, show) => show ? `<button class="b sm ${rev ? "" : "go"}" data-a="${rev ? "hide" : "rev"}${k}" data-v="${i}" aria-label="${rev ? "Hide" : "Reveal"} ${esc(G.cfg.names[i])} ${k === "W" ? "points" : "guess"}">${rev ? "Hide" : "Reveal"}</button>` : "";
        return `<div class="tr" style="--c:${COLORS[i]}"><span class="dot ${on ? "on" : ""}" title="${on ? "Connected" : "Offline"}"></span><span class="nm">${esc(G.cfg.names[i])}${p?.res ? `<small class="${resCls(p)}">${resTxt(p)}</small>` : out ? '<small class="note">Joins next question</small>' : ""}</span><b class="num">${num0(G.banks[i])}${G.banks[i] === top ? " ★" : ""}</b>
          <span class="num pr">${p ? (p.w == null ? '<i class="note">Choosing…</i>' : num0(p.w)) : ""}${btn("W", p?.w, p?.wr, p && p.w != null)}</span><span class="num pr">${p && r.stage !== "wager" ? (p.g == null ? `<i class="note">${done ? "No guess" : "Guessing…"}</i>` : esc(fmtVal(p.g, findQ(r)))) : ""}${btn("G", p?.g, p?.gr, p && done)}</span><button class="b sm ghost" data-a="more" data-v="${i}">More</button></div>`;
      }
      return `<div class="tm" style="--c:${COLORS[i]}"><div class="row" style="flex-wrap:nowrap"><span class="dot ${on ? "on" : ""}"></span><span class="nm">${esc(G.cfg.names[i])}</span><span class="note">${on ? "Connected" : cl ? "Offline" : "Not joined"}</span></div>
      <div class="row"><span class="bk num">${num0(G.banks[i])}</span>${G.banks[i] === top ? '<span class="tag n">Leader</span>' : ""}<span style="flex:1"></span><button class="b sm ghost" data-a="bank" data-v="${i}">Edit</button><button class="b sm ghost" data-a="more" data-v="${i}">More</button></div>
      ${p ? line("Playing", p.w == null ? null : num0(p.w), p.wr, "Choosing…", "W", r.stage === "wager" && !p.wr, p.w != null) + (r.stage === "wager" ? "" : line("Guess", p.g == null ? null : esc(fmtVal(p.g, findQ(r))), p.gr, done ? "No guess" : "Guessing…", "G", !p.gr && r.stage !== "answer", done)) + (done && !(p.wr && p.gr) ? `<button class="b go" data-a="revB" data-v="${i}">Reveal all</button>` : "") + (p.res ? `<div class="${resCls(p)}"><b>${resTxt(p)}</b></div>` : "") : out ? '<div class="note">Joined late. Plays from the next question.</div>' : ""}</div>`;
    }).join("") + left);
    const rows = displays || [{ id: "main", label: "Game screen" }];
    put("scr", `<h2>Send to screens</h2>${rows.map(d => sw("disp:" + d.id, !!(wins[d.id] && !wins[d.id].closed), esc(d.label))).join("")}
      <p class="note">${displays ? "If a screen opens in a window, click it once to fill the screen." : "Drag the window to your TV or projector, then click it once to fill the screen."}</p>
      <div class="row">${"getScreenDetails" in window ? '<button class="b sm" data-a="detect">Find connected displays</button>' : ""}</div>
      <div class="row"><button class="b sm" data-a="copyscr">Copy link for a smart TV or another computer</button></div>`);
    const opt = l => l.map(([id, n]) => `<option value="${esc(id)}"${id === G.cfg.song ? " selected" : ""}>${esc(n)}</option>`).join(""), yours = [...Tunes.shared, ...Tunes.mine], own = G.cfg.song.startsWith("my:");
    put("mz", `<div class="blk"><h2 style="margin:0">Music</h2><select class="sel" id="sg" aria-label="Song"><optgroup label="Built in">${opt(Tunes.builtIn)}</optgroup>${yours.length ? `<optgroup label="Your music">${opt(yours)}</optgroup>` : ""}</select>
      <div class="row"><button class="b sm ${G.music ? "" : "go"}" data-a="music">${G.music ? "Stop music" : "Play music"}</button><button class="b sm" data-a="addsong">Add music</button>${own ? '<button class="b sm ghost" data-a="delsong">Remove this song</button>' : ""}</div>${own ? `<p class="note">${G.cfg.audio === "screen" ? "Sound is set to the game screen. This song only plays there if that screen is on this computer." : "This song is saved in this browser on this computer."}</p>` : ""}</div>`);
    if ($("#sg").value !== G.cfg.song && [...$("#sg").options].some(o => o.value === G.cfg.song)) $("#sg").value = G.cfg.song;
    const nm = G.cfg.nameMode;
    put("jn", `<div class="blk"><h2 style="margin:0">Joining the game</h2><div class="jq">${qrSvg(joinUrl())}<div><span class="note">Room code</span><b>${esc(G.code)}</b><button class="b sm" data-a="copy">Copy join link</button></div></div>
      ${sw("showCode", G.cfg.showCode, "Show QR and room code on screen")}${sw("nameMode:typed", nm === "typed", "Players type their own names")}${sw("nameMode:code", nm === "code", "Give everyone a fun code name")}${sw("joinedOnly", G.cfg.joinedOnly, "Leave out seats nobody joined")}
      <p class="note">${nm === "typed" ? "Players type a name when they join. You can fix any name in Settings." : nm === "code" ? "Each device is given a name when it joins." : "Players pick from the names in Settings."}${G.cfg.joinedOnly ? "" : " Every seat plays, so you can enter answers for a team with no device."}</p></div>`);
  }

  /* ----- dialogs ----- */
  const dlg = $("#dlg");
  const form = (title, body, submit, extra = "") => {
    dlg.innerHTML = `<h2>${title}</h2><form>${body}<div class="err" role="alert"></div><div class="row">${extra}<span style="flex:1"></span><button type="button" class="b ghost" data-x>Cancel</button><button class="b go">${submit[0]}</button></div></form>`;
    const f = $("form", dlg); $("[data-x]", dlg).onclick = () => dlg.close();
    f.onsubmit = e => { e.preventDefault(); const er = submit[1](f, e.submitter); if (er) $(".err", dlg).textContent = er; else if (er !== false) dlg.close(); };
    if (!dlg.open) dlg.showModal(); const i = $("input,textarea", f); if (i) { i.focus(); i.select?.(); } return f;
  };
  const ask = (t, msg, ok, fn) => form(t, `<p>${msg}</p>`, [ok, () => { fn(); }]);
  const toast = m => { $(".toast")?.remove(); const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = m; document.body.append(t); setTimeout(() => t.remove(), 2200); };
  const num = v => { const s = String(v).replace(/[$,%\s]/g, ""); return s === "" ? NaN : Number(s); };
  const editQ = id => {
    const s = set(), q = s.questions.find(q => q.id === id) || (R()?.qid === id && lib.sets[R().setId]?.questions.find(q => q.id === id)), scored = q && R()?.qid === id && R().stage === "answer";
    const f = form(q ? "Edit question" : "Add question", `<label class="fld">Question<textarea name="t" rows="3" required>${esc(q?.text)}</textarea></label>
      <div class="two"><label class="fld">Answer (a number)<input name="a" inputmode="decimal" autocomplete="off" required value="${esc(q?.answer)}"></label><label class="fld">Unit (optional)<input name="u" placeholder="feet, miles, people" value="${esc(q?.unit)}"></label></div>
      <label class="fld">Show as<select name="f"><option value="num">Number: 1,969</option><option value="money">Dollars: $1,969</option><option value="year">Year: 1969</option><option value="pct">Percent: 62%</option></select></label>
      <label class="fld">Host note (optional, only you see it)<input name="nt" value="${esc(q?.note)}"></label>
      <label class="row"><input type="checkbox" name="z" ${s.finalId === id && q ? "checked" : ""}> Save this one for the final question</label>${scored ? '<p class="note">This answer has already been scored. To rescore after a change, use "Take back answer" and reveal it again.</p>' : ""}`,
      ["Save", (f, by) => {
        const a = num(f.a.value); if (!f.t.value.trim()) return "Type a question."; if (!isFinite(a) || a < 0) return "The answer needs to be a number, zero or higher.";
        const v = { text: f.t.value.trim(), answer: a, fmt: f.f.value, unit: f.u.value.trim(), note: f.nt.value.trim() }; let t = q;
        if (q) Object.assign(q, v); else s.questions.push(t = { id: uid(), ...v });
        if (f.z.checked) s.finalId = t.id; else if (s.finalId === t.id) s.finalId = null;
        saveLib(); push(); if (by?.name === "more") { editQ(null); return false; }
      }], q ? `<button type="button" class="b red" id="del" ${R()?.qid === id && live() ? "disabled" : ""}>Delete</button>` : '<button class="b" name="more">Save and add another</button>');
    f.f.value = q?.fmt || "num"; f.t.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } };
    if ($("#del")) $("#del").onclick = () => ask("Delete this question?", esc(q.text), "Delete", () => { s.questions = s.questions.filter(x => x !== q); if (s.finalId === id) s.finalId = null; if (G.nextId === id) G.nextId = null; saveLib(); push(); });
  };
  const switchSet = id => { lib.active = id; G.nextId = null; G.lastId = null; saveLib(); push(); };
  const addSet = x => { const id = uid(); lib.sets[id] = x; switchSet(id); };
  const manage = () => {
    const s = set(), busy = live() ? "disabled" : "";
    const f = form("Manage question sets", `<label class="fld">Name of this set<input name="n" value="${esc(s.name)}"></label>
      <div class="row"><button type="button" class="b" id="m1" ${busy}>New empty set</button><button type="button" class="b" id="m2" ${busy}>Duplicate this set</button><button type="button" class="b" id="m3" ${busy || (Object.keys(lib.sets).length < 2 ? "disabled" : "")}>Delete this set</button></div>
      <div class="row"><button type="button" class="b" id="m4">Save to a file</button><button type="button" class="b" id="m5" ${busy}>Open a file</button><input type="file" id="mf" accept=".json,.csv,.txt" hidden></div>
      <p class="note">Open a file takes a saved set, or a spreadsheet saved as CSV with the question in the first column and the answer in the second.</p>`, ["Done", f => { s.name = f.n.value.trim() || "Untitled set"; saveLib(); push(); }]);
    const named = () => { s.name = f.n.value.trim() || s.name; };
    $("#m1").onclick = () => { named(); addSet({ name: "New set", questions: [], finalId: null }); manage(); };
    $("#m2").onclick = () => { named(); const c = JSON.parse(JSON.stringify(s)); c.name += " (copy)"; c.questions.forEach(q => { const o = q.id; q.id = uid(); if (c.finalId === o) c.finalId = q.id; }); addSet(c); manage(); };
    $("#m3").onclick = () => ask("Delete this set?", `“${esc(s.name)}” and its ${s.questions.length} questions will be gone for good.`, "Delete", () => { delete lib.sets[lib.active]; switchSet(Object.keys(lib.sets)[0]); });
    $("#m4").onclick = () => { named(); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: "application/json" })); a.download = s.name.replace(/[^\w -]/g, "") + ".json"; a.click(); };
    $("#m5").onclick = () => $("#mf").click();
    $("#mf").onchange = async e => {
      const file = e.target.files[0]; if (!file) return; const txt = await file.text(); let qs = [], fin = null, name = file.name.replace(/\.\w+$/, "");
      try {
        if (/^\s*\{/.test(txt)) { const j = JSON.parse(txt); name = String(j.name || name); (j.questions || []).forEach(q => { const n = { id: uid(), text: String(q.text || ""), answer: num(q.answer), fmt: ["money", "year", "pct"].includes(q.fmt) ? q.fmt : "num", unit: String(q.unit || ""), note: String(q.note || "") }; if (n.text && n.answer >= 0) { qs.push(n); if (q.id && q.id === j.finalId) fin = n.id; } }); }
        else csv(txt).forEach(c => { const a = num(c[1] ?? ""); if (c[0]?.trim() && a >= 0) qs.push({ id: uid(), text: c[0].trim(), answer: a, fmt: /\$/.test(c[1]) ? "money" : /%/.test(c[1]) ? "pct" : /what year/i.test(c[0]) ? "year" : "num", unit: (c[2] || "").trim() }); });
      } catch { }
      if (!qs.length) { $(".err", dlg).textContent = "No questions found in that file."; return; }
      addSet({ name, questions: qs, finalId: fin }); dlg.close(); toast(`Added ${qs.length} questions`);
    };
  };
  const csv = t => { const rows = []; let row = [], c = "", q = false; for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"') q = true; else if (x === "," || x === "\t") { row.push(c); c = ""; } else if (x === "\n") { row.push(c.replace(/\r$/, "")); rows.push(row); row = []; c = ""; } else c += x; } if (c || row.length) { row.push(c.replace(/\r$/, "")); rows.push(row); } return rows; };
  const settings = () => {
    const c = G.cfg, busy = live() ? "disabled" : "", nms = [...c.names];
    const f = form("Settings", `<div class="two"><label class="fld">Game title<input name="title" maxlength="40" value="${esc(c.title)}"></label><label class="fld">Line under the title<input name="sub" maxlength="90" value="${esc(c.sub)}"></label></div>
      <label class="fld">Number of players or teams (2 to 100)<input name="count" type="number" min="2" max="100" ${busy} value="${c.count}"></label><p class="note" id="cn"></p>
      <div class="fld">Names${c.nameMode === "host" ? "" : `<span class="note">${c.nameMode === "typed" ? "Players are typing their own names. Fix one here if you need to." : "Fun code names are on. Change any of them here."}</span>`}<div class="two" id="nms"></div></div>
      <div class="two"><label class="fld">Starting points<input name="start" inputmode="numeric" value="${c.start}"></label><label class="fld">Fewest points to play<input name="min" inputmode="numeric" ${busy} value="${c.min}"></label></div>
      <p class="note">New starting points apply when you click New game. To change a score mid-game, click Edit on that team.</p>
      <fieldset><legend>Discourage playing it safe</legend><label class="fld">Low guesses<select name="rule" ${busy}><option value="off">Low guesses are always safe</option><option value="low">A guess that's too low loses its points</option><option value="last">The lowest guess loses its points (3 or more teams)</option><option value="both">Both: too low, and the lowest guess</option></select></label>
      <div class="two"><label class="fld">Too low is under this percent of the answer<input name="pct" type="number" min="1" max="99" ${busy} value="${c.pct}"></label><label class="fld">For year questions, more than this many years early<input name="yr" type="number" min="1" max="1000" ${busy} value="${c.yr}"></label></div>
      <label class="fld">Raise the fewest points to play after every question by<input name="rise" inputmode="numeric" ${busy} value="${c.rise}"></label><p class="note">When a low-guess rule is on, not guessing also loses. The closest team never loses points, but a guess that's too low can't win any.</p></fieldset>
      <div class="two"><label class="fld">Music level<input name="mvol" type="range" min="0" max="100" value="${c.mvol}"></label><label class="fld">Overall volume<input name="vol" type="range" min="0" max="100" value="${c.vol}"></label></div>
      <label class="fld">Play sound from<select name="audio"><option value="host">This computer</option><option value="screen">The game screen</option></select></label>`,
      ["Save", f => {
        const n = k => num(f[k].value), whole = (v, lo, hi = 1e12) => Number.isInteger(v) && v >= lo && v <= hi, start = n("start"), min = n("min"), count = n("count"), pct = n("pct"), yr = n("yr"), rise = n("rise");
        if (!whole(count, 2, 100)) return "The number of players needs to be from 2 to 100."; if (!whole(start, 1)) return "Starting points need to be a whole number above zero."; if (!whole(min, 1)) return "The fewest points to play needs to be a whole number above zero.";
        if (!whole(pct, 1, 99)) return "The too-low percent needs to be from 1 to 99."; if (!whole(yr, 1)) return "The number of years needs to be a whole number above zero."; if (!whole(rise, 0)) return "The raise needs to be a whole number, zero or higher.";
        const fresh = G.phase === "title" && !G.played.length; keep();
        Object.assign(c, { title: f.title.value.trim() || DEF.title, sub: f.sub.value.trim(), count, names: nms.map((x, i) => x.trim() || teamName(i)), start, min, rule: f.rule.value, pct, yr, rise, mvol: +f.mvol.value, audio: f.audio.value, vol: +f.vol.value });
        if (fresh) G.banks = fill(() => start); push();
      }], '<button type="button" class="b" id="rc" ' + busy + '>New room code</button>' + (PRACTICE ? "" : '<button type="button" class="b ghost" id="so">Sign out</button>'));
    const keep = () => $$("[data-n]", f).forEach(e => nms[+e.dataset.n] = e.value);
    const boxes = () => { keep(); const n = Math.min(MAXP, Math.max(0, Math.floor(+f.count.value) || 0)); $("#nms").innerHTML = Array.from({ length: n }, (_, i) => `<input data-n="${i}" maxlength="22" aria-label="Name ${i + 1}" value="${esc(nms[i])}">`).join(""); $("#cn").textContent = n > 95 ? "Firebase's free plan allows 100 connections in total, and this page and each game screen use one too. Plan on about 95 players, or upgrade Firebase for more." : ""; };
    boxes(); f.count.oninput = boxes; f.audio.value = c.audio; f.rule.value = c.rule;
    $("#rc").onclick = () => { G.code = newCode(); claims = {}; joins = {}; online = {}; inputs = {}; G.seen = {}; G.raw = {}; dlg.close(); openRoom(); toast("New room code: " + G.code); };
    if ($("#so")) $("#so").onclick = () => Net.logout().then(() => location.reload());
  };
  const freeSeat = i => { Net.set(`rooms/${G.code}/claims/p${i}`, null); Net.set(`rooms/${G.code}/presence/p${i}`, null); };
  const more = i => {
    const r = R(), p = r?.p[i], n = esc(G.cfg.names[i]), W = r?.stage === "wager" && !p.wr, Gs = r && /guess|locked/.test(r.stage) && !p.gr && p.w != null;
    form(n, `<label class="fld">Name<input name="n" maxlength="22" value="${n}"></label><label class="fld">Points<input name="v" inputmode="numeric" value="${G.banks[i]}"></label>
      <div class="row">${W ? `<button type="button" class="b" data-do="W">${p.w == null ? "Enter" : "Redo"} points to play</button>` : ""}${Gs ? `<button type="button" class="b" data-do="G">${p.g == null ? "Enter" : "Redo"} guess</button>` : ""}${claims["p" + i] ? '<button type="button" class="b" data-do="kick">Free seat</button>' : ""}<button type="button" class="b red" data-do="gone">Remove from game</button></div>
      <p class="note">Free seat keeps their score and lets another device take over. Remove takes them out and resets their score.</p>`,
      ["Save", f => { const v = num(f.v.value); if (!(Number.isInteger(v) && v >= 0)) return "Enter a whole number, zero or higher."; G.cfg.names[i] = f.n.value.trim() || G.cfg.names[i]; setScore(i, v); push(); }]);
    $$("[data-do]", dlg).forEach(b => b.onclick = () => {
      const d = b.dataset.do; dlg.close();
      if (d === "W" || d === "G") return p[d.toLowerCase()] == null ? force(i, d) : A["redo" + d](i);
      if (d === "gone") { delete claims["p" + i]; delete G.seen[i]; delete G.raw[i]; G.banks[i] = G.cfg.start; if (live()) Object.assign(p, { w: null, g: null, wr: false, gr: false }); push(); } freeSeat(i);
    });
  };
  const setScore = (i, n) => { const p = R()?.p[i]; if (G.banks[i] === n) return; G.banks[i] = n; if (p && R().stage === "wager") p.w = n ? (p.w === 0 ? null : p.w) : 0; };
  const force = (i, k) => {
    const w = k === "W", b = G.banks[i], lo = minBet(b, minNow()), hi = maxBet(b, minNow(), R().final);
    form(`Enter ${esc(G.cfg.names[i])}'s ${w ? "points" : "guess"}`, `<label class="fld">${w ? `From ${pts(lo)} to ${pts(hi)}` : "A number"}<input name="v" inputmode="decimal" autocomplete="off"></label>`, ["Lock it in", f => {
      const v = num(f.v.value), r = R(); if (!r) return; if (w ? !(Number.isInteger(v) && v >= lo && v <= hi) : !(v >= 0 && isFinite(v))) return w ? `Enter a whole number from ${pts(lo)} to ${pts(hi)}.` : "Enter a number, zero or higher.";
      if (w) r.p[i].w = v; else setGuess(i, v); sendInput(i); push("lock");
    }]);
  };

  /* ----- extra screens ----- */
  const detect = async () => {
    try { const d = await getScreenDetails(); const read = () => { displays = d.screens.map((s, n) => ({ id: "d" + n, s, label: (s.label || "Display " + (n + 1)) + (s === d.currentScreen ? " (this monitor)" : "") })); draw(); }; d.onscreenschange = read; read(); return true; }
    catch { toast("Allow window management in the browser to find displays."); return false; }
  };
  const present = id => {
    const w = wins[id]; if (w && !w.closed) { w.close(); delete wins[id]; return draw(); }
    const s = displays?.find(d => d.id === id)?.s;
    wins[id] = window.open("?screen&room=" + G.code, "lii-" + id, s ? `popup,left=${s.availLeft},top=${s.availTop},width=${s.availWidth},height=${s.availHeight}${s.isPrimary && displays.length > 1 ? "" : ",fullscreen"}` : "popup,width=1280,height=720");
    if (!wins[id]) toast("The browser blocked the window. Allow pop-ups for this site, then try again."); draw();
  };
  if ("permissions" in navigator && "getScreenDetails" in window) navigator.permissions.query({ name: "window-management" }).then(p => p.state === "granted" && detect(), () => { });

  /* ----- clicks, dragging, timer ----- */
  const copy = (t, m) => navigator.clipboard?.writeText(t).then(() => toast(m), () => toast(t)) ?? toast(t);
  app.addEventListener("click", e => {
    Snd.unlock(); const b = e.target.closest("[data-a]"); if (!b || b.disabled) return; const [a, x] = b.dataset.a.split(":"), v = b.dataset.v;
    const L = {
      step: () => step()[1]?.(), copy: () => copy(joinUrl(), "Join link copied"), copyscr: () => copy(base() + "?screen&room=" + G.code, "Screen link copied"), settings, addsong: () => $("#af").click(), delsong: () => ask("Remove this song?", esc(Tunes.mine.find(x => x[0] === G.cfg.song)?.[1] || "") + " will be removed from this browser.", "Remove", async () => { const id = G.cfg.song; G.cfg.song = "prime"; push(); await Tunes.remove(id); draw(); }), sets: manage, addq: () => editQ(null), edit: () => editQ(v), detect, disp: () => present(x),
      new: () => ask("Start a new game?", "Every score goes back to the starting points and all questions become unplayed.", "New game", A.newGame),
      next: () => { if (v === R()?.qid && live()) return; G.nextId = v; push(); }, mult: () => A.mult(+v), revW: () => A.revW(+v), revG: () => A.revG(+v), revB: () => A.revB(+v), hideW: () => A.hideW(+v), hideG: () => A.hideG(+v), redoW: () => A.redoW(+v), redoG: () => A.redoG(+v), forceW: () => force(+v, "W"), forceG: () => force(+v, "G"),
      more: () => more(+v), nameMode: () => A.nameMode(x),
      bank: () => form(`${esc(G.cfg.names[v])}'s score`, `<label class="fld">Points<input name="v" inputmode="numeric" value="${G.banks[v]}"></label>`, ["Save", f => { const n = num(f.v.value); if (!(Number.isInteger(n) && n >= 0)) return "Enter a whole number, zero or higher."; setScore(+v, n); push(); }])
    };
    (L[a] || A[a])?.();
  });
  $("#mz").addEventListener("change", e => { if (e.target.id === "sg") { G.cfg.song = e.target.value; push(); } });
  $("#af").onchange = async e => {
    const files = [...e.target.files]; e.target.value = ""; let last, bad = 0;
    for (const f of files) { if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(f.name)) { bad++; continue; } try { last = await Tunes.add(f); } catch { bad++; } }
    if (last) { G.cfg.song = last; push(); } toast(bad ? `${bad} file${bad > 1 ? "s" : ""} couldn't be added. Use MP3, M4A or WAV files.` : files.length > 1 ? `Added ${files.length} songs` : "Song added");
  };
  Tunes.load().then(() => { if (G.cfg.song.startsWith("my:") && !Tunes.mine.some(x => x[0] === G.cfg.song)) G.cfg.song = "prime"; draw(); });
  $("#ss").onchange = e => switchSet(e.target.value);
  $("#ts").onchange = e => { G.cfg.timer = Math.min(600, Math.max(3, Math.round(+e.target.value) || 30)); e.target.value = G.cfg.timer; push(); };
  const ql = $("#ql"), clr = () => $$(".ov-a,.ov-b", ql).forEach(x => x.classList.remove("ov-a", "ov-b"));
  const move = (id, to) => { const qs = set().questions, f = qs.findIndex(q => q.id === id); const [q] = qs.splice(f, 1); if (to > f) to--; qs.splice(to, 0, q); saveLib(); push(); };
  ql.addEventListener("dragstart", e => { const q = e.target.closest?.(".q"); if (!q) return; dragging = q.dataset.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragging); q.classList.add("dragging"); });
  ql.addEventListener("dragover", e => { const q = e.target.closest(".q"); if (!dragging || !q) return; e.preventDefault(); clr(); const b = q.getBoundingClientRect(); q.classList.add(e.clientY > b.top + b.height / 2 ? "ov-b" : "ov-a"); });
  ql.addEventListener("drop", e => { const q = e.target.closest(".q"); if (!dragging || !q) return; e.preventDefault(); const after = q.classList.contains("ov-b"), id = dragging; dragging = null; cache.ql = ""; move(id, set().questions.findIndex(x => x.id === q.dataset.id) + (after ? 1 : 0)); });
  ql.addEventListener("dragend", () => { dragging = null; cache.ql = ""; draw(); });
  ql.addEventListener("keydown", e => { const id = e.target.dataset?.grip, d = { ArrowUp: -1, ArrowDown: 2 }[e.key]; if (!id || !d) return; e.preventDefault(); const i = set().questions.findIndex(q => q.id === id) + d; if (i >= 0 && i <= set().questions.length) { move(id, i); $(`[data-grip="${id}"]`)?.focus(); } });
  let lastS = null, lastOpen = "";
  setInterval(() => {
    const open = Object.keys(wins).filter(k => !wins[k].closed).join(); if (open !== lastOpen) { lastOpen = open; draw(); }
    if (!G.timer) { put("tl", ""); lastS = null; return; }
    const s = Math.ceil((G.timer.end - Net.now()) / 1000); put("tl", String(Math.max(0, Math.min(s, G.timer.dur))));
    if (s <= 0) return A.lock(true);
    if (s !== lastS) { lastS = s; if (G.cfg.audio === "host") Snd.play(s <= 5 ? "tock" : "tick"); }
  }, 100);
  const added = (window.PACKS || []).filter(p => !lib.packs?.includes(p.id));
  if (added.length) {
    added.forEach(p => { const questions = p.q.map(([text, answer, fmt, unit, note]) => ({ id: uid(), text, answer, fmt, unit, note })); lib.sets[uid()] = { name: p.name, questions, finalId: questions[questions.length - 1].id }; });
    lib.packs = [...(lib.packs || []), ...added.map(p => p.id)]; saveLib();
  }
  Net.onConn(c => { connected = c; draw(); });
  try { await openRoom(); } catch (e) { app.innerHTML = `<div class="oops"><h1>Can't open the room</h1><p>${esc(e.message)}</p></div>`; }
}
