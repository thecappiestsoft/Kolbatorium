/* Zamówienia dla klasy: które związki da się otrzymać na danym poziomie i jakimi reakcjami. Bez DOM-u i bez sieci. */
(function (K) {
  "use strict";
  const cache = {};
  /** Najkrótsza droga od pierwiastków do każdego związku: {id: {depth, r}}. */
  function ways(L) {
    if (cache[L]) return cache[L];
    const w = {}; K.ELS.forEach(e => { if (K.S[e].lvl <= L) w[e] = { depth: 0, r: null }; });
    for (let go = true; go;) {
      go = false;
      for (const r of K.R) {
        if (r.lvl > L || !r.in.every(i => w[i])) continue;
        const n = 1 + Math.max(...r.in.map(i => w[i].depth));
        for (const o of r.out) if (!w[o] || w[o].depth > n) { w[o] = { depth: n, r }; go = true; }
      }
    }
    return cache[L] = w;
  }
  /** Reakcje potrzebne do otrzymania związku, w kolejności wykonywania. have(id) mówi, co już jest w szafce. */
  function route(id, L, have) {
    const w = ways(L), out = [], seen = new Set();
    (function go(x) {
      if (seen.has(x) || K.S[x].el || (have && have(x)) || !w[x]) return;
      seen.add(x); w[x].r.in.forEach(go); if (!out.includes(w[x].r)) out.push(w[x].r);
    })(id);
    return out;
  }
  /** Losuje n związków z danego poziomu, od najprostszych. Długie syntezy (ponad 3 reakcje) pomija. */
  function draw(L, n, rnd) {
    const pool = K.CMPS.filter(id => K.S[id].lvl === L && ways(L)[id] && route(id, L).length <= 3), got = [];
    while (got.length < n && pool.length) got.push(pool.splice(Math.floor((rnd || Math.random)() * pool.length), 1)[0]);
    return got.sort((a, b) => route(a, L).length - route(b, L).length || K.S[a].p - K.S[b].p);
  }
  Object.assign(K, { orders: { route, draw } });
})(window.Kolb);
