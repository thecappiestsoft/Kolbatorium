/* Zamówienia dla klasy (dodatek): ta sama lista związków na wszystkich telefonach, a na wspólnym ekranie postęp całej klasy.
   Każdy telefon to osobne laboratorium. Zgłasza tylko udaną reakcję, a wspólny ekran sprawdza ją we własnym spisie.
   Bez otwartego pokoju ten plik z niczym się nie łączy. Połączenie: js/core/kapi-room.js (kopia modułu CappyRoom, nie zmieniać tutaj). */
(function (K) {
  "use strict";
  const KR = window.CappyRoom, { $, st, ui, S, esc } = K, HASH = location.hash, MEMO = "kolb-klasa", GONE = ["ended", "kicked", "left", "replaced"];
  const W = (pl, en) => st.lang === "en" ? en : pl;
  let host = null, guest = null, busy = false, msg = "", shown = false, parts = [];
  let G = null;                                                  // wspólny ekran: {id, phase, lvl, list, formulas, done:{osoba:[związki]}}
  let set = { lvl: st.lvl, n: 5, formulas: true, list: null };   // przygotowywane zamówienie
  let pubLang = "";
  let R = null, tab = "zam", last = "", hostLang = "", sent = {};  // telefon

  function opts() {
    const q = new URLSearchParams(location.search), o = { app: "kolbatorium", lang: st.lang, nicks: "generated" };
    if (!/^https?:$/.test(location.protocol)) o.joinUrl = "https://app.cappysoft.pl/Kolbatorium/";
    if (/^\d+$/.test(q.get("broker") || "")) { o.brokers = ["ws://127.0.0.1:" + q.get("broker")]; o.rtc = false; } // testy: tools/room-test.js
    if (q.has("local")) o.local = true;                                                                              // karty jednej przeglądarki, bez internetu
    return o;
  }
  const problem = () => KR ? KR.support() : "unsupported";
  const say = t => { msg = t || ""; const e = $("roomMsg"); if (e) e.textContent = msg; };
  const err = e => say(KR ? KR.errorText(e, st.lang) : "CappyRoom");
  const box = () => $("room");
  const drop = () => { parts.forEach(p => p.destroy()); parts = []; };
  const eqs = id => K.orders.route(id, (G || R).lvl).map(r => `<div class="req">${esc(r.eq)} <span class="meta">${K.COND_IC[r.c]} ${esc(K.t().cond[r.c])}</span></div>`).join("");
  const bar = (n, of) => `<span class="rbar"><i style="width:${of ? 100 * n / of : 0}%"></i></span>`;

  /* ---------- wspólny ekran ---------- */
  const people = () => host ? host.people.filter(p => !p.pilot && (p.online || (G && (G.done[p.id] || []).length))) : [];
  const count = id => people().filter(p => (G.done[p.id] || []).includes(id)).length;
  async function open() {
    if (busy) return; if (problem()) return err(problem()); busy = true; say(W("Otwieram pokój…", "Opening the room…"));
    try { const h = await KR.create(opts()); msg = ""; useHost(h); } catch (e) { err(e); } busy = false;
  }
  function useHost(h) {
    host = h; shown = true; const d = h.hostData; if (d && d.id && Array.isArray(d.list)) G = d;
    h.on("people status", () => { progress(); publish(); }); h.on("message", ask);
    h.on("end", () => { host = null; G = null; render(); }); publish(); render();
  }
  function ask(m) {
    const d = m.data && typeof m.data === "object" ? m.data : {}; if (m.type !== "got" || !Array.isArray(d.i) || d.i.some(x => typeof x !== "string")) return m.reject("invalid");
    if (!G || G.phase !== "work" || d.id !== G.id) return m.reject("closed");
    const r = K.RMAP.get(K.key(d.i, d.c)), hit = r && r.lvl <= G.lvl ? r.out.filter(o => G.list.includes(o)) : []; if (!hit.length) return m.reject("invalid");
    const mine = G.done[m.person.id] = G.done[m.person.id] || []; hit.forEach(o => { if (!mine.includes(o)) mine.push(o); }); m.reply(true); progress(); publish();
  }
  function publish() {
    if (!host) return; pubLang = st.lang; host.setHostData(G);
    host.setState(G ? { lang: st.lang, id: G.id, phase: G.phase, lvl: G.lvl, list: G.list, formulas: G.formulas, n: G.phase === "end" ? G.list.map(count) : null, of: people().length } : { lang: st.lang, phase: "lobby" });
    for (const p of host.people) host.setData(p.id, { id: G ? G.id : 0, done: G ? G.done[p.id] || [] : [] });
  }
  const pick = () => { set.list = K.orders.draw(set.lvl, set.n); };
  function begin() { if (!set.list) pick(); G = { id: Date.now(), phase: "work", lvl: set.lvl, list: set.list, formulas: set.formulas, done: {} }; set.list = null; publish(); render(); }
  function finish() { G.phase = "end"; publish(); render(); }

  const listHTML = () => `<ol class="rlist">${G.list.map((id, i) => `<li><div class="rname"><b>${esc(K.nameOf(id))}</b> <span class="mono">${G.phase === "end" || G.formulas ? esc(S[id].f) : ""}</span></div><div class="rnum" data-n="${i}"></div>${bar(0, 1)}${G.phase === "end" ? `<div class="reqs">${eqs(id)}<div class="meta">${esc(K.txt(id).u.map(u => u.join(" ")).join(" · "))}</div></div>` : ""}</li>`).join("")}</ol>`;
  /** Zmienia same liczby, żeby ekran nie migał przy każdym zgłoszeniu. */
  function progress() {
    if (!host || !G || !shown) return; const all = people(), of = all.length, sum = G.list.map(count);
    G.list.forEach((id, i) => { const e = box().querySelector(`[data-n="${i}"]`); if (!e) return; e.textContent = `${sum[i]} / ${of}`; e.nextElementSibling.firstElementChild.style.width = (of ? 100 * sum[i] / of : 0) + "%"; });
    const t = $("roomSum"); if (t) t.textContent = `${sum.reduce((a, b) => a + b, 0)} / ${of * G.list.length}`;
    const f = $("roomFull"); if (f) f.textContent = String(all.filter(p => G.list.every(id => (G.done[p.id] || []).includes(id))).length);
  }
  const seg = (k, list, v) => `<div class="lang" role="group">${list.map(([x, l]) => `<button type="button" class="langbtn" data-set="${k}" data-v="${x}" aria-pressed="${x === v}">${esc(l)}</button>`).join("")}</div>`;
  function setupHTML() {
    if (!set.list) pick(); const T = K.t();
    return `<div class="rset"><div><div class="label">${W("Poziom", "Level")}</div>${seg("lvl", [1, 2, 3].map(L => [L, T.levels[L]]), set.lvl)}</div><div><div class="label">${W("Ile związków", "How many compounds")}</div>${seg("n", [3, 5, 8].map(n => [n, String(n)]), set.n)}</div><label class="rcheck"><input type="checkbox" data-set="formulas" ${set.formulas ? "checked" : ""}> ${W("Pokaż uczniom wzory", "Show the formulas to students")}</label></div>
      <div class="chips">${set.list.map(id => `<span class="rchip"><b class="mono">${esc(S[id].f)}</b> ${esc(K.nameOf(id))}</span>`).join("")}</div>
      <div class="actions"><button type="button" class="btn primary" data-r="begin">${W("Wyślij zamówienia na telefony", "Send the orders to the phones")}</button><button type="button" class="btn" data-r="draw">${W("Wylosuj inne", "Draw others")}</button></div>`;
  }
  function hostHTML() {
    if (!host) return `<h2>${W("Zamówienia dla klasy", "Orders for the class")}</h2><p class="rlead">${W("Klasa dostaje na telefony tę samą listę związków do otrzymania. Każda osoba prowadzi własne laboratorium, a tutaj widać, ile zamówień zrealizowała cała klasa. Szybkość nie ma znaczenia.", "The class gets the same list of compounds to make on their phones. Everyone runs their own laboratory, and this screen shows how many orders the whole class has filled. Speed does not matter.")}</p>
      <div class="actions"><button type="button" class="btn primary" data-r="open">${W("Otwórz pokój", "Open a room")}</button><button type="button" class="btn" data-r="join">${W("Mam kod pokoju", "I have a room code")}</button></div><p class="meta">${W("Pokój potrzebuje internetu. Bez kont i nazwisk: pseudonimy są losowane. Samodzielna gra działa jak dotąd.", "The room needs the internet. No accounts or names: nicknames are drawn. Playing alone works as before.")}</p>`;
    const work = G && G.phase === "work";
    return `<div class="rcols"><div><h2>${!G ? W("Nowe zamówienie", "New order") : work ? W("Klasa pracuje", "The class is working") : W("Tak można to otrzymać", "How to make them")}</h2>
      ${G ? `<p class="rbig"><b id="roomSum"></b> ${W("zrealizowanych zamówień", "orders filled")}</p><p class="meta">${W("Osoby z kompletem", "People with a full set")}: <b id="roomFull"></b> · ${esc(K.levelName(G.lvl))}</p>${listHTML()}` : ""}
      ${work ? `<div class="actions"><button type="button" class="btn primary" data-r="finish">${W("Zakończ i pokaż reakcje", "Finish and show the reactions")}</button></div>` : `${G ? `<h2 class="rnext">${W("Następne zamówienie", "Next order")}</h2>` : ""}${setupHTML()}`}</div>
      <aside><details ${G ? "" : "open"}><summary>${W("Dołączanie", "Joining")}: ${esc(host.displayCode)}</summary><div class="kr" id="krHost"></div></details><details><summary>${W("Osoby w pokoju", "People in the room")}</summary><div class="kr" id="krPeople"></div></details></aside></div>`;
  }

  /* ---------- telefon ---------- */
  /** Lista zamówień z sieci: zostają tylko związki znane tej grze. */
  function clean(s) { return s && s.id && ["work", "end"].includes(s.phase) && [1, 2, 3].includes(s.lvl) && Array.isArray(s.list) ? { id: s.id, phase: s.phase, lvl: s.lvl, formulas: !!s.formulas, list: s.list.filter(x => K.CMPS.includes(x)), n: Array.isArray(s.n) ? s.n.map(Number) : [], of: +s.of || 0 } : null; }
  function showJoin() {
    if (problem()) return err(problem()); shown = true; drop(); box().hidden = false; document.body.classList.add("klasa");
    box().innerHTML = `<h2>${W("Mam kod pokoju", "I have a room code")}</h2><div class="kr"></div><div class="actions"><button type="button" class="btn" data-r="hide">${W("Wróć", "Back")}</button></div><p id="roomMsg" class="rmsg" role="alert">${esc(msg)}</p>`;
    parts.push(KR.ui.join(box().querySelector(".kr"), opts(), { lang: st.lang, onJoin: useGuest }));
  }
  function useGuest(r) { guest = r; shown = false; drop(); document.body.classList.remove("klasa"); document.body.classList.add("is-guest"); r.on("state data status end", compose); last = ""; compose(); }
  function compose() {
    const s = guest.state || {}, over = GONE.includes(guest.status), k = JSON.stringify([over, s.id, s.phase]);
    if (s.lang !== hostLang && ["pl", "en"].includes(s.lang)) { hostLang = st.lang = s.lang; last = ""; }
    if (k !== last) {
      last = k; const old = R; R = over ? null : clean(s);
      if (R && (!old || old.id !== R.id)) { let m = null; try { m = JSON.parse(localStorage.getItem(MEMO)); } catch (e) { /* bez zapisu */ } if (!m || m.id !== R.id) m = {};
        Object.assign(st, { found: (m.found || []).filter(id => S[id] && !S[id].el), rx: (m.rx || []).filter(id => K.R.some(r => r.id === id)), score: +m.score || (m.id ? 0 : 15), fresh: [], lvl: R.lvl });
        ui.flask = []; ui.cond = "none"; ui.q = $("q").value = ""; sent = {}; tab = "zam"; K.setResult(T => ({ cls: "", html: `<div class="msg">${esc(T.start)}</div>` })); }
      if (R && R.phase === "end") tab = "zam"; K.renderAll(); scrollTo(0, 0);
    } else orders();
    flush();
  }
  const done = id => ((guest.data && guest.data.id === R.id && guest.data.done) || []).includes(id);
  /** Zgłasza zrobione zamówienia, których wspólny ekran jeszcze nie potwierdził (także po przerwie w sieci). */
  function flush() {
    if (!R || R.phase !== "work" || guest.status !== "connected") return;
    for (const id of R.list) { if (done(id) || sent[id] || !st.found.includes(id)) continue; const r = K.R.find(x => st.rx.includes(x.id) && x.out.includes(id)); if (!r) continue;
      sent[id] = 1; guest.send("got", { id: R.id, i: r.in, c: r.c }).catch(() => { setTimeout(() => { delete sent[id]; if (guest) flush(); }, 3000); }); }
  }
  function orders() {
    const e = $("orders"); if (!e || !guest) return; const over = GONE.includes(guest.status);
    if (!R) { e.innerHTML = `<h2>${over ? (guest.status === "replaced" ? esc(KR.errorText("replaced", st.lang)) : W("Pokój jest zamknięty", "The room is closed")) : W("Jesteś w pokoju", "You are in the room")}</h2>${over ? "" : `<p>${W("Zaraz przyjdzie lista związków do otrzymania.", "A list of compounds to make will arrive soon.")}</p>`}${leaveBtn()}`; return; }
    const end = R.phase === "end", got = R.list.filter(id => st.found.includes(id)).length;
    e.innerHTML = `<h2>${end ? W("Koniec rundy", "End of the round") : W("Zamówienia", "Orders")}: ${got} / ${R.list.length}</h2><p class="meta">${end ? W("Tak można otrzymać każdy związek:", "How to make each compound:") : W("Łącz pierwiastki w kolbie i dobieraj warunki. Otrzymanych związków możesz użyć w następnych reakcjach.", "Combine elements in the flask and choose the conditions. You can use the compounds you make in further reactions.")}</p>
      <ol class="olist">${R.list.map((id, i) => { const ok = st.found.includes(id); return `<li class="${ok ? "ok" : ""}"><span class="mark" aria-label="${ok ? W("zrobione", "done") : W("do zrobienia", "to do")}">${ok ? "✓" : ""}</span><div><b>${esc(K.nameOf(id))}</b> ${R.formulas || ok || end ? `<span class="mono">${esc(S[id].f)}</span>` : ""}<div class="meta">${esc(K.txt(id).u.slice(0, 2).map(u => u.join(" ")).join(" · "))}</div>${end ? eqs(id) + `<div class="meta">${W("W klasie", "In class")}: ${+R.n[i] || 0} / ${R.of}</div>` : ""}</div></li>`; }).join("")}</ol>${leaveBtn()}`;
  }
  const leaveBtn = () => `<div class="actions"><button type="button" class="btn" data-r="leave">${W("Wyjdź z pokoju", "Leave the room")}</button></div>`;
  function setTab(k) { tab = k; if (k === "el" || k === "cmp") K.showTab(k); nav(); scrollTo(0, 0); }
  function nav() {
    document.body.dataset.kt = R ? tab : "zam"; const n = ui.flask.length, X = [["zam", W("Zamówienia", "Orders")], ["el", W("Pierwiastki", "Elements")], ["cmp", W("Związki", "Compounds"), st.found.length], ["kolba", W("Kolba", "Flask"), n]];
    $("phnav").innerHTML = !R ? "" : `<div class="tray">${n ? ui.flask.map((id, i) => `<button type="button" class="${K.colorClass(id)}" data-r="out" data-i="${i}" aria-label="${esc(K.t().removeTitle)}: ${esc(K.nameOf(id))}">${esc(S[id].f)} ×</button>`).join("") + `<button type="button" class="go" data-r="kolba">${W("Do kolby", "To the flask")} ›</button>` : `<span>${W("Dotknij substancji, żeby dodać ją do kolby.", "Tap a substance to add it to the flask.")}</span>`}</div>
      <div class="phtabs">${X.map(([k, l, c]) => `<button type="button" data-r="tab" data-t="${k}" aria-pressed="${tab === k}">${l}${c ? ` <b>${c}</b>` : ""}</button>`).join("")}</div>`;
  }
  function leave() { try { guest.leave(); } catch (e) { /* już rozłączony */ } try { localStorage.removeItem(MEMO); } catch (e) { /* bez zapisu */ } history.replaceState(null, "", location.pathname + location.search); location.reload(); }

  /* ---------- wspólne ---------- */
  function render() {
    const b = $("roomBtn"); b.textContent = host ? `${W("Klasa", "Class")}: ${host.displayCode}` : W("Praca z klasą", "Class mode"); b.setAttribute("aria-pressed", String(shown)); b.hidden = !!guest;
    if (guest) { box().hidden = true; orders(); nav(); return; }
    if (host && pubLang !== st.lang) publish();
    box().hidden = !shown; document.body.classList.toggle("klasa", shown); if (!shown) return; drop();
    box().innerHTML = hostHTML() + `<p id="roomMsg" class="rmsg" role="status">${esc(msg)}</p>${host ? "" : `<div class="actions"><button type="button" class="btn" data-r="hide">${W("Wróć do laboratorium", "Back to the laboratory")}</button></div>`}`;
    if (host) { parts.push(KR.ui.host($("krHost"), host, { lang: st.lang }), KR.ui.people($("krPeople"), host, { lang: st.lang })); progress(); }
  }
  document.addEventListener("click", e => {
    const s = e.target.closest("[data-set]"), b = e.target.closest("[data-r]");
    if (s) { const k = s.dataset.set; if (k === "formulas") { set.formulas = s.checked; return; } set[k] = +s.dataset.v; set.list = null; publish(); return render(); }
    if (!b) return; const r = b.dataset.r;
    if (r === "open") open(); else if (r === "join") showJoin(); else if (r === "hide") { shown = false; msg = ""; render(); } else if (r === "begin") begin(); else if (r === "draw") { pick(); render(); } else if (r === "finish") finish();
    else if (r === "leave") leave(); else if (r === "tab") setTab(b.dataset.t); else if (r === "kolba") setTab("kolba"); else if (r === "out") { ui.flask.splice(+b.dataset.i, 1); K.renderAll(); }
  });
  /** Podpowiedź w rundzie dotyczy pierwszego niezrobionego zamówienia. undefined = zwykła podpowiedź gry. */
  function hint(avail) { if (!R) return undefined; for (const id of R.list) if (!st.found.includes(id)) { const r = K.orders.route(id, R.lvl, x => st.found.includes(x)).find(x => x.in.every(avail)); if (r) return r; } return undefined; }
  /** Telefon w pokoju ma osobny zapis, więc własny postęp ucznia zostaje nienaruszony. */
  function save() { if (!guest) return false; if (R) try { localStorage.setItem(MEMO, JSON.stringify({ id: R.id, found: st.found, rx: st.rx, score: st.score })); } catch (e) { /* bez zapisu */ } return true; }
  async function boot() {
    $("roomBtn").addEventListener("click", () => { shown = !shown; render(); scrollTo(0, 0); }); render(); if (problem()) return;
    try { const h = await KR.resumeHost(opts()); if (h) return useHost(h); const g = await KR.resumeJoin(opts()); if (g) return useGuest(g); } catch (e) { shown = true; msg = KR.errorText(e, st.lang); render(); }
    if (KR.parseJoin(HASH)) { history.replaceState(null, "", location.pathname + location.search + HASH); showJoin(); }
  }
  K.room = { boot, render, save, hint, reacted: flush, get host() { return host; }, get guest() { return guest; }, get game() { return G; }, get round() { return R; } };
})(window.Kolb);
