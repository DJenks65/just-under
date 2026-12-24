/* Phones and tablets */
"use strict";
function Player(room) {
  const app = $("#app");
  if (!room) {
    app.innerHTML = `<form class="pc"><h1>Join the game</h1><p>Enter the room code on the big screen.</p><input name="c" maxlength="4" autocomplete="off" autocapitalize="characters" aria-label="Room code" required><button class="cta">Join</button><a class="lnk" href="?host">Host a game</a></form>`;
    $("form").onsubmit = e => { e.preventDefault(); location.search = "?room=" + e.target.c.value.trim().toUpperCase(); }; return;
  }
  const P = `rooms/${room}/`, mem = { get: () => { try { return sessionStorage["lii-seat-" + room]; } catch { } }, set: v => { try { v == null ? sessionStorage.removeItem("lii-seat-" + room) : sessionStorage["lii-seat-" + room] = v; } catch { } } };
  // S = shared game state, Y = this player's own line, names = the list to pick from
  let S = null, Y = null, names = [], claims = null, mineClaim, me = mem.get(), mine = null, offs = [], offPres, offClaims, draft = "", key = "", html = "", err = "", conn = true, held = null, heldT, sent = null, q = "", renaming = false, busy = false;
  me = me == null ? null : +me;
  const watchClaims = on => { if (on && !offClaims) offClaims = Net.on(P + "claims", v => { claims = v || {}; draw(); }); if (!on && offClaims) { offClaims(); offClaims = null; claims = null; } };
  const seat = i => {
    me = i; mem.set(i); offs.forEach(f => f()); offs = []; offPres?.(); offPres = null; mine = Y = null; mineClaim = undefined; renaming = false; watchClaims(i == null);
    if (i == null) return;
    offs = [Net.on(P + "claims/p" + i, v => { mineClaim = v; if (v !== Net.uid) seat(null); else if (!offs.you) { offs.you = 1; listen(i); } draw(); })];
  };
  const listen = i => {
    offs.push(Net.on(P + "inputs/p" + i, v => { try { mine = JSON.parse(v); } catch { mine = null; } draw(); }), Net.on(P + "you/p" + i, v => { try { Y = JSON.parse(v); } catch { Y = null; } settle(); draw(); }));
    offPres = Net.presence(P + "presence/p" + i);
  };
  const claim = async i => { err = ""; try { if (claims?.["p" + i] && claims["p" + i] !== Net.uid) throw 0; await Net.set(P + "claims/p" + i, Net.uid); seat(i); } catch { err = "That team was just taken. Pick another."; } draw(); };
  // Typed names and code names: take any open seat. A crowd joining at once may collide, so try a few.
  const anySeat = async name => {
    if (busy) return; busy = true; err = ""; let got = null;
    const own = Object.keys(claims || {}).find(k => claims[k] === Net.uid && +k.slice(1) < S.count && !PRACTICE); if (own) got = +own.slice(1);
    for (let k = 0; k < 12 && got == null; k++) {
      const open = Array.from({ length: S.count }, (_, i) => i).filter(i => !claims?.["p" + i]); if (!open.length) { err = "The game is full right now."; break; }
      const i = S.count > 12 ? open[Math.random() * open.length | 0] : open[0]; try { await Net.set(P + "claims/p" + i, Net.uid); got = i; } catch { await new Promise(r => setTimeout(r, 150 + Math.random() * 300)); }
    }
    if (got != null) { if (name) await Promise.resolve(Net.set(P + "joins/p" + got, name)).catch(() => { }); seat(got); } else err ||= "Couldn't join. Try again.";
    busy = false; draw();
  };
  const leave = () => { const i = me; seat(null); Net.set(P + "claims/p" + i, null); draw(); };
  const buzz = n => navigator.vibrate?.(n);

  const set = h => { if (h !== html) { html = h; app.innerHTML = h; } };
  const team = () => { if (!Y) return null; const r = S.round; return r && Y.rid !== r.id ? { ...Y, wl: false, gl: false, res: undefined, d: null, sit: false } : Y; };
  const settle = () => { const p = S && Y && team(); if (p && sent && ((sent.endsWith("w") && p.wl) || (sent.endsWith("g") && p.gl))) sent = null; };
  const head = p => `<div class="ph" style="--c:${COLORS[me]}"><span class="who">${esc(p.name)}</span><span class="tm2 num" id="tm"></span></div>`;
  const totals = p => {
    const top = Math.max(S.top, p.bank), n = S.tops, lead = p.bank === top;
    return `<div class="tot num"><div>Your points<b>${num0(p.bank)}</b></div><div>${lead ? (n > 1 ? "Tied for the lead at" : "You are") : "Leader has"}<b>${lead && n === 1 ? "The leader!" : num0(top)}</b></div></div>`;
  };
  const mood = c => document.body.style.backgroundColor = c;
  const wait = (p, h, sub, extra = "") => set(`${head(p)}${totals(p)}<div class="pc">${extra}<h1>${h}</h1><p>${sub}</p></div>${S.phase === "title" ? `<button class="lnk" data-k="${S.nameMode === "typed" ? "rename" : "leave"}">${S.nameMode === "typed" ? "Change my name" : S.nameMode === "code" ? "Leave the game" : "Switch team"}</button>` : ""}`);

  function draw() {
    const s = S; if (!s) { mood("#0f1f3d"); return set(`<div class="pc"><h1>Room ${esc(room)}</h1><p>Waiting for the host to open the game…</p><a class="lnk" href="?">Use a different code</a></div>`); }
    if (me != null && me >= s.count) seat(null);
    const nameForm = (h, b) => { mood("#0f1f3d"); if ($("#nf") && !err) return; set(`<form class="pc" id="nf"><h1>${h}</h1><p>What name should go on the big screen?</p>${err ? `<div class="bad2" role="alert">${err}</div>` : ""}<input name="n" maxlength="22" autocomplete="off" aria-label="Your name" required><button class="cta">${b}</button></form>`); };
    if (me == null) {
      if (!claims) return set(`<div class="pc"><h1>${esc(s.title)}</h1><p>Joining…</p></div>`);
      if (s.nameMode === "typed") return nameForm(esc(s.title), "Join the game");
      mood("#0f1f3d"); const e = err ? `<div class="bad2" role="alert">${err}</div>` : "";
      if (s.nameMode === "code") return set(`<div class="pc"><h1>${esc(s.title)}</h1><p>You'll get a code name when you join.</p>${e}<button class="cta" data-k="code">Get my code name</button></div>`);
      const big = names.length > 12, list = names.map((n, i) => ({ n, i })).filter(x => x.n.toLowerCase().includes(q.toLowerCase())).map(({ n, i }) => { const c = claims["p" + i], own = c === Net.uid; return `<button style="--c:${COLORS[i]}" data-k="seat${i}" ${c && !own ? "disabled" : ""}>${esc(n)}${c ? `<small>${own ? "Tap to rejoin" : "Taken"}</small>` : ""}</button>`; }).join("") || "<p>No name matches that.</p>";
      if (big && $("#find")) { const l = $("#plist"); if (l.innerHTML !== list) l.innerHTML = list; return; }
      return set(`<div class="pc ${big ? "top" : ""}"><h1>${esc(s.title)}</h1><p>Who are you playing as?</p>${e}${big ? '<input class="find" id="find" placeholder="Find your name" aria-label="Find your name" autocomplete="off">' : ""}<div class="pick" id="plist">${list}</div></div>`);
    }
    if (!offs.length) seat(me);
    if (!Y) { mood("#0f1f3d"); return set(`<div class="pc"><h1>${esc(s.title)}</h1><p>Joining…</p></div>`); }
    if (s.nameMode === "typed" && (!Y.named || renaming)) return nameForm(renaming ? "Change your name" : "One more thing", "Save my name");
    const p = team(), r = s.phase === "question" ? s.round : null, k = r ? r.id + r.stage : s.phase;
    if (k !== key) {
      // If the lock lands while someone is mid-guess, send what they have typed.
      if (r && r.stage === "locked" && key === r.id + "guess" && !p.gl && sent !== r.id + "g" && ok(draft, "g", p)) send("g", +draft);
      if (key !== r?.id + "guess" || r.stage !== "locked") draft = ""; key = k;
    }
    if (s.phase === "title") { mood("#0f1f3d"); return s.nameMode === "code" ? set(`${head(p)}<div class="pc"><p>Your code name is</p><div class="cname">${esc(p.name)}</div><p>Look for it on the big screen. The game starts soon.</p></div><button class="lnk" data-k="leave">Leave the game</button>`) : wait(p, "You're in!", "Watch the big screen. The game starts soon."); }
    if (s.phase === "final") { mood("#66141f"); return wait(p, "Final question", "This time you can play every point you have."); }
    if (s.phase === "winner") { const w = p.bank >= s.top; if (held !== "win") { mood("#0f1f3d"); if (!heldT) heldT = setTimeout(() => { held = "win"; heldT = null; draw(); if (w) buzz([80, 60, 80, 60, 200]); }, 2600); return wait(p, "And the winner is…", "Look at the big screen"); } mood(w ? "#1a6a4b" : "#0f1f3d"); return wait(p, w ? "You won!" : "Good game!", `You finished with ${pts(p.bank)}`); }
    if (!r) { mood("#0f1f3d"); return wait(p, "Get ready", "The next question is coming up."); }
    if (p.sit) { mood("#0f1f3d"); return wait(p, "You're in!", "You'll play from the next question."); }
    const my = mine?.rid === r.id ? mine : {};
    if (r.stage === "wager") {
      mood(r.final ? "#4d142e" : "#0f3a47");
      if (p.bank <= 0) return wait(p, "Out of points", "You can still guess for fun.");
      if (p.wl || sent === r.id + "w") return wait(p, "Locked in", my.w != null ? `You're playing ${pts(my.w)}` : "Your points are in.", LOCK);
      return pad("w", p, r);
    }
    if (r.stage === "guess") {
      mood(r.final ? "#4d142e" : "#30205a");
      if (p.gl || sent === r.id + "g") return wait(p, "Locked in", my.g != null ? `Your guess: ${esc(fmtVal(my.g, r))}` : "Your guess is in.", LOCK);
      return pad("g", p, r);
    }
    if (r.stage === "locked") { mood(r.final ? "#4d142e" : "#21173d"); return wait(p, p.gl ? "Guesses locked" : r.late ? "Time's up" : "Guesses locked", my.g != null ? `Your guess: ${esc(fmtVal(my.g, r))}` : "You didn't lock in a guess.", LOCK); }
    if (held !== r.id) { mood("#103f31"); if (!heldT) heldT = setTimeout(() => { held = r.id; heldT = null; draw(); if (p.res === "win") buzz([60, 50, 160]); }, 2500); return set(`${head(p)}<div class="pc"><h1>Here comes the answer…</h1></div>`); }
    if (!p.res || p.res === "hid" || p.d == null) { mood("#33405f"); return wait(p, "Hang tight", `The answer was ${esc(fmtVal(r.answer, r))}.<br>Your result is coming up on the big screen.`); }
    mood(p.res === "win" ? "#1a6a4b" : p.d < 0 || ["over", "low", "last", "skip"].includes(p.res) ? "#8f2f28" : "#33405f");
    wait(p, { win: p.g === r.answer ? "Exactly right!" : "You're the closest!", over: "You went over", low: "Too low", last: "Lowest guess", skip: "No guess", lowbest: "Closest, but too low", safe: "Not the closest", none: "No guess" }[p.res], (p.res === "win" ? `You won ${pts(p.d)}` : p.d < 0 ? `You lost ${pts(-p.d)}` : "Your score stays the same.") + `<br>The answer was ${esc(fmtVal(r.answer, r))}.`);
  }
  const lims = (p) => [minBet(p.bank, S.min), maxBet(p.bank, S.min, S.round.final)];
  const ok = (d, t, p) => { if (d === "" || d === "." || !isFinite(+d)) return false; if (t === "g") return true; const [a, b] = lims(p); return Number.isInteger(+d) && +d >= a && +d <= b; };
  const pad = (t, p, r) => {
    const w = t === "w", [lo, hi] = lims(p);
    set(`${head(p)}${w ? totals(p) : ""}<div class="pad k"><div class="ask" ${w ? "" : 'style="margin-top:10px"'}>${w ? "How many points do you want to play?" + (S.mult > 1 ? ` Worth ${S.mult}x!` : "") : esc(r.text)}</div><div class="disp num" id="dp" aria-live="polite"></div><div class="rng num" id="rg"></div>${w ? `<input type="range" id="sl" min="${lo}" max="${hi}" step="1" aria-label="Points to play">` : ""}<div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, w ? "00" : ".", 0, "⌫"].map(x => `<button data-k="k${x}" ${x === "⌫" ? 'aria-label="Delete"' : ""}>${x}</button>`).join("")}</div><button class="cta" data-k="lock">Lock it in</button></div>`);
    show(t, p);
  };
  const show = (t, p) => {
    const w = t === "w", [lo, hi] = lims(p), d = $("#dp"), r = S.round; if (!d) return; const good = ok(draft, t, p);
    d.textContent = draft === "" ? (w ? "0" : "Your guess") : w ? num0(+draft) : (r.fmt === "money" ? "$" : "") + (r.fmt === "year" ? draft : draft.replace(/^\d+/, x => (+x).toLocaleString("en-US"))) + (r.fmt === "pct" ? "%" : "") + (r.unit ? " " + r.unit : "");
    d.classList.toggle("none", draft === ""); d.style.fontSize = ""; if (d.scrollWidth > d.clientWidth) fit(d, 40, 18, d.clientWidth, 999);
    const g = $("#rg"); if (w) { g.textContent = lo === hi ? `You can only play ${pts(lo)}` : `Choose from ${num0(lo)} to ${pts(hi)}`; g.classList.toggle("bad", draft !== "" && !good); const s = $("#sl"); if (document.activeElement !== s || +s.value !== +draft) s.value = draft === "" ? lo : Math.min(hi, +draft); } else g.textContent = ruleText(r.fmt, S.rule, r.np) ? "Closest without going over wins. " + ruleText(r.fmt, S.rule, r.np) : "Closest without going over wins";
    $("[data-k=lock]").disabled = !good;
  };
  const send = (t, v) => {
    const r = S.round, my = mine?.rid === r.id ? mine : { rid: r.id }, tag = sent = r.id + t; mine = { ...my, [t]: v }; buzz(40);
    Promise.resolve(Net.set(P + "inputs/p" + me, JSON.stringify(mine))).catch(() => { });
    // If the host never confirms it, give the player their keypad back.
    setTimeout(() => { if (sent === tag) { sent = null; draw(); } }, 6000);
  };
  app.addEventListener("click", e => {
    const k = e.target.closest("[data-k]")?.dataset.k; if (!k) return; if (k.startsWith("seat")) return claim(+k.slice(4)); if (k === "leave") return leave(); if (k === "rename") { renaming = true; return draw(); } if (k === "code") return anySeat();
    const p = team(), r = S?.round; if (!r) return; const t = r.stage === "wager" ? "w" : "g";
    if (k === "lock") { if (ok(draft, t, p)) { const v = +draft; send(t, v); draft = ""; draw(); } return; }
    press(k.slice(1), t, p);
  });
  const press = (c, t, p) => { if (c === "⌫") draft = draft.slice(0, -1); else if (c === "." ? !draft.includes(".") : true) { const n = (draft + c).replace(/^0+(?=\d)/, ""); if (n.length <= 13) draft = n === "." ? "0." : n; } buzz(8); show(t, p); };
  app.addEventListener("submit", e => { if (e.target.id !== "nf") return; e.preventDefault(); const n = e.target.n.value.trim(); if (!n) return; if (me == null) return anySeat(n); renaming = false; if (Y) Y.named = true; Net.set(P + "joins/p" + me, n); html = ""; draw(); });
  app.addEventListener("input", e => { if (e.target.id === "find") { q = e.target.value; return draw(); } if (e.target.id === "sl") { const m = +e.target.max, v = +e.target.value, a = +e.target.min, st = m - a > 200 ? 10 : 1; draft = String(v === m || v === a ? v : Math.min(m, Math.max(a, Math.round(v / st) * st))); show("w", team()); } });
  addEventListener("keydown", e => { if (!$("#dp") || e.ctrlKey || e.metaKey) return; const t = S.round.stage === "wager" ? "w" : "g"; if (/^\d$/.test(e.key) || (e.key === "." && t === "g")) press(e.key, t, team()); else if (e.key === "Backspace") press("⌫", t, team()); else if (e.key === "Enter" && e.target.tagName !== "BUTTON") $("[data-k=lock]").click(); });
  setInterval(() => { const el = $("#tm"); if (!el) return; const T = S?.timer, v = !conn ? "Reconnecting…" : T && S.round?.stage === "guess" ? String(Math.max(0, Math.min(T.dur, Math.ceil((T.end - Net.now()) / 1000)))) : ""; if (el.textContent !== v) el.textContent = v; }, 200);
  Net.on(P + "lite", v => { if (v) { S = JSON.parse(v); if (S.round?.stage !== "answer" && S.phase !== "winner") { held = null; clearTimeout(heldT); heldT = null; } settle(); draw(); } });
  Net.on(P + "names", v => { try { names = JSON.parse(v) || []; } catch { names = []; } draw(); });
  seat(me);
  Net.onConn(c => conn = c);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) lockAwake(); });
  const lockAwake = () => navigator.wakeLock?.request("screen").catch(() => { }); app.addEventListener("click", lockAwake, { once: true });
  draw();
}
