/* Phones and tablets */
"use strict";
function Player(room) {
  const app = $("#app");
  if (!room) {
    app.innerHTML = `<form class="pc"><h1>Join the game</h1><p>Enter the room code on the big screen.</p><input name="c" maxlength="4" autocomplete="off" autocapitalize="characters" aria-label="Room code" required><button class="cta">Join</button><a class="lnk" href="?host">Host a game</a></form>`;
    $("form").onsubmit = e => { e.preventDefault(); location.search = "?room=" + e.target.c.value.trim().toUpperCase(); }; return;
  }
  const P = `rooms/${room}/`, mem = { get: () => { try { return sessionStorage["lii-seat-" + room]; } catch { } }, set: v => { try { v == null ? sessionStorage.removeItem("lii-seat-" + room) : sessionStorage["lii-seat-" + room] = v; } catch { } } };
  let S = null, claims = null, me = mem.get(), mine = null, offIn, offPres, draft = "", key = "", html = "", err = "", conn = true, held = null, heldT, sent = null;
  me = me == null ? null : +me;
  const seat = i => {
    me = i; mem.set(i); offIn?.(); offPres?.(); offIn = offPres = null; mine = null;
    if (i != null) { offIn = Net.on(P + "inputs/p" + i, v => { try { mine = JSON.parse(v); } catch { mine = null; } draw(); }); offPres = Net.presence(P + "presence/p" + i); }
  };
  const claim = async i => { err = ""; try { if (claims?.["p" + i] && claims["p" + i] !== Net.uid) throw 0; await Net.set(P + "claims/p" + i, Net.uid); seat(i); } catch { err = "That team was just taken. Pick another."; } draw(); };
  const leave = () => { const i = me; seat(null); Net.set(P + "claims/p" + i, null); draw(); };
  const buzz = n => navigator.vibrate?.(n);

  const set = h => { if (h !== html) { html = h; app.innerHTML = h; } };
  const team = () => S.players.find(p => p.i === me);
  const head = p => `<div class="ph" style="--c:${COLORS[me]}"><span class="who">${esc(p.name)}</span><span class="tm2 num" id="tm"></span></div>`;
  const totals = p => {
    const top = Math.max(...S.players.map(x => x.bank)), n = S.players.filter(x => x.bank === top).length, lead = p.bank === top;
    return `<div class="tot num"><div>Your points<b>${num0(p.bank)}</b></div><div>${lead ? (n > 1 ? "Tied for the lead at" : "You are") : "Leader has"}<b>${lead && n === 1 ? "The leader!" : num0(top)}</b></div></div>`;
  };
  const mood = c => document.body.style.backgroundColor = c;
  const wait = (p, h, sub, extra = "") => set(`${head(p)}${totals(p)}<div class="pc">${extra}<h1>${h}</h1><p>${sub}</p></div>${S.phase === "title" ? '<button class="lnk" data-k="leave">Switch team</button>' : ""}`);

  function draw() {
    const s = S; if (!s) { mood("#0f1f3d"); return set(`<div class="pc"><h1>Room ${esc(room)}</h1><p>Waiting for the host to open the game…</p><a class="lnk" href="?">Use a different code</a></div>`); }
    if (claims && me != null && claims["p" + me] !== Net.uid) seat(null);
    if (me != null && !team()) seat(null);
    if (me == null) { mood("#0f1f3d"); return set(`<div class="pc"><h1>${esc(s.title)}</h1><p>Who are you playing as?</p>${err ? `<div class="bad2" role="alert">${err}</div>` : ""}<div class="pick">${s.players.map(p => { const c = claims?.["p" + p.i], own = c === Net.uid; return `<button style="--c:${COLORS[p.i]}" data-k="seat${p.i}" ${c && !own ? "disabled" : ""}>${esc(p.name)}${c ? `<small>${own ? "Tap to rejoin" : "Taken"}</small>` : ""}</button>`; }).join("")}</div></div>`); }
    if (!offIn) seat(me);
    const p = team(), r = s.phase === "question" ? s.round : null, k = r ? r.id + r.stage : s.phase;
    if (k !== key) {
      // If the lock lands while someone is mid-guess, send what they have typed.
      if (r && r.stage === "locked" && key === r.id + "guess" && !p.gl && sent !== r.id + "g" && ok(draft, "g", p)) send("g", +draft);
      if (key !== r?.id + "guess" || r.stage !== "locked") draft = ""; key = k;
    }
    if (s.phase === "title") { mood("#0f1f3d"); return wait(p, "You're in!", "Watch the big screen. The game starts soon."); }
    if (s.phase === "final") { mood("#66141f"); return wait(p, "Final question", "This time you can play every point you have."); }
    if (s.phase === "winner") { const top = Math.max(...s.players.map(x => x.bank)), w = p.bank === top; if (held !== "win") { mood("#0f1f3d"); if (!heldT) heldT = setTimeout(() => { held = "win"; heldT = null; draw(); if (w) buzz([80, 60, 80, 60, 200]); }, 2600); return wait(p, "And the winner is…", "Look at the big screen"); } mood(w ? "#1a6a4b" : "#0f1f3d"); return wait(p, w ? "You won!" : "Good game!", `You finished with ${pts(p.bank)}`); }
    if (!r) { mood("#0f1f3d"); return wait(p, "Get ready", "The next question is coming up."); }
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
    if (p.res === "hid" || p.d == null) { mood("#33405f"); return wait(p, "Hang tight", `The answer was ${esc(fmtVal(r.answer, r))}.<br>Your result is coming up on the big screen.`); }
    mood({ win: "#1a6a4b", over: "#8f2f28" }[p.res] || "#33405f");
    wait(p, { win: p.g === r.answer ? "Exactly right!" : "You're the closest!", over: "You went over", safe: "Not the closest", none: "No guess" }[p.res], { win: `You won ${pts(p.d)}`, over: `You lost ${pts(-p.d)}`, safe: "Your score stays the same.", none: "Your score stays the same." }[p.res] + `<br>The answer was ${esc(fmtVal(r.answer, r))}.`);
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
    d.textContent = draft === "" ? (w ? "0" : "Your guess") : w ? num0(+draft) : (r.fmt === "money" ? "$" : "") + (r.fmt === "year" ? draft : draft.replace(/^\d+/, x => (+x).toLocaleString("en-US"))) + (r.unit ? " " + r.unit : "");
    d.classList.toggle("none", draft === ""); d.style.fontSize = ""; if (d.scrollWidth > d.clientWidth) fit(d, 40, 18, d.clientWidth, 999);
    const g = $("#rg"); if (w) { g.textContent = lo === hi ? `You can only play ${pts(lo)}` : `Choose from ${num0(lo)} to ${pts(hi)}`; g.classList.toggle("bad", draft !== "" && !good); const s = $("#sl"); if (document.activeElement !== s || +s.value !== +draft) s.value = draft === "" ? lo : Math.min(hi, +draft); } else g.textContent = "Closest without going over wins";
    $("[data-k=lock]").disabled = !good;
  };
  const send = (t, v) => {
    const r = S.round, my = mine?.rid === r.id ? mine : { rid: r.id }, tag = sent = r.id + t; mine = { ...my, [t]: v }; buzz(40);
    Promise.resolve(Net.set(P + "inputs/p" + me, JSON.stringify(mine))).catch(() => { });
    // If the host never confirms it, give the player their keypad back.
    setTimeout(() => { if (sent === tag) { sent = null; draw(); } }, 6000);
  };
  app.addEventListener("click", e => {
    const k = e.target.closest("[data-k]")?.dataset.k; if (!k) return; if (k.startsWith("seat")) return claim(+k.slice(4)); if (k === "leave") return leave();
    const p = team(), r = S?.round; if (!r) return; const t = r.stage === "wager" ? "w" : "g";
    if (k === "lock") { if (ok(draft, t, p)) { const v = +draft; send(t, v); draft = ""; draw(); } return; }
    press(k.slice(1), t, p);
  });
  const press = (c, t, p) => { if (c === "⌫") draft = draft.slice(0, -1); else if (c === "." ? !draft.includes(".") : true) { const n = (draft + c).replace(/^0+(?=\d)/, ""); if (n.length <= 13) draft = n === "." ? "0." : n; } buzz(8); show(t, p); };
  app.addEventListener("input", e => { if (e.target.id === "sl") { const m = +e.target.max, v = +e.target.value, a = +e.target.min, st = m - a > 200 ? 10 : 1; draft = String(v === m || v === a ? v : Math.min(m, Math.max(a, Math.round(v / st) * st))); show("w", team()); } });
  addEventListener("keydown", e => { if (!$("#dp") || e.ctrlKey || e.metaKey) return; const t = S.round.stage === "wager" ? "w" : "g"; if (/^\d$/.test(e.key) || (e.key === "." && t === "g")) press(e.key, t, team()); else if (e.key === "Backspace") press("⌫", t, team()); else if (e.key === "Enter" && e.target.tagName !== "BUTTON") $("[data-k=lock]").click(); });
  setInterval(() => { const el = $("#tm"); if (!el) return; const T = S?.timer, v = !conn ? "Reconnecting…" : T && S.round?.stage === "guess" ? String(Math.max(0, Math.min(T.dur, Math.ceil((T.end - Net.now()) / 1000)))) : ""; if (el.textContent !== v) el.textContent = v; }, 200);
  Net.on(P + "public", v => { if (v) { S = JSON.parse(v); if (S.round?.stage !== "answer" && S.phase !== "winner") { held = null; clearTimeout(heldT); heldT = null; } const p = me != null && team(); if (p && sent && ((sent.endsWith("w") && p.wl) || (sent.endsWith("g") && p.gl))) sent = null; draw(); } });
  Net.on(P + "claims", v => { claims = v || {}; draw(); });
  Net.onConn(c => conn = c);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) lockAwake(); });
  const lockAwake = () => navigator.wakeLock?.request("screen").catch(() => { }); app.addEventListener("click", lockAwake, { once: true });
  draw();
}
