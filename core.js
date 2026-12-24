/* Shared pieces: helpers, connection layer, sound, QR code */
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const num0 = n => Math.round(n).toLocaleString("en-US");
const pts = n => num0(n) + (Math.abs(Math.round(n)) === 1 ? " point" : " points");
const fmtVal = (v, q) => {
  if (v == null) return "No guess";
  const f = q.fmt === "year" ? String(v) : Number(v).toLocaleString("en-US", { maximumFractionDigits: 4 });
  return (q.fmt === "money" ? "$" : "") + f + (q.fmt === "pct" ? "%" : "") + (q.unit ? " " + q.unit : "");
};
const COLORS = ["#c4402f", "#2b6cb3", "#2a7a5f", "#7b4cae", ...Array.from({ length: 96 }, (_, i) => `hsl(${Math.round((i * 137.5 + 24) % 360)} 48% ${[34, 40, 29][i % 3]}%)`)];
const MAXP = 100;
const LOCK = '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><path class="shackle" d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="4" y="11" width="16" height="11" rx="2.5" fill="currentColor"/></svg>';
const minBet = (bank, min) => Math.min(min, bank);
const maxBet = (bank, min, final) => final ? bank : Math.min(bank, Math.max(min, Math.floor(bank / 2)));
/* The "too low" line for one question: year questions use a number of years, everything else a percent of the answer */
const tooLow = (g, a, fmt, rule) => fmt === "year" ? g < a - rule.yr : g < a * rule.pct / 100;
const ruleText = (fmt, rule, n) => {
  if (!rule || rule.mode === "off") return "";
  const low = rule.mode !== "last" || n < 3, last = rule.mode !== "low" && n >= 3, bits = [];
  if (low) bits.push(fmt === "year" ? `more than ${rule.yr} years early` : `under ${rule.pct}% of the answer`); if (last) bits.push("the lowest guess");
  return "Loses points: over, " + (bits.length > 1 ? bits.join(", or ") : "or " + bits[0]);
};
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
};
const fit = (el, max, min, w, h) => {
  let s = max; el.style.fontSize = s + "px";
  while (s > min && (el.scrollWidth > w || el.scrollHeight > h)) { s -= Math.max(2, s * .04); el.style.fontSize = s + "px"; }
};
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Connection: Firebase when configured, otherwise this computer only ---------- */
const CFG = window.FIREBASE_CONFIG || {};
const PRACTICE = !CFG.apiKey;
const FB = "https://www.gstatic.com/firebasejs/10.12.2/";
const loadJs = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(Error("Couldn't reach Firebase. Check the internet connection.")); document.head.append(s); });

const LocalNet = {
  subs: [], pre: "lii-db:",
  async init() {
    this.ch = new BroadcastChannel("lii"); this.ch.onmessage = e => this.fire(e.data);
    addEventListener("storage", e => { if (e.key && e.key.startsWith(this.pre)) this.fire(e.key.slice(this.pre.length)); });
    try { this.uid = sessionStorage.liiUid || (sessionStorage.liiUid = uid()); } catch { this.uid = uid(); }
  },
  read(p) {
    const own = store.get(this.pre + p, null); if (own != null) return own;
    const out = {}; let any = false;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i), full = this.pre + p + "/";
      if (k.startsWith(full)) { out[k.slice(full.length)] = store.get(k, null); any = true; }
    }
    return any ? out : null;
  },
  fire(p) { this.subs.forEach(s => { if (p === s.p || p.startsWith(s.p + "/")) s.cb(this.read(s.p)); }); },
  on(p, cb) { const s = { p, cb }; this.subs.push(s); setTimeout(() => this.subs.includes(s) && cb(this.read(p))); return () => this.subs = this.subs.filter(x => x !== s); },
  async set(p, v) { if (v == null) localStorage.removeItem(this.pre + p); else store.set(this.pre + p, v); this.ch.postMessage(p); this.fire(p); },
  async update(b, o) { for (const k in o) await this.set(b + "/" + k, o[k]); },
  now: () => Date.now(),
  presence(p) { this.set(p, true); const f = () => this.set(p, null); addEventListener("pagehide", f); return () => { removeEventListener("pagehide", f); f(); }; },
  onConn(cb) { cb(true); }
};

const FireNet = {
  off: 0,
  async init(view) {
    await loadJs(FB + "firebase-app-compat.js");
    await Promise.all([loadJs(FB + "firebase-auth-compat.js"), loadJs(FB + "firebase-database-compat.js")]);
    // A separate app name per role keeps the host's sign-in apart from players in the same browser.
    this.app = firebase.initializeApp(CFG, view); this.auth = this.app.auth(); this.db = this.app.database();
    this.db.ref(".info/serverTimeOffset").on("value", s => this.off = s.val() || 0);
    const user = await new Promise(r => { const u = this.auth.onAuthStateChanged(x => { u(); r(x); }); });
    if (user) this.uid = user.uid;
    else if (view !== "host") this.uid = (await this.auth.signInAnonymously()).user.uid;
  },
  async login(e, p) { this.uid = (await this.auth.signInWithEmailAndPassword(e, p)).user.uid; },
  logout() { return this.auth.signOut(); },
  on(p, cb, err) { const r = this.db.ref(p), f = s => cb(s.val()); r.on("value", f, err || (e => console.warn(p, e.message))); return () => r.off("value", f); },
  set(p, v) { return this.db.ref(p).set(v ?? null); },
  update(b, o) { return this.db.ref(b).update(o); },
  now() { return Date.now() + this.off; },
  presence(p) {
    const c = this.db.ref(".info/connected"), r = this.db.ref(p);
    const f = s => { if (s.val()) { r.onDisconnect().remove(); r.set(true); } };
    c.on("value", f); return () => { c.off("value", f); r.onDisconnect().cancel(); r.remove().catch(() => {}); };
  },
  onConn(cb) { this.db.ref(".info/connected").on("value", s => cb(!!s.val())); }
};
const Net = PRACTICE ? LocalNet : FireNet;

/* ---------- Sound: everything is synthesized, so there are no audio files ---------- */
const Snd = {
  vol: .8, step: 0,
  unlock() {
    if (!this.c) {
      this.c = new (window.AudioContext || window.webkitAudioContext)();
      this.m = this.c.createGain(); this.m.gain.value = this.vol;
      const lim = this.c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8;
      this.m.connect(lim).connect(this.c.destination);
      this.echo = this.c.createDelay(1); this.echo.delayTime.value = .29;
      const fb = this.c.createGain(), wet = this.c.createGain(); fb.gain.value = .32; wet.gain.value = .22;
      this.echo.connect(fb).connect(this.echo); this.echo.connect(wet).connect(this.m);
      const n = this.c.createBuffer(1, this.c.sampleRate, this.c.sampleRate), d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nb = n;
    }
    if (this.c.state === "suspended") this.c.resume();
  },
  setVol(v, m = this.mvol) { this.mvol = m; this.vol = v; if (this.m) this.m.gain.setTargetAtTime(v, this.c.currentTime, .05); },
  hz: m => 440 * 2 ** ((m - 69) / 12),
  tone(midi, at, len, vol, type = "sine", o = {}) {
    const c = this.c, t = at, g = c.createGain(), os = c.createOscillator(); os.type = type;
    os.frequency.setValueAtTime(this.hz(midi), t); if (o.to) os.frequency.exponentialRampToValueAtTime(this.hz(o.to), t + len);
    if (o.det) os.detune.value = o.det;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.a ?? .006));
    if (o.hold) g.gain.setValueAtTime(vol, t + len * .6);
    g.gain.exponentialRampToValueAtTime(.0001, t + len);
    let n = os; if (o.lp) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; n = os.connect(f); }
    n.connect(g); g.connect(o.bus || this.m); if (o.echo) g.connect(o.echo === true ? this.echo : o.echo);
    os.start(t); os.stop(t + len + .05);
  },
  noise(at, len, vol, f1, f2, o = {}) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true;
    f.type = o.type || "bandpass"; f.Q.value = o.q || 1.2; f.frequency.setValueAtTime(f1, at); f.frequency.exponentialRampToValueAtTime(f2, at + len);
    g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(vol, at + len * (o.peak ?? .3)); g.gain.exponentialRampToValueAtTime(.0001, at + len);
    s.connect(f).connect(g).connect(o.bus || this.m); s.start(at); s.stop(at + len + .02);
  },
  bell(m, t, v = .16, len = .9) { this.tone(m, t, len, v, "sine", { echo: true }); this.tone(m + 12, t, len * .5, v * .35, "triangle", { echo: true }); },
  chord(ms, t, len, v) { ms.forEach(m => { this.tone(m, t, len, v, "sawtooth", { lp: 2200, a: .02, hold: 1, det: -6 }); this.tone(m, t, len, v, "sawtooth", { lp: 2200, a: .02, hold: 1, det: 7 }); }); },
  play(name) {
    if (!this.c || this.c.state !== "running") return;
    const t = this.c.currentTime + .02, T = this;
    ({
      join() { T.bell(72, t, .12); T.bell(79, t + .09, .12); },
      start() { T.noise(t, 1.1, .3, 200, 5000, { peak: .8 }); T.chord([48, 60, 64, 67, 71], t + 1, 1.5, .045); [72, 76, 79, 84].forEach((m, i) => T.bell(m, t + 1 + i * .08, .13)); },
      question() { T.noise(t, .5, .22, 400, 3500); [67, 74, 79].forEach((m, i) => T.bell(m, t + .2 + i * .1, .13)); },
      lock() { T.noise(t, .05, .45, 2500, 900, { peak: .05 }); T.tone(50, t, .14, .3, "triangle"); T.noise(t + .1, .06, .5, 3200, 1200, { peak: .05 }); T.tone(57, t + .1, .16, .28, "triangle"); T.bell(81, t + .14, .06, .4); },
      wager() { T.noise(t, .16, .22, 1500, 4000); [84, 88, 91].forEach((m, i) => T.tone(m, t + .08 + i * .045, .25, .1, "triangle", { echo: true })); },
      guess() { T.noise(t, .2, .22, 900, 3000); T.tone(60, t + .1, .5, .2, "triangle"); T.bell(76, t + .12, .15, .7); },
      unlock() { [64, 69, 76].forEach((m, i) => T.bell(m, t + i * .11, .14, .6)); },
      mult() { [72, 76, 79, 84, 88].forEach((m, i) => T.tone(m, t + i * .055, .3, .1, "triangle", { echo: true })); },
      tick() { T.tone(83, t, .05, .13, "triangle"); T.noise(t, .025, .1, 3000, 2000, { peak: .05 }); },
      tock() { T.tone(88, t, .07, .2, "triangle"); T.tone(76, t, .07, .12, "triangle"); },
      timeup() { [0, .17, .34].forEach(d => T.chord([57, 64, 69], t + d, .15, .07)); T.tone(45, t + .34, .8, .22, "triangle"); },
      locked() { T.play("lock"); },
      answerWin() { T.noise(t, 1.1, .32, 180, 4500, { peak: .92 }); T.tone(40, t, 1.1, .12, "sawtooth", { to: 64, lp: 900, a: .8 }); T.chord([48, 55, 60, 64, 67], t + 1.1, .9, .045); T.bell(84, t + 1.1, .16); [72, 76, 79, 84, 88, 91].forEach((m, i) => T.bell(m, t + 2.4 + i * .075, .14)); T.chord([60, 64, 67, 72], t + 2.85, 1.2, .035); },
      answerLose() { T.noise(t, 1.1, .32, 180, 4500, { peak: .92 }); T.tone(40, t, 1.1, .12, "sawtooth", { to: 64, lp: 900, a: .8 }); T.chord([48, 55, 60, 63], t + 1.1, .9, .045); [67, 66, 65].forEach((m, i) => T.tone(m, t + 2.4 + i * .24, .24, .13, "sawtooth", { lp: 1100 })); T.tone(64, t + 3.12, .9, .14, "sawtooth", { lp: 900, to: 61 }); },
      final() { T.noise(t, 1.4, .4, 120, 6000, { peak: .92 }); T.tone(28, t, 1.4, .25, "sawtooth", { to: 52, lp: 700, a: 1 }); [[45, 57, 60, 64], [41, 57, 60, 65], [43, 59, 62, 67], [45, 61, 64, 69, 73]].forEach((c, i) => T.chord(c, t + 1.4 + i * .42, i === 3 ? 2.4 : .4, .05)); [81, 85, 88, 93].forEach((m, i) => T.bell(m, t + 2.7 + i * .09, .12, 1.4)); },
      winner() { T.noise(t, 2.2, .3, 150, 6000, { peak: .95 }); for (let i = 0; i < 16; i++) T.tone(55 + i, t + i * .137, .13, .07, "triangle"); const s = t + 2.2;[[48, 60, 64, 67], [53, 60, 65, 69], [55, 62, 67, 71], [48, 64, 67, 72, 76]].forEach((c, i) => T.chord(c, s + [0, .5, .85, 1.2][i], i === 3 ? 3 : .42, .05)); [72, 76, 79, 84, 88, 91, 96].forEach((m, i) => T.bell(m, s + 1.2 + i * .09, .13, 1.4)); [96, 91, 88, 91, 96, 100].forEach((m, i) => T.bell(m, s + 2.1 + i * .13, .08, 1)); }
    }[name] || (() => { }))();
  },
  /* ----- Music: three original beats, plus any songs the host adds ----- */
  kick(t, v, g, d) {
    const c = this.c, o = c.createOscillator(), a = c.createGain(); o.frequency.setValueAtTime(165, t); o.frequency.exponentialRampToValueAtTime(48, t + .09);
    a.gain.setValueAtTime(v, t); a.gain.setValueAtTime(v, t + .03); a.gain.exponentialRampToValueAtTime(.0001, t + .3); o.connect(a).connect(g); o.start(t); o.stop(t + .32);
    this.noise(t, .018, v * .5, 3500, 1200, { peak: .02, bus: g });
    if (d) { d.gain.setValueAtTime(.4, t); d.gain.linearRampToValueAtTime(1, t + .2); } // everything else dips for a moment, which gives the beat its bounce
  },
  clap(t, v, g, e) { v *= 1.9; [0, .011, .023].forEach(x => this.noise(t + x, .03, v * .8, 1700, 1300, { q: 1.1, peak: .03, bus: g })); this.noise(t + .03, .17, v, 1800, 1100, { q: .8, peak: .02, bus: g }); if (e) this.noise(t + .03, .1, v * .3, 1800, 1200, { q: .8, peak: .02, bus: e }); },
  snare(t, v, g) { v *= 1.5; this.tone(57, t, .12, v * .9, "triangle", { to: 48, bus: g, a: .002 }); this.noise(t, .17, v * 1.3, 2600, 1900, { q: .5, peak: .02, bus: g }); },
  hat(t, len, v, g) { this.noise(t, len, v * 4.5, 7500, 9500, { type: "highpass", q: .7, peak: .04, bus: g }); },
  syn(m, t, len, v, o) { // a synth note whose filter opens and closes
    v *= m > 54 ? 1.9 : .85; const c = this.c, f = c.createBiquadFilter(), a = c.createGain(); f.type = "lowpass"; f.Q.value = o.q ?? 3; f.frequency.setValueAtTime(o.from ?? 300, t); f.frequency.exponentialRampToValueAtTime(o.cut, t + (o.at ?? .012)); f.frequency.exponentialRampToValueAtTime(o.end ?? o.cut * .3, t + len);
    a.gain.setValueAtTime(.0001, t); a.gain.linearRampToValueAtTime(v, t + .006); a.gain.setValueAtTime(v, t + len * .55); a.gain.exponentialRampToValueAtTime(.0001, t + len);
    (o.det || [0]).forEach(x => { const w = c.createOscillator(); w.type = o.type || "sawtooth"; w.frequency.value = this.hz(m); w.detune.value = x; w.connect(f); w.start(t); w.stop(t + len + .03); });
    f.connect(a); a.connect(o.bus); if (o.e) a.connect(o.e);
  },
  styles: {
    // Prime Time: bright, bouncy dance track
    prime: { bpm: 122, swing: .12, ch: [[45, [57, 60, 64, 67]], [41, [57, 60, 64, 65]], [48, [55, 60, 64, 67]], [43, [55, 59, 62, 67]]],
      step(T, st, B, root, ch, t, S, g, e, d, calm) {
        const sec = B % 16 >> 2, full = !calm && sec !== 2;
        if (st % 4 === 0) T.kick(t, .62, g, d);
        if (st === 4 || st === 12) T.clap(t, calm ? .16 : .26, g, e);
        if (st % 4 === 2) T.hat(t, .11, .1, g); else if (st % 2) T.hat(t, .035, .045, g);
        const b = { 0: 0, 2: 12, 3: 0, 6: 12, 8: 0, 10: 12, 11: 7, 14: 12, 15: 10 }[st]; if (b != null) T.syn(root + b, t, S * 1.7, .17, { cut: 950, from: 220, q: 5, bus: d });
        const hit = B % 2 ? [0, 3, 6, 10, 13] : [3, 6, 11, 14]; if (hit.includes(st)) ch.forEach(m => T.syn(m + 12, t, .16, calm ? .022 : .038, { cut: 3200, det: [-9, 8], bus: d, e: full ? e : null }));
        if (st === 0) ch.forEach(m => T.syn(m, t, S * 16, .013, { cut: 900, from: 500, at: .4, end: 700, q: .5, det: [-6, 6], bus: d }));
        const L = [{ 0: 69, 3: 72, 6: 74, 8: 76, 11: 74, 14: 72 }, { 0: 69, 3: 72, 6: 69, 10: 67, 12: 69 }, { 0: 76, 3: 79, 6: 76, 8: 74, 11: 72, 14: 74 }, { 0: 74, 3: 71, 6: 74, 10: 79, 12: 78, 13: 79 }][B % 4];
        if (!calm && (sec === 1 || sec === 3) && L[st]) T.syn(L[st], t, S * 2.2, .075, { cut: 3600, type: "sawtooth", det: [-7, 0, 7], q: 2, bus: g, e });
        if (!calm && sec === 2) T.syn(ch[[0, 2, 1, 3][st % 4]] + 12, t, S * 1.2, .05, { cut: 900 + 170 * ((B % 4) * 16 + st) / 4, type: "square", bus: d, e });
        if (!calm && B % 8 === 7 && st >= 8) T.snare(t, .05 + (st - 8) * .016, g); if (!calm && B % 8 === 7 && st === 0) T.noise(t, S * 16, .07, 500, 7000, { peak: .95, bus: g });
      } },
    // Showdown: driving electro with big synth hits
    show: { bpm: 128, swing: 0, ch: [[38, [57, 62, 65, 69]], [34, [58, 62, 65, 70]], [41, [57, 60, 65, 69]], [36, [55, 60, 64, 67]]],
      step(T, st, B, root, ch, t, S, g, e, d, calm) {
        const sec = B % 16 >> 2;
        if (st % 4 === 0 || (st === 14 && B % 4 === 3)) T.kick(t, .64, g, d);
        if (st % 8 === 4) { T.clap(t, calm ? .15 : .24, g, e); if (!calm) T.snare(t, .1, g); }
        T.hat(t, st % 4 === 2 ? .09 : .028, st % 4 === 2 ? .09 : .04, g);
        const open = 500 + 1500 * (.5 - .5 * Math.cos(((B % 8) * 16 + st) / 128 * 2 * Math.PI)); if (st % 4) T.syn(root + [0, 0, 12, 0, 0, 0, 12, 10, 0, 0, 12, 0, 0, 7, 12, 10][st], t, S * .95, .14, { cut: open, from: 180, q: 7, bus: d });
        T.syn(root, t, S * .9, st % 4 ? 0.0001 : .1, { cut: 300, from: 150, q: 1, bus: d });
        const big = { 0: 5, 6: 2.4, 10: 3.6 }[st]; if (big && (st === 0 || !calm)) ch.forEach(m => T.syn(m, t, S * big, calm ? .02 : .04, { cut: 3000, from: 600, at: .03, det: [-11, 10], q: 1, bus: d, e: calm ? null : e }));
        const L = [{ 2: 74, 4: 77, 7: 76, 10: 74, 12: 72, 14: 74 }, { 2: 74, 4: 77, 7: 79, 10: 81, 14: 77 }, { 2: 81, 4: 79, 7: 77, 10: 76, 12: 77, 14: 79 }, { 2: 76, 4: 74, 7: 72, 10: 76, 12: 79 }][B % 4];
        if (!calm && sec % 2 && L[st]) T.syn(L[st], t, S * 1.9, .07, { cut: 4200, type: "square", det: [-6, 6], q: 2, bus: g, e });
        if (!calm && B % 8 === 7 && st >= 4) T.snare(t, .03 + st * .008, g);
      } },
    // Block Party: funky break with a rubbery bass line
    block: { bpm: 108, swing: .24, ch: [[40, [56, 62, 67, 71]], [40, [56, 62, 67, 71]], [45, [55, 61, 64, 71]], [40, [56, 62, 67, 71]]],
      step(T, st, B, root, ch, t, S, g, e, d, calm) {
        const sec = B % 16 >> 2;
        if ([0, 7, 10].includes(st) || (B % 4 === 3 && st === 13)) T.kick(t, .62, g, d);
        if (st === 4 || st === 12) { T.snare(t, .22, g); T.clap(t, .13, g, calm ? null : e); } if (!calm && (st === 9 || st === 15)) T.snare(t, .045, g);
        if (st % 2 === 0) T.hat(t, st === 14 ? .12 : .035, .07, g); else T.hat(t, .02, .03, g);
        const b = (B % 2 ? { 0: 0, 2: 12, 3: 10, 6: 7, 7: 10, 10: 12, 12: 0, 14: 3, 15: 4 } : { 0: 0, 3: 0, 5: 12, 6: 10, 8: 0, 10: 3, 11: 4, 14: 7 })[st]; if (b != null) T.syn(root + b, t, S * 1.35, .19, { cut: b === 12 ? 2400 : 1200, from: 260, q: 6, bus: d });
        const k = B % 2 ? [2, 5, 6, 11] : [2, 6, 9, 14]; if (k.includes(st)) ch.forEach(m => T.syn(m, t, .09, calm ? .025 : .042, { cut: 3800, type: "square", q: 4, bus: g }));
        const h = sec % 2 ? { 0: 1.4, 3: 1.4, 6: 3.5 } : B % 4 === 3 ? { 8: 1.2, 11: 1.2, 14: 1.8 } : {}; if (!calm && h[st] && (B % 2 === 0 || sec % 2 === 0)) ch.slice(1).forEach(m => T.syn(m + 5 * (st === 3), t, S * h[st], .05, { cut: 2800, from: 700, at: .04, det: [-8, 9], q: 1, bus: g, e }));
        const L = { 0: 67, 2: 69, 3: 71, 6: 74, 8: 71, 10: 69, 11: 67, 14: 64 }; if (!calm && sec % 2 && B % 2 && L[st]) T.syn(L[st], t, S * 1.6, .07, { cut: 3400, det: [-5, 5], q: 3, bus: g, e });
      } }
  },
  ahead: 1.3, mvol: .8, want: 0,
  level(calm) { return (calm ? .62 : 1) * this.mvol; },
  stop() {
    const b = this.mus; this.mus = null; if (!b) return;
    if (b.el) { let v = b.el.volume; const s = v / 12, iv = setInterval(() => { v -= s; if (v <= 0) { clearInterval(iv); b.el.pause(); b.el.src = ""; } else b.el.volume = v; }, 50); return; }
    clearInterval(b.iv); b.g.gain.cancelScheduledValues(0); b.g.gain.setTargetAtTime(0, this.c.currentTime, .2); setTimeout(() => { b.g.disconnect(); b.e.disconnect(); }, 2000);
  },
  music(on, style = "prime", calm = false) {
    if (!this.c) return; const own = /^(my|file):/.test(style); if (!own && !this.styles[style]) style = "prime";
    if (this.mus && on && this.mus.style === style) { const b = this.mus; b.calm = calm; if (b.el) b.el.volume = Math.min(1, this.vol * this.level(calm)); else b.g.gain.setTargetAtTime(this.level(calm) * .72, this.c.currentTime, .3); return; }
    if (on && own && this.want === style) return; // still loading
    this.stop(); this.want = 0; if (!on) return;
    if (own) {
      this.want = style; const fail = () => { if (this.want === style) { this.want = 0; this.music(true, "prime", calm); } }; // missing here? play a built-in track instead
      Tunes.url(style).then(u => { if (this.want !== style) return; if (!u) return fail(); const el = new Audio(u); el.loop = true; el.volume = Math.min(1, this.vol * this.level(calm)); el.onerror = () => { if (this.mus?.el === el) { this.mus = null; this.want = style; fail(); } }; this.want = 0; this.mus = { el, style, calm }; el.play().catch(() => { }); }, fail);
      return;
    }
    const c = this.c, g = c.createGain(), d = c.createGain(), e = c.createGain(); g.gain.value = .0001; g.gain.setTargetAtTime(this.level(calm) * .72, c.currentTime, .06); g.connect(this.m); d.connect(g); e.gain.value = .55; e.connect(this.echo);
    const sty = this.styles[style], b = this.mus = { g, e, d, i: 0, next: c.currentTime + .12, style, calm, beat: { bpm: sty.bpm, t0: Net.now() + 120 } }, S = 60 / sty.bpm / 4; this.echo.delayTime.value = S * 3;
    const run = () => { while (b.next < c.currentTime + this.ahead) { const st = b.i % 16, B = Math.floor(b.i / 16), [root, ch] = sty.ch[B % sty.ch.length]; if (b.next > c.currentTime - .02) sty.step(this, st, B, root, ch, Math.max(b.next, c.currentTime) + (st % 2 ? S * sty.swing : 0), S, g, e, d, b.calm); b.next += S; b.i++; } };
    run(); b.iv = setInterval(run, 150);
  }
};

/* Songs the host adds. Files are kept in this browser; songs in my-music.js travel with the game. */
const Tunes = {
  builtIn: [["prime", "Prime Time: bouncy dance"], ["show", "Showdown: driving electro"], ["block", "Block Party: funky break"]], mine: [],
  db() { return this._db ||= new Promise((ok, no) => { const r = indexedDB.open("just-under-music", 1); r.onupgradeneeded = () => r.result.createObjectStore("songs", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async tx(mode, f) { const db = await this.db(); return new Promise((ok, no) => { const t = db.transaction("songs", mode), r = f(t.objectStore("songs")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); },
  async load() { try { this.mine = (await this.tx("readonly", s => s.getAll())).map(x => [x.id, x.name]); } catch { this.mine = []; } },
  async add(file) { const id = "my:" + uid(), name = file.name.replace(/\.\w+$/, "").slice(0, 60); await this.tx("readwrite", s => s.put({ id, name, blob: file })); navigator.storage?.persist?.(); await this.load(); return id; },
  async remove(id) { await this.tx("readwrite", s => s.delete(id)); await this.load(); },
  get shared() { return (window.MY_MUSIC || []).filter(x => x?.file).map(x => ["file:" + x.file, x.name || x.file]); },
  async url(id) { if (id.startsWith("file:")) return id.slice(5); const r = await this.tx("readonly", s => s.get(id)); return r && URL.createObjectURL(r.blob); }
};

/* ---------- QR code (byte mode, medium error correction, up to 213 characters) ---------- */
function qrSvg(text) {
  const data = [...new TextEncoder().encode(text)], CAP = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213], EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], NB = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const v = CAP.findIndex(c => c >= data.length) + 1; if (!v) return "";
  const n = v * 4 + 17, ec = EC[v - 1], nb = NB[v - 1];
  let raw = (16 * v + 128) * v + 64; if (v > 1) { const a = Math.floor(v / 7) + 2; raw -= (25 * a - 10) * a - 55; if (v > 6) raw -= 36; }
  const total = raw >> 3, dcap = total - ec * nb, bits = [], put = (x, l) => { for (let i = l - 1; i >= 0; i--) bits.push(x >> i & 1); };
  put(4, 4); put(data.length, v < 10 ? 8 : 16); data.forEach(b => put(b, 8)); put(0, Math.min(4, dcap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(""), 2)); for (let p = 236; cw.length < dcap; p ^= 253) cw.push(p);
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = z << 1 ^ (z >>> 7) * 0x11d; z ^= (y >>> i & 1) * x; } return z; };
  const div = Array(ec).fill(0); div[ec - 1] = 1; for (let i = 0, r = 1; i < ec; i++, r = mul(r, 2)) for (let j = 0; j < ec; j++) { div[j] = mul(div[j], r); if (j + 1 < ec) div[j] ^= div[j + 1]; }
  const short = nb - total % nb, sl = Math.floor(total / nb), bl = []; let k = 0;
  for (let i = 0; i < nb; i++) { const d = cw.slice(k, k += sl - ec + (i < short ? 0 : 1)), r = Array(ec).fill(0); d.forEach(b => { const f = b ^ r.shift(); r.push(0); div.forEach((c, j) => r[j] ^= mul(c, f)); }); bl.push([d, r]); }
  const out = []; for (let i = 0; i <= sl - ec; i++) bl.forEach(b => i < b[0].length && out.push(b[0][i])); for (let i = 0; i < ec; i++) bl.forEach(b => out.push(b[1][i]));
  const M = Array.from({ length: n }, () => Array(n).fill(0)), F = Array.from({ length: n }, () => Array(n).fill(false)), set = (x, y, d) => { if (x >= 0 && y >= 0 && x < n && y < n) { M[y][x] = d ? 1 : 0; F[y][x] = true; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  [[3, 3], [n - 4, 3], [3, n - 4]].forEach(([x, y]) => { for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const d = Math.max(Math.abs(a), Math.abs(b)); set(x + a, y + b, d !== 2 && d !== 4); } });
  const al = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]][v - 1], L = al.length - 1;
  al.forEach((x, i) => al.forEach((y, j) => { if ((i === 0 && j === 0) || (i === 0 && j === L) || (i === L && j === 0)) return; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) set(x + a, y + b, Math.max(Math.abs(a), Math.abs(b)) !== 1); }));
  const fmtBits = m => { let r = m; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >>> 9) * 0x537; const b = (m << 10 | r) ^ 0x5412, g = i => b >> i & 1; for (let i = 0; i <= 5; i++) set(8, i, g(i)); set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, g(i)); for (let i = 0; i < 8; i++) set(n - 1 - i, 8, g(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, g(i)); set(8, n - 8, 1); };
  fmtBits(0);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >>> 11) * 0x1f25; const b = v << 12 | r; for (let i = 0; i < 18; i++) { const d = b >> i & 1, a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, d); set(c, a, d); } }
  let i = 0; for (let r = n - 1; r >= 1; r -= 2) { if (r === 6) r = 5; for (let q = 0; q < n; q++) for (let j = 0; j < 2; j++) { const x = r - j, y = (r + 1 & 2) === 0 ? n - 1 - q : q; if (!F[y][x]) { let d = i < out.length * 8 ? out[i >> 3] >> 7 - (i & 7) & 1 : 0; i++; if ((x + y) % 2 === 0) d ^= 1; M[y][x] = d; } } }
  let p = ""; M.forEach((row, y) => row.forEach((d, x) => { if (d) p += `M${x + 4} ${y + 4}h1v1h-1z`; }));
  return `<svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="QR code to join" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${p}" fill="#0d1024"/></svg>`;
}
