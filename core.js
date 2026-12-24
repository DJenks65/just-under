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
  setVol(v) { this.vol = v; if (this.m) this.m.gain.setTargetAtTime(v, this.c.currentTime, .05); },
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
  /* ----- Music: three original loops, no drum kit. Chosen in Settings. ----- */
  ep(m, t, len, v, bus, e) { // electric piano
    const c = this.c, f = this.hz(m), o = c.createOscillator(), md = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    o.frequency.value = f; md.frequency.value = f * 2; mg.gain.setValueAtTime(f * 1.1, t); mg.gain.exponentialRampToValueAtTime(f * .08, t + .5); md.connect(mg).connect(o.frequency);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(v * .35, t + len * .6); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g); g.connect(bus); if (e) g.connect(e); o.start(t); md.start(t); o.stop(t + len + .05); md.stop(t + len + .05);
  },
  low(m, t, len, v, bus) { this.tone(m, t, len, v, "triangle", { lp: 380, bus, a: .012, hold: 1 }); this.tone(m, t, len, v * .7, "sine", { bus, a: .012, hold: 1 }); },
  styles: {
    // After Hours: slow, confident groove in a minor key
    hours: { bpm: 90, swing: .2, ch: [[38, [57, 60, 64, 65]], [38, [57, 60, 64, 65]], [43, [57, 59, 65, 64]], [43, [57, 59, 62, 65]], [46, [57, 60, 62, 65]], [46, [57, 60, 62, 65]], [45, [55, 60, 62, 64]], [45, [55, 58, 61, 65]]],
      step(T, st, bar, root, ch, t, S, g, e, calm) {
        const b = { 0: [0, 3], 3: [0, 1.4], 6: [12, 1.2], 7: [7, 1.6], 10: [0, 2.4], 14: [10, 1.4] }[st]; if (b) T.low(root + b[0], t, S * b[1], .1, g);
        if (st === 0) ch.forEach(m => T.tone(m, t, S * 17, .02, "sawtooth", { lp: 620, a: .6, hold: 1, bus: g }));
        if (st === 3 || (st === 10 && bar % 2)) ch.forEach((m, k) => T.ep(m, t + k * .009, st === 3 ? 1.5 : .6, .085, g, e));
        if (calm) return;
        if (st === 4 || st === 12) { T.noise(t, .09, .1, 1900, 1500, { q: 2.5, peak: .04, bus: g }); T.noise(t + .012, .07, .06, 2600, 2000, { q: 2, peak: .04, bus: g }); }
        if (st % 2 === 0) T.noise(t, .045, st % 4 === 2 ? .022 : .01, 7500, 8500, { type: "highpass", peak: .1, bus: g });
        const l = bar % 4 === 1 ? { 6: 69, 8: 72, 11: 69 } : bar % 4 === 3 ? { 6: 67, 9: 65, 12: 62 } : {}; if (l[st]) T.tone(l[st], t, .32, .085, "sawtooth", { lp: 1300, bus: g, echo: e });
      } },
    // Slow Burn: warm and spacious
    burn: { bpm: 74, swing: .1, ch: [[41, [56, 60, 63, 67]], [46, [56, 60, 62, 65]], [39, [55, 58, 62, 65]], [44, [55, 60, 63, 67]]],
      step(T, st, bar, root, ch, t, S, g, e, calm) {
        if (st === 0 || st === 10) T.low(root, t, S * (st ? 5 : 9), .09, g);
        if (st === 0) ch.forEach(m => T.tone(m, t, S * 17, .024, "sawtooth", { lp: 700, a: .9, hold: 1, bus: g }));
        const arp = { 2: 0, 4: 1, 6: 2, 8: 3, 11: 2, 14: 1 }[st]; if (arp != null) T.ep(ch[arp] + (bar % 2 && st > 6 ? 12 : 0), t, 1.8, .11, g, e);
        if (!calm && st % 4 === 2) T.noise(t, .05, .013, 7500, 8500, { type: "highpass", peak: .1, bus: g });
      } },
    // Night Drive: sleek pulsing synth
    drive: { bpm: 104, swing: 0, ch: [[45, [57, 60, 64, 67]], [45, [57, 60, 64, 71]], [41, [57, 60, 64, 65]], [41, [57, 60, 64, 67]], [38, [57, 60, 62, 65]], [38, [57, 62, 64, 65]], [40, [57, 59, 62, 64]], [40, [56, 59, 62, 64]]],
      step(T, st, bar, root, ch, t, S, g, e, calm) {
        if (st % 2 === 0) T.low(root - (root > 43 ? 12 : 0) + (st === 14 ? 12 : 0), t, S * 1.6, st % 4 ? .045 : .06, g);
        if (st === 0) ch.forEach(m => T.tone(m, t, S * 17, .04, "sawtooth", { lp: 1100, a: .4, hold: 1, bus: g }));
        const open = 1100 + 1500 * (.5 - .5 * Math.cos((bar * 16 + st) / 128 * 2 * Math.PI));
        if (!calm || st % 4 === 0) T.tone(ch[[0, 2, 1, 3, 2, 1, 3, 2][st % 8]] + (st % 8 > 4 ? 12 : 0), t, .32, .2, "sawtooth", { lp: open, bus: g, echo: e });
        if (!calm && st % 4 === 2) T.noise(t, .04, .018, 7500, 8500, { type: "highpass", peak: .1, bus: g });
      } }
  },
  ahead: 1.3,
  music(on, style = "hours", calm = false) {
    if (!this.c) return; if (!this.styles[style]) style = "hours";
    if (this.mus && on && this.mus.style === style) { this.mus.calm = calm; this.mus.g.gain.setTargetAtTime(calm ? .55 : .95, this.c.currentTime, .8); return; }
    if (this.mus) { const b = this.mus; this.mus = null; clearInterval(b.iv); b.g.gain.cancelScheduledValues(0); b.g.gain.setTargetAtTime(0, this.c.currentTime, .35); setTimeout(() => { b.g.disconnect(); b.e.disconnect(); }, 2500); }
    if (!on) return;
    const g = this.c.createGain(); g.gain.value = .0001; g.gain.setTargetAtTime(calm ? .55 : .95, this.c.currentTime, .5); g.connect(this.m);
    const e = this.c.createGain(); e.gain.value = .8; e.connect(this.echo);
    const sty = this.styles[style], b = this.mus = { g, e, i: 0, next: this.c.currentTime + .1, style, calm }, S = 60 / sty.bpm / 4;
    const run = () => { while (b.next < this.c.currentTime + this.ahead) { const st = b.i % 16, bar = Math.floor(b.i / 16), [root, ch] = sty.ch[bar % sty.ch.length]; sty.step(this, st, bar % 8, root, ch, Math.max(b.next, this.c.currentTime) + (st % 2 ? S * sty.swing : 0), S, g, e, b.calm); b.next += S; b.i++; } };
    run(); b.iv = setInterval(run, 150);
  }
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
