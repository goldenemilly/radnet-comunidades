/* Laboratorio grupal independiente (laboratorio.html):
   Núcleo matemático completo (PCA por método de potencias + grafo k-NN + PageRank + Louvain +
   correlación móvil leave-one-out con control de lluvia) acoplado a un Tacómetro de Peligro Nuclear,
   diagnóstico cómico por fase y votación grupal de despacho antinuclear. */
(function () {
  'use strict';

  /* ===== 1. Simulación + PCA + Grafo + PageRank + Louvain + Desviación ===== */
  const T = 730, WIN = 90, STEP = 15;
  const CH = ['R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09'];
  const BASE = [3198, 2036, 572, 345, 199, 233, 148, 46];
  const GAIN = [1.0, 0.9, 1.15, 0.8, 1.2, 0.7, 1.1, 0.6];

  const REG = [
    { id: 'SE', nombre: 'Sureste', fase: 0.30 },
    { id: 'SW', nombre: 'Suroeste', fase: 0.55 },
    { id: 'MN', nombre: 'Norte y montaña', fase: 0.80 },
    { id: 'NE', nombre: 'Noreste', fase: 0.05 }
  ];
  const ST = [
    ['Birmingham', 'AL', 33.52, -86.80, 0], ['Mobile', 'AL', 30.69, -88.04, 0], ['Atlanta', 'GA', 33.75, -84.39, 0],
    ['Jacksonville', 'FL', 30.33, -81.66, 0], ['Miami', 'FL', 25.76, -80.19, 0], ['Baton Rouge', 'LA', 30.45, -91.15, 0],
    ['Jackson', 'MS', 32.30, -90.18, 0], ['Little Rock', 'AR', 34.75, -92.29, 0],
    ['Phoenix', 'AZ', 33.45, -112.07, 1], ['Tucson', 'AZ', 32.22, -110.97, 1], ['Las Vegas', 'NV', 36.17, -115.14, 1],
    ['San Diego', 'CA', 32.72, -117.16, 1], ['Los Angeles', 'CA', 34.05, -118.24, 1], ['Albuquerque', 'NM', 35.08, -106.65, 1],
    ['El Paso', 'TX', 31.76, -106.49, 1],
    ['Seattle', 'WA', 47.61, -122.33, 2], ['Portland', 'OR', 45.52, -122.68, 2], ['Boise', 'ID', 43.62, -116.20, 2],
    ['Salt Lake City', 'UT', 40.76, -111.89, 2], ['Denver', 'CO', 39.74, -104.99, 2], ['Billings', 'MT', 45.78, -108.50, 2],
    ['Bismarck', 'ND', 46.81, -100.78, 2], ['St. Paul', 'MN', 44.95, -93.09, 2],
    ['Boston', 'MA', 42.36, -71.06, 3], ['New York', 'NY', 40.71, -74.01, 3], ['Philadelphia', 'PA', 39.95, -75.17, 3],
    ['Chicago', 'IL', 41.88, -87.63, 3], ['Detroit', 'MI', 42.33, -83.05, 3], ['Hartford', 'CT', 41.76, -72.68, 3],
    ['Portland ME', 'ME', 43.66, -70.26, 3], ['Pittsburgh', 'PA', 40.44, -80.00, 3]
  ].map((s, i) => ({ id: i, nombre: s[0], estado: s[1], lat: s[2], lon: s[3], reg: s[4] }));

  const N = ST.length;
  const DECOY = ST.findIndex((s) => s.nombre === 'Tucson');   // trampa: lluvia local prolongada
  const ANOM = ST.findIndex((s) => s.nombre === 'Chicago');   // anomalía real: se desacopla de su comunidad

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    let u = 0; while (u === 0) u = r();
    const v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function ar1(r, n, phi, sd) {
    const x = new Array(n); x[0] = gauss(r) * sd;
    const k = sd * Math.sqrt(1 - phi * phi);
    for (let t = 1; t < n; t++) x[t] = phi * x[t - 1] + k * gauss(r);
    return x;
  }

  function simulate(seed) {
    const r = mulberry32(seed);
    const nat = ar1(r, T, 0.97, 1);
    const regSig = [], regRain = [];
    REG.forEach((g) => {
      const w = ar1(r, T, 0.88, 0.7), rain = new Array(T).fill(false);
      for (let t = 0; t < T; t++) if (r() < 0.035) { const L = 1 + Math.floor(r() * 3); for (let d = 0; d < L && t + d < T; d++) rain[t + d] = true; }
      regSig.push(w.map((v, t) => v + 0.9 * Math.sin(2 * Math.PI * (t / 365 + g.fase)) + (rain[t] ? 1.3 : 0)));
      regRain.push(rain);
    });
    const z = [], rainMask = [], raw = [];
    for (let i = 0; i < N; i++) {
      const s = ST[i], sd = 0.35 + 0.35 * r();
      const loc = ar1(r, T, 0.8, sd);
      const mask = regRain[s.reg].slice();
      const zi = new Array(T);
      const loc2 = ar1(r, T, 0.9, 1.6);
      for (let t = 0; t < T; t++) {
        let v = 0.9 * nat[t] + regSig[s.reg][t] + loc[t];
        if (i === ANOM && t >= 420) v = 0.15 * (0.9 * nat[t] + regSig[s.reg][t]) + loc2[t];
        zi[t] = v;
      }
      if (i === DECOY) for (let t = 300; t < 392; t++) { zi[t] += 1.2 + 2.2 * gauss(r); mask[t] = true; }
      z.push(zi); rainMask.push(mask);
      const X = BASE.map((b, j) => {
        const sdRel = 0.6 / Math.sqrt(b);
        return zi.map((v) => b * (1 + 0.018 * GAIN[j] * v + sdRel * gauss(r)));
      });
      raw.push(X);
    }
    return { z, rainMask, raw };
  }

  function zscoreCols(X) {
    return X.map((c) => {
      const m = c.reduce((a, b) => a + b, 0) / c.length;
      const s = Math.sqrt(c.reduce((a, b) => a + (b - m) * (b - m), 0) / c.length);
      return c.map((v) => (v - m) / s);
    });
  }
  function pca(X, kmax) {
    const Z = zscoreCols(X), p = Z.length, n = Z[0].length;
    const C = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => { let s = 0; for (let t = 0; t < n; t++) s += Z[a][t] * Z[b][t]; return s / n; }));
    const vals = [], vecs = [];
    let M = C.map((r) => r.slice());
    for (let c = 0; c < kmax; c++) {
      let v = Array.from({ length: p }, (_, i) => 1 + 0.1 * i), lam = 0;
      for (let it = 0; it < 500; it++) {
        const w = M.map((row) => row.reduce((a, b, i) => a + b * v[i], 0));
        const nr = Math.sqrt(w.reduce((a, b) => a + b * b, 0)); if (nr < 1e-12) break;
        const nv = w.map((x) => x / nr); const d = nv.reduce((a, b, i) => a + Math.abs(b - v[i]), 0);
        v = nv; lam = nr; if (d < 1e-12) break;
      }
      const sg = v.reduce((a, b) => a + b, 0) < 0 ? -1 : 1; v = v.map((x) => x * sg);
      vals.push(lam); vecs.push(v);
      M = M.map((row, a) => row.map((x, b) => x - lam * v[a] * v[b]));
    }
    const scores = vecs.map((v) => Array.from({ length: n }, (_, t) => { let s = 0; for (let a = 0; a < p; a++) s += v[a] * Z[a][t]; return s; }));
    return { Z, vals, vecs, expl: vals.map((l) => l / p), scores };
  }

  function pearson(a, b, ok) {
    let n = 0, sa = 0, sb = 0;
    for (let t = 0; t < a.length; t++) if (!ok || ok[t]) { n++; sa += a[t]; sb += b[t]; }
    if (n < 2) return NaN;
    const ma = sa / n, mb = sb / n; let c = 0, va = 0, vb = 0;
    for (let t = 0; t < a.length; t++) if (!ok || ok[t]) { const x = a[t] - ma, y = b[t] - mb; c += x * y; va += x * x; vb += y * y; }
    return c / Math.sqrt(va * vb);
  }
  function corrMatrix(S) {
    const n = S.length, R = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) { R[i][i] = 1; for (let j = i + 1; j < n; j++) R[i][j] = R[j][i] = pearson(S[i], S[j]); }
    return R;
  }

  function knnGraph(R, k) {
    const n = R.length, W = Array.from({ length: n }, () => new Array(n).fill(0)), edges = [];
    for (let i = 0; i < n; i++) {
      const idx = [...Array(n).keys()].filter((j) => j !== i).sort((a, b) => R[i][b] - R[i][a]).slice(0, k);
      idx.forEach((j) => { const w = Math.max(R[i][j], 0); if (w > 0) { W[i][j] = w; W[j][i] = w; } });
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (W[i][j] > 0) edges.push([i, j, W[i][j]]);
    return { W, edges };
  }
  function components(W) {
    const n = W.length, seen = new Array(n).fill(false); let c = 0;
    for (let s = 0; s < n; s++) {
      if (seen[s]) continue; c++;
      const q = [s]; seen[s] = true;
      while (q.length) { const u = q.pop(); for (let v = 0; v < n; v++) if (W[u][v] > 0 && !seen[v]) { seen[v] = true; q.push(v); } }
    }
    return c;
  }

  function transition(W) {
    return W.map((row) => { const s = row.reduce((a, b) => a + b, 0); return s > 0 ? row.map((x) => x / s) : row.map(() => 1 / row.length); });
  }
  function pagerank(W, alpha) {
    const n = W.length, P = transition(W); let r = new Array(n).fill(1 / n), it = 0;
    for (; it < 500; it++) {
      const nr = new Array(n).fill((1 - alpha) / n);
      for (let i = 0; i < n; i++) { const ri = alpha * r[i], Pi = P[i]; for (let j = 0; j < n; j++) nr[j] += ri * Pi[j]; }
      const d = nr.reduce((a, b, i) => a + Math.abs(b - r[i]), 0); r = nr; if (d < 1e-10) { it++; break; }
    }
    return { r, it, P };
  }

  function louvainOnce(W0, gamma, rand) {
    let W = W0.map((r) => r.slice()), members = W.map((_, i) => [i]);
    const m2 = W0.reduce((a, r) => a + r.reduce((x, y) => x + y, 0), 0);
    while (true) {
      const n = W.length, k = W.map((r) => r.reduce((a, b) => a + b, 0));
      const comm = [...Array(n).keys()], tot = k.slice(); let moved = false, improved = true, guard = 0;
      while (improved && guard++ < 50) {
        improved = false;
        const order = [...Array(n).keys()];
        for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
        for (const i of order) {
          const ci = comm[i]; tot[ci] -= k[i];
          const wc = new Map();
          for (let j = 0; j < n; j++) if (j !== i && W[i][j] > 0) wc.set(comm[j], (wc.get(comm[j]) || 0) + W[i][j]);
          let best = ci, bg = (wc.get(ci) || 0) - gamma * tot[ci] * k[i] / m2;
          for (const [c, w] of wc) { const g = w - gamma * tot[c] * k[i] / m2; if (g > bg + 1e-12) { bg = g; best = c; } }
          tot[best] += k[i]; if (best !== ci) { comm[i] = best; improved = true; moved = true; }
        }
      }
      if (!moved) break;
      const lab = [...new Set(comm)], map = new Map(lab.map((c, i) => [c, i])), nn = lab.length;
      const NW = Array.from({ length: nn }, () => new Array(nn).fill(0)), nm = Array.from({ length: nn }, () => []);
      for (let i = 0; i < n; i++) { const a = map.get(comm[i]); nm[a].push(...members[i]); for (let j = 0; j < n; j++) if (W[i][j] > 0) NW[a][map.get(comm[j])] += W[i][j]; }
      W = NW; members = nm; if (nn === 1) break;
    }
    const label = new Array(W0.length); members.forEach((ms, c) => ms.forEach((i) => { label[i] = c; }));
    return label;
  }
  function modularity(W, label, gamma) {
    const m2 = W.reduce((a, r) => a + r.reduce((x, y) => x + y, 0), 0), k = W.map((r) => r.reduce((a, b) => a + b, 0)), n = W.length;
    const inC = {}, totC = {};
    for (let i = 0; i < n; i++) { totC[label[i]] = (totC[label[i]] || 0) + k[i]; for (let j = 0; j < n; j++) if (label[i] === label[j]) inC[label[i]] = (inC[label[i]] || 0) + W[i][j]; }
    let q = 0; for (const c in totC) q += (inC[c] || 0) / m2 - gamma * Math.pow(totC[c] / m2, 2);
    return q;
  }
  function louvain(W, gamma, runs) {
    let best = null, bq = -Infinity;
    for (let s = 0; s < (runs || 12); s++) { const lab = louvainOnce(W, gamma, mulberry32(101 + s)); const q = modularity(W, lab, gamma); if (q > bq + 1e-12) { bq = q; best = lab; } }
    const cnt = {}; best.forEach((c) => { cnt[c] = (cnt[c] || 0) + 1; });
    const ord = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || a - b), map = {}; ord.forEach((c, i) => { map[c] = i; });
    const label = best.map((c) => map[c]);
    return { label, q: modularity(W, label, 1), n: ord.length };
  }

  function median(a) { const b = a.slice().sort((x, y) => x - y), n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; }
  function communityMedian(S, label, i) {
    const mates = []; for (let j = 0; j < S.length; j++) if (j !== i && label[j] === label[i]) mates.push(j);
    if (mates.length < 2) return null;
    const out = new Array(T); for (let t = 0; t < T; t++) out[t] = median(mates.map((j) => S[j][t])); return out;
  }
  function windowCorr(S, label, rainMask, excludeRain) {
    const starts = []; for (let s = 0; s + WIN <= T; s += STEP) starts.push(s);
    const C = [];
    for (let i = 0; i < S.length; i++) {
      const med = communityMedian(S, label, i);
      if (!med) { C.push(starts.map(() => NaN)); continue; }
      C.push(starts.map((s) => {
        const a = S[i].slice(s, s + WIN), b = med.slice(s, s + WIN);
        const ok = excludeRain ? rainMask[i].slice(s, s + WIN).map((x) => !x) : null;
        const n = ok ? ok.filter(Boolean).length : WIN; if (n < 30) return NaN;
        return pearson(a, b, ok);
      }));
    }
    return { C, starts };
  }
  function percentile(vals, p) { const v = vals.filter((x) => isFinite(x)).sort((a, b) => a - b); if (!v.length) return NaN; const idx = (p / 100) * (v.length - 1), lo = Math.floor(idx), hi = Math.ceil(idx); return v[lo] + (v[hi] - v[lo]) * (idx - lo); }
  function flagStations(C, thr, minRun) {
    return C.map((row) => {
      let run = 0, best = 0, endAt = -1, below = 0;
      row.forEach((v, w) => { if (isFinite(v) && v < thr) { run++; below++; if (run > best) { best = run; endAt = w; } } else run = 0; });
      return { maxRun: best, endAt, below, flag: best >= minRun };
    });
  }

  /* ===== 2. Estado de la consola y cálculo de peligro ===== */
  const q = (s) => document.querySelector(s);
  const $ = (s) => document.querySelector(s.charAt(0) === '#' ? '#cf-' + s.slice(1) : s);
  const sim = simulate(7);
  const PC = sim.raw.map((X) => pca(X, 4));
  const IDX = (n) => ST.findIndex((s) => s.nombre === n);

  const STAGES = [
    { id: 'reducir', f: 'F1', name: 'Reducir canales γ' },
    { id: 'conectar', f: 'F2', name: 'Conectar red k-NN' },
    { id: 'centralidad', f: 'F3', name: 'PageRank y caminante' },
    { id: 'agrupar', f: 'F4', name: 'Comunidades Louvain' },
    { id: 'desvios', f: 'F5', name: 'Desvíos y lluvia' }
  ];

  const st = {
    stage: 'desvios', k: 5, alpha: 0.85, gamma: 1, pct: 3, run: 5, rain: false, kc: 1,
    sel1: IDX('Phoenix'), sel5: DECOY, pin: -1, hover: -1, walk: null
  };
  let S, R, G, PR, LV, WC, THR, FL, nComp = 1, peligroActual = 0;

  function recompute() {
    // Si kc > 1, mezclamos componentes ruidosas para que se sienta el efecto real de meter ruido al grafo
    S = PC.map((p) => {
      if (st.kc === 1) return p.scores[0];
      return p.scores[0].map((v, t) => {
        let s = v;
        for (let c = 1; c < st.kc; c++) s += 0.55 * p.scores[c][t];
        return s;
      });
    });
    R = corrMatrix(S);
    G = knnGraph(R, st.k);
    nComp = components(G.W);
    PR = pagerank(G.W, st.alpha);
    LV = louvain(G.W, st.gamma, 12);
    WC = windowCorr(S, LV.label, sim.rainMask, st.rain);
    THR = percentile(WC.C.flat(), st.pct);
    FL = flagStations(WC.C, THR, st.run);
  }

  /* ===== 3. Gráfico de Peligro Nuclear (Tacómetro + Barras + Bitácora cómica) ===== */
  function evaluarPeligro() {
    const rF1 = st.kc === 1 ? 4 : st.kc === 2 ? 28 : st.kc === 3 ? 62 : 90;
    const rF2 = nComp > 1 ? Math.min(100, 65 + (nComp - 1) * 18) : (st.k >= 7 ? 52 : st.k <= 2 ? 42 : 6);
    const rF3 = st.alpha > 0.96 ? 68 : st.alpha < 0.62 ? 55 : Math.round(Math.abs(st.alpha - 0.85) * 120);
    const rF4 = LV.n > 7 ? Math.min(100, 45 + (LV.n - 7) * 14) : (LV.n < 3 ? 72 : (LV.q < 0.45 ? 48 : 8));

    const marcadas = FL.map((f, i) => ({ f, i })).filter((x) => x.f.flag);
    const nMarc = marcadas.length;
    const tucsonFlag = FL[DECOY].flag;
    const chicagoFlag = FL[ANOM].flag;

    let rF5 = 8;
    if (nMarc === 0) rF5 = 88; // ceguera total: Chicago sin detectar
    else if (nMarc > 4) rF5 = Math.min(100, 50 + (nMarc - 4) * 11);
    else {
      if (!chicagoFlag) rF5 += 60;
      if (tucsonFlag) rF5 += 46;
      if (!st.rain) rF5 += 22;
      if (nMarc > 1 && chicagoFlag && !tucsonFlag) rF5 += (nMarc - 1) * 20;
    }
    rF5 = Math.min(100, rF5);

    // Índice global (ponderando fuerte red, comunidades y alarmas)
    let total = Math.round(0.12 * rF1 + 0.23 * rF2 + 0.08 * rF3 + 0.22 * rF4 + 0.35 * rF5);
    if (nComp > 2 || nMarc >= 9 || (LV.n >= 10 && nMarc === 0)) total = Math.max(total, 94);
    if (st.kc === 1 && nComp === 1 && LV.n >= 3 && LV.n <= 6 && st.rain && chicagoFlag && !tucsonFlag && nMarc === 1) {
      total = 6;
    }
    total = Math.max(4, Math.min(100, total));

    // Mensaje cómico según el peor síntoma actual
    let msg = '';
    if (total >= 85) {
      if (nMarc >= 7) msg = `💥 ¡PÁNICO NACIONAL! Marcaste ${nMarc} ciudades al mismo tiempo: ordenaste evacuar medio país y colapsaste las autopistas.`;
      else if (nComp > 1) msg = `💥 ¡RED PARTIDA EN ${nComp} PEDAZOS (k = ${st.k})! Medio país quedó incomunicado y los sensores aislados entraron en histeria.`;
      else if (LV.n > 8) msg = `💥 ¡BALCANIZACIÓN NUCLEAR! Con γ = ${st.gamma.toFixed(2)} creaste ${LV.n} micro-sindicatos de sensores; ya nadie tiene comunidad válida.`;
      else msg = `💥 ¡CONSOLA AL BORDE DE FUSIÓN! Tus hiperparámetros dejaron ciego al búnker mientras Chicago brilla en la oscuridad.`;
    } else if (!chicagoFlag) {
      msg = `🙈 ¡MODO AVESTRUZ! 0 alertas en Chicago: pusiste un umbral tan estricto que un reactor podría bailar tap junto al sensor sin que te enteres.`;
    } else if (tucsonFlag && !st.rain) {
      msg = `🌧️ ¡TRAMPA METEOROLÓGICA ACTIVA! Tucson aparece en alerta roja solo por una temporada de lluvia. Activa «Excluir días de lluvia» en F5 antes de mandar al escuadrón.`;
    } else if (st.kc > 2) {
      msg = `📡 Estás metiendo ${st.kc} componentes de PCA: los canales altos (R08–R09) están colando estática cuántica en la red.`;
    } else if (nMarc > 1) {
      msg = `⚠️ Atrapaste a Chicago, pero todavía tienes ${nMarc - 1} falsa(s) alarma(s). Ajusta umbral/racha o k para afinar la puntería.`;
    } else {
      msg = `✅ ¡CALIBRACIÓN DE MAESTRO! Red conexa, lluvia filtrada, Tucson absuelta y únicamente Chicago marcada. ¡Voten y despachen el helicóptero!`;
    }

    return {
      total,
      filas: [
        { k: 'F1 · Ruido de canales', v: rF1 },
        { k: 'F2 · Fractura de red', v: rF2 },
        { k: 'F3 · Deriva PageRank', v: rF3 },
        { k: 'F4 · Caos de Louvain', v: rF4 },
        { k: 'F5 · Falsas alarmas / 🌧', v: rF5 }
      ],
      msg,
      optimo: total <= 22 && chicagoFlag && !tucsonFlag
    };
  }

  function arcoSVG(cx, cy, r, a0, a1) {
    const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }

  function dibujarPeligro() {
    const p = evaluarPeligro();
    peligroActual = p.total;
    document.body.classList.toggle('alerta-alta', p.total >= 55 && p.total < 85);
    document.body.classList.toggle('explosion', p.total >= 85);

    const cx = 130, cy = 122, r = 94;
    const ang = -Math.PI + (p.total / 100) * Math.PI;
    const nx = cx + (r - 14) * Math.cos(ang), ny = cy + (r - 14) * Math.sin(ang);
    const colPeligro = p.total < 26 ? '#a8ff3e' : p.total < 56 ? '#f4d35e' : p.total < 85 ? '#ff6624' : '#ff2e2e';

    const tramos = [
      [-Math.PI, -Math.PI * 0.75, '#a8ff3e'],
      [-Math.PI * 0.75, -Math.PI * 0.45, '#f4d35e'],
      [-Math.PI * 0.45, -Math.PI * 0.16, '#ff6624'],
      [-Math.PI * 0.16, 0, '#ff2e2e']
    ];
    let marcas = '';
    for (let v = 0; v <= 100; v += 25) {
      const a = -Math.PI + (v / 100) * Math.PI;
      const x1 = cx + (r + 5) * Math.cos(a), y1 = cy + (r + 5) * Math.sin(a);
      const x2 = cx + (r + 16) * Math.cos(a), y2 = cy + (r + 16) * Math.sin(a);
      marcas += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#35584a" stroke-width="1.5"/>`;
      const tx = cx + (r + 26) * Math.cos(a), ty = cy + (r + 26) * Math.sin(a);
      marcas += `<text x="${tx.toFixed(1)}" y="${(ty + 4).toFixed(1)}" text-anchor="middle" style="font:600 10px var(--mono);fill:#748c81">${v}%</text>`;
    }

    q('#gauge-svg').innerHTML = `
      ${tramos.map(([a0, a1, c]) => `<path d="${arcoSVG(cx, cy, r, a0, a1)}" fill="none" stroke="${c}" stroke-width="14" opacity=".24"/>`).join('')}
      <path d="${arcoSVG(cx, cy, r, -Math.PI, Math.max(-Math.PI + 0.03, ang))}" fill="none" stroke="${colPeligro}" stroke-width="14" stroke-linecap="round"/>
      ${marcas}
      <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${colPeligro}" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="${cx}" cy="${cy}" r="7" fill="${colPeligro}" stroke="#060c0a" stroke-width="2"/>
      <text x="${cx}" y="${cy + 28}" text-anchor="middle" style="font:700 24px var(--mono);fill:${colPeligro}">${p.total} %</text>
    `;

    const estEl = q('#gauge-estado');
    if (p.total < 26) {
      estEl.textContent = '☕ DEFCON 5 · Consola estable';
      estEl.style.background = 'rgba(168,255,62,.14)'; estEl.style.color = '#a8ff3e';
    } else if (p.total < 56) {
      estEl.textContent = '😅 DEFCON 3 · Sudor frío en cabina';
      estEl.style.background = 'rgba(244,211,94,.15)'; estEl.style.color = '#f4d35e';
    } else if (p.total < 85) {
      estEl.textContent = '🚨 DEFCON 2 · Sirena y humo';
      estEl.style.background = 'rgba(255,102,36,.18)'; estEl.style.color = '#ffa463';
    } else {
      estEl.textContent = '💥 DEFCON 1 · ¡EXPLOSIÓN INMINENTE!';
      estEl.style.background = 'rgba(255,46,46,.24)'; estEl.style.color = '#ff7b7b';
    }

    q('#barras-peligro').innerHTML = p.filas.map((f) => {
      const col = f.v < 25 ? '#a8ff3e' : f.v < 55 ? '#f4d35e' : f.v < 80 ? '#ff6624' : '#ff2e2e';
      return `<div class="bp-fila"><span>${f.k}</span><div class="bp-pista"><div class="bp-barra" style="width:${f.v}%;background:${col}"></div></div><span class="bp-val" style="color:${col}">${f.v}%</span></div>`;
    }).join('');

    const bit = q('#bitacora-comica');
    bit.textContent = p.msg;
    bit.style.borderLeftColor = colPeligro;
  }

  function sacudirConsola() {
    const w = q('#lab-wrap');
    w.classList.remove('sacudida');
    void w.offsetWidth;
    w.classList.add('sacudida');
  }

  /* ===== 4. Vistas F1–F5 ===== */
  const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);
  const colorOf = (l) => `var(--c${(l % 7) + 1})`;
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function dayLabel(t) { const d = new Date(Date.UTC(2023, 0, 1 + t)); return MES[d.getUTCMonth()] + ' ' + String(d.getUTCFullYear()).slice(2); }
  function pathOf(xs, ys) { return xs.map((x, i) => (i ? 'L' : 'M') + f1(x) + ' ' + f1(ys[i])).join(''); }
  const OUT = [[-124.7, 48.4], [-122.8, 49], [-95, 49], [-89.5, 48], [-84.5, 46.5], [-82.5, 45.3], [-82.4, 43], [-79, 43.2], [-76.5, 44], [-75, 45], [-71.5, 45], [-70.2, 46.8], [-67.8, 47.1], [-67, 44.8], [-70.5, 43], [-70.8, 42], [-70, 41.7], [-73.5, 41], [-74, 40.5], [-74, 39], [-75.5, 38], [-76, 37], [-75.5, 35.3], [-78, 33.8], [-81, 31.5], [-81.3, 30], [-80, 27], [-80.2, 25.3], [-81.2, 25.2], [-82.8, 27.8], [-83, 29.5], [-85, 29.7], [-87.5, 30.3], [-89.5, 30.2], [-89.2, 29], [-91, 29.2], [-93.8, 29.7], [-97.2, 27.8], [-97.2, 26], [-99.2, 26.5], [-100.5, 28.7], [-101.5, 29.7], [-103, 29], [-104.5, 29.7], [-106.5, 31.8], [-108.2, 31.8], [-108.2, 31.3], [-111, 31.3], [-114.8, 32.5], [-117.1, 32.5], [-118.5, 34], [-120.6, 34.6], [-121.9, 36.6], [-122.5, 37.8], [-123.8, 39.5], [-124.3, 40.4], [-124.1, 42], [-124.5, 43], [-124, 46.2]];
  const MX = (lon) => 30 + ((lon + 125) / 58) * 840;
  const MY = (lat) => 22 + ((50 - lat) / 25.5) * 462;
  const px = (s) => [MX(s.lon), MY(s.lat)];
  const outlinePath = () => OUT.map((p, i) => (i ? 'L' : 'M') + f1(MX(p[0])) + ' ' + f1(MY(p[1]))).join('') + 'Z';
  const active = () => (st.hover >= 0 ? st.hover : st.pin);

  function viewReducir() {
    const i = st.sel1, p = pca(sim.raw[i], 8), Z = p.Z;
    const x0 = 60, x1 = 880, yA = 34, hA = 250, nd = 365;
    const X = (t) => x0 + (t / (nd - 1)) * (x1 - x0), Y = (v) => yA + hA / 2 - (v / 4) * (hA / 2);
    let s = `<text class="ttl" x="${x0}" y="20">Monitor ${ST[i].nombre}: 8 canales γ (cian) se resumen en la serie c1 (lima)</text>`;
    [-3, 0, 3].forEach((v) => { s += `<line class="grid" x1="${x0}" x2="${x1}" y1="${Y(v)}" y2="${Y(v)}"/><text class="mono" x="${x0 - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`; });
    for (let t = 0; t < nd; t += 60) s += `<text x="${X(t)}" y="${yA + hA + 18}" text-anchor="middle">${dayLabel(t)}</text>`;
    s += `<text x="14" y="${yA + hA / 2}" transform="rotate(-90 14 ${yA + hA / 2})" text-anchor="middle">desviaciones estándar</text>`;
    Z.forEach((c) => { const xs = [], ys = []; for (let t = 0; t < nd; t++) { xs.push(X(t)); ys.push(Y(c[t])); } s += `<path d="${pathOf(xs, ys)}" fill="none" stroke="var(--blue)" stroke-width="1" opacity=".28"/>`; });
    const sc = p.scores[0], sd = Math.sqrt(p.vals[0]); const xs = [], ys = []; for (let t = 0; t < nd; t++) { xs.push(X(t)); ys.push(Y(sc[t] / sd)); }
    s += `<path d="${pathOf(xs, ys)}" fill="none" stroke="var(--rad)" stroke-width="2.5" stroke-linejoin="round"/>`;
    const yB = 350, hB = 150;
    s += `<text class="ttl" x="${x0}" y="${yB - 22}">Señal explicada por componente</text>`;
    const bw = 34, gap = 14;
    p.expl.forEach((e, c) => {
      const x = x0 + c * (bw + gap), h = (e * hB) / 0.6, kept = c < st.kc;
      s += `<rect x="${x}" y="${yB + hB - h}" width="${bw}" height="${h}" fill="${kept ? (c === 0 ? 'var(--rad)' : 'var(--orange)') : 'var(--line)'}"/>
            <text class="mono" x="${x + bw / 2}" y="${yB + hB - h - 5}" text-anchor="middle">${Math.round(e * 100)}%</text>
            <text x="${x + bw / 2}" y="${yB + hB + 16}" text-anchor="middle">C${c + 1}</text>`;
    });
    s += `<line class="axis" x1="${x0 - 4}" x2="${x0 + 8 * (bw + gap)}" y1="${yB + hB}" y2="${yB + hB}"/>`;
    const xl = 520, wl = 330;
    s += `<text class="ttl" x="${xl}" y="${yB - 22}">Peso de cada canal γ en c1</text>`;
    const v = p.vecs[0], bw2 = 28, g2 = (wl - 8 * bw2) / 7;
    v.forEach((a, j) => {
      const x = xl + j * (bw2 + g2), h = (Math.abs(a) * hB) / 0.6;
      s += `<rect x="${x}" y="${yB + hB - h}" width="${bw2}" height="${h}" fill="var(--blue)"/>
            <text class="mono" x="${x + bw2 / 2}" y="${yB + hB - h - 5}" text-anchor="middle">${f2(a)}</text>
            <text x="${x + bw2 / 2}" y="${yB + hB + 16}" text-anchor="middle">${CH[j]}</text>`;
    });
    s += `<line class="axis" x1="${xl - 4}" x2="${xl + wl}" y1="${yB + hB}" y2="${yB + hB}"/>`;
    return { vb: '0 0 900 540', html: s };
  }

  function mapBase() { return `<path d="${outlinePath()}" fill="var(--soft)" stroke="var(--line)" stroke-width="1.5"/>`; }
  function edgesSvg(hi) {
    let s = '';
    G.edges.forEach(([a, b, w]) => {
      const [x1, y1] = px(ST[a]), [x2, y2] = px(ST[b]);
      const on = hi >= 0 && (a === hi || b === hi);
      const dim = hi >= 0 && !on;
      s += `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${on ? 'var(--rad)' : 'var(--gray)'}" stroke-width="${f2(0.6 + 2.6 * w * (on ? 1.3 : 1))}" opacity="${on ? 0.95 : (dim ? 0.12 : 0.14 + 0.5 * w)}" stroke-linecap="round"/>`;
    });
    return s;
  }
  function nodesSvg(rFn, fillFn, labelFn) {
    const a = active(); let s = '';
    ST.forEach((n, i) => {
      const [x, y] = px(n), r = rFn(i), isA = i === a;
      s += `<circle class="node" data-i="${i}" cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${fillFn(i)}" ${isA ? 'style="stroke:var(--rad);stroke-width:3"' : ''}/>`;
    });
    ST.forEach((n, i) => {
      const [x, y] = px(n), show = labelFn(i);
      if (show || i === a) s += `<text class="lbl ${i === a || show === 'on' ? 'on' : ''}" x="${f1(x + rFn(i) + 4)}" y="${f1(y + 4)}">${n.nombre}</text>`;
    });
    return s;
  }

  function viewConectar() {
    const a = active();
    return { vb: '0 0 900 500', html: mapBase() + edgesSvg(a) + nodesSvg(() => 7.2, () => 'var(--rad)', () => false) };
  }
  function rPR(i) { const rel = PR.r[i] * N; return 3 + 9 * rel * rel; }
  function viewCentralidad() {
    const order = PR.r.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]);
    const top = new Set(order.slice(0, 3).map((x) => x[1])), low = new Set(order.slice(-3).map((x) => x[1]));
    const w = st.walk; let ring = '';
    if (w && w.steps > 0) ST.forEach((n, i) => { const [x, y] = px(n), e = w.counts[i] / w.steps; ring += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(3 + 9 * (e * N) * (e * N))}" fill="none" stroke="var(--rad)" stroke-width="1.8" pointer-events="none"/>`; });
    let cur = ''; if (w) { const [x, y] = px(ST[w.pos]); cur = `<circle cx="${f1(x)}" cy="${f1(y)}" r="5" fill="var(--rad)" stroke="#060c0a" stroke-width="1.5" pointer-events="none"/>`; }
    const a = active();
    return {
      vb: '0 0 900 500',
      html: mapBase() + edgesSvg(a) +
        nodesSvg(rPR, () => 'color-mix(in srgb, var(--blue) 82%, transparent)', (i) => top.has(i) || low.has(i)) + ring + cur +
        `<text x="30" y="494" class="mono">tamaño = PageRank${w ? ' · anillo lima = visitas del inspector aleatorio' : ''}</text>`
    };
  }
  function viewAgrupar() {
    return {
      vb: '0 0 900 500',
      html: mapBase() + edgesSvg(-1).replace(/opacity="[^"]*"/g, () => 'opacity=".14"') +
        nodesSvg(() => 8.5, (i) => colorOf(LV.label[i]), () => false)
    };
  }
  function heatFill(v) {
    if (!isFinite(v)) return 'var(--line)';
    if (v < THR) return 'var(--orange)';
    const t = Math.max(0, Math.min(1, (v - THR) / (0.95 - THR)));
    return `color-mix(in srgb, var(--blue) ${Math.round(25 + 75 * t)}%, var(--panel))`;
  }
  function viewDesvios() {
    const i = st.sel5, nW = WC.starts.length;
    const x0 = 120, x1 = 880, yA = 40, hA = 210;
    const cx = (w) => x0 + ((WC.starts[w] + WIN / 2) / T) * (x1 - x0), Y = (v) => yA + (1 - (Math.max(-0.2, Math.min(1, v)) + 0.2) / 1.2) * hA;
    const lab = LV.label[i];
    let s = `<text class="ttl" x="${x0}" y="22">☢ ${ST[i].nombre}: correlación con la mediana de su comunidad (ventanas de ${WIN} días)</text>`;
    [0, 0.5, 1].forEach((v) => { s += `<line class="grid" x1="${x0}" x2="${x1}" y1="${Y(v)}" y2="${Y(v)}"/><text class="mono" x="${x0 - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`; });
    for (let t = 0; t < T; t += 120) s += `<text x="${x0 + (t / T) * (x1 - x0)}" y="${yA + hA + 18}" text-anchor="middle">${dayLabel(t)}</text>`;
    ST.forEach((n, j) => {
      if (j !== i && LV.label[j] === lab) {
        const pts = []; WC.C[j].forEach((v, w) => { if (isFinite(v)) pts.push([cx(w), Y(v)]); });
        if (pts.length > 1) s += `<path d="${pts.map((p, q2) => (q2 ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('')}" fill="none" stroke="${colorOf(lab)}" stroke-width="1" opacity=".32"/>`;
      }
    });
    const f = FL[i];
    if (f.flag) { const w0 = f.endAt - f.maxRun + 1; s += `<rect x="${f1(cx(w0) - 6)}" y="${yA}" width="${f1(cx(f.endAt) - cx(w0) + 12)}" height="${hA}" fill="var(--orange)" opacity=".16"/>`; }
    s += `<line x1="${x0}" x2="${x1}" y1="${Y(THR)}" y2="${Y(THR)}" stroke="var(--orange)" stroke-width="1.6" stroke-dasharray="6 4"/><text class="mono" x="${x1}" y="${Y(THR) - 6}" text-anchor="end" style="fill:var(--orange)">umbral ${f2(THR)}</text>`;
    const pts = [], dots = [];
    WC.C[i].forEach((v, w) => { if (isFinite(v)) { pts.push([cx(w), Y(v)]); dots.push(`<circle cx="${f1(cx(w))}" cy="${f1(Y(v))}" r="3.5" fill="${v < THR ? 'var(--orange)' : 'var(--blue)'}"/>`); } });
    if (pts.length > 1) s += `<path d="${pts.map((p, q2) => (q2 ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('')}" fill="none" stroke="var(--blue)" stroke-width="2.2"/>` + dots.join('');
    const yH = 300, rh = 9.5, order = [...Array(N).keys()].sort((a, b) => LV.label[a] - LV.label[b] || ST[a].nombre.localeCompare(ST[b].nombre));
    const cw = (x1 - x0) / nW;
    s += `<text class="ttl" x="${x0}" y="${yH - 10}">Las 31 ciudades por comunidad (azul: normal, naranja: bajo umbral · haz clic en una fila para inspeccionarla)</text>`;
    order.forEach((j, r) => {
      const y = yH + r * rh, fl = FL[j].flag, sel = j === i;
      s += `<g class="row" data-j="${j}"><rect x="0" y="${f1(y)}" width="900" height="${rh}" fill="transparent"/>`;
      s += `<rect x="102" y="${f1(y + 1)}" width="6" height="${rh - 2}" fill="${colorOf(LV.label[j])}"/>`;
      s += `<text x="98" y="${f1(y + rh - 1.5)}" text-anchor="end" style="font-size:9.5px;${sel || fl ? 'fill:var(--orange);font-weight:600' : ''}">${ST[j].nombre}</text>`;
      WC.C[j].forEach((v, w) => { s += `<rect x="${f1(x0 + w * cw)}" y="${f1(y + 0.5)}" width="${f1(cw - 1)}" height="${rh - 1}" fill="${heatFill(v)}"/>`; });
      if (fl) s += `<rect x="${x0}" y="${f1(y)}" width="${f1(x1 - x0)}" height="${rh}" fill="none" stroke="var(--orange)" stroke-width="1.4"/>`;
      if (sel) s += `<rect x="${x0 - 2}" y="${f1(y - 0.5)}" width="${f1(x1 - x0 + 4)}" height="${rh + 1}" fill="none" stroke="var(--rad)" stroke-width="1.5"/>`;
      s += `</g>`;
    });
    return { vb: `0 0 900 ${Math.round(yH + N * rh + 14)}`, html: s };
  }
  const VIEWS = { reducir: viewReducir, conectar: viewConectar, centralidad: viewCentralidad, agrupar: viewAgrupar, desvios: viewDesvios };

  /* ===== 5. Panel lateral de controles ===== */
  const stationOptions = (sel) => ST.map((s, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${s.nombre}, ${s.estado}</option>`).join('');
  const slider = (id, label, min, max, step, val, fmt) => `<label>${label}<span class="fila"><b id="cf-${id}-v">${fmt(val)}</b></span><input type="range" id="cf-${id}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;

  const PANELS = {
    reducir: () => `
      <h3>F1 · Reducir los 8 canales γ</h3>
      <dl class="cf-io">
        <dt>Reto</dt><dd>Los canales R08–R09 tienen poquitos conteos y mucho ruido cuántico. Si conservas demasiadas componentes, contaminas la red.</dd>
      </dl>
      <div class="cf-ctl">
        <label>Monitor<select id="cf-sel1">${stationOptions(st.sel1)}</select></label>
        ${slider('kc', 'Componentes PCA usadas en la red', 1, 4, 1, st.kc, (v) => v)}
      </div>
      <div class="cf-read" id="cf-read"></div>`,
    conectar: () => `
      <h3>F2 · Conectar estaciones parecidas</h3>
      <dl class="cf-io">
        <dt>Reto</dt><dd>Si <b>k</b> es muy chico, el país se rompe en islas desconectadas. Si es muy grande, mezclas climas opuestos.</dd>
      </dl>
      <div class="cf-ctl">${slider('k', 'Vecinos por estación (k)', 1, 8, 1, st.k, (v) => v)}</div>
      <div class="cf-read" id="cf-read"></div>
      <p class="nota">Pasa el cursor o haz clic sobre un nodo para inspeccionar sus enlaces.</p>`,
    centralidad: () => `
      <h3>F3 · Medir centralidad (PageRank)</h3>
      <dl class="cf-io">
        <dt>Reto</dt><dd>Suelta al inspector aleatorio: sigue enlaces con probabilidad <b>α</b> y se teletransporta con <b>1 − α</b>.</dd>
      </dl>
      <div class="cf-ctl">
        ${slider('alpha', 'Amortiguamiento α', 0.5, 0.99, 0.01, st.alpha, (v) => f2(+v))}
        <div class="cf-lab2">Inspector en helicóptero<div class="controles"><button class="btn" id="cf-walk">Soltar inspector</button><button class="btn" id="cf-walkreset">Reiniciar</button></div></div>
      </div>
      <div class="cf-read" id="cf-read"></div>`,
    agrupar: () => `
      <h3>F4 · Comunidades (Louvain)</h3>
      <dl class="cf-io">
        <dt>Reto</dt><dd>Si subes demasiado la resolución <b>γ</b>, creas decenas de micro-grupos sin vecinos suficientes para comparar.</dd>
      </dl>
      <div class="cf-ctl">${slider('gamma', 'Resolución γ de Louvain', 0.5, 5, 0.25, st.gamma, (v) => f2(+v))}</div>
      <div class="cf-read" id="cf-read"></div>`,
    desvios: () => `
      <h3>F5 · Detectar al culpable real</h3>
      <dl class="cf-io">
        <dt>Reto</dt><dd>Ajusta umbral, racha y el <b>filtro de lluvia</b> para descartar tormentas inocentes y aislar la anomalía verdadera.</dd>
      </dl>
      <div class="cf-ctl">
        <label>Monitor en detalle<select id="cf-sel5">${stationOptions(st.sel5)}</select></label>
        ${slider('pct', 'Umbral (percentil más bajo)', 1, 10, 1, st.pct, (v) => 'p' + v)}
        ${slider('run', 'Ventanas seguidas para alarma', 2, 10, 1, st.run, (v) => v)}
        <label class="chk" style="font-weight:600;color:var(--lluvia)"><input type="checkbox" id="cf-rain" ${st.rain ? 'checked' : ''}> 🌧 Excluir días de lluvia</label>
      </div>
      <div class="cf-read" id="cf-read"></div>`
  };

  const stat = (v, l) => `<div class="cf-stat"><b>${v}</b><span>${l}</span></div>`;

  function updateRead() {
    const el = $('#read'); if (!el) return; const a = active();
    if (st.stage === 'reducir') {
      const p = pca(sim.raw[st.sel1], 8), kept = p.expl.slice(0, st.kc).reduce((x, y) => x + y, 0);
      el.innerHTML = `<div class="cf-stats">${stat(Math.round(kept * 100) + ' %', 'señal usada')}${stat(st.kc === 1 ? 'Óptimo' : 'Con ruido', 'estado del filtro')}</div>`;
    }
    if (st.stage === 'conectar') {
      const deg = (2 * G.edges.length) / N;
      let h = `<div class="cf-stats">${stat(N, 'monitores')}${stat(G.edges.length, 'vínculos')}${stat(f1(deg), 'grado medio')}${stat(nComp, nComp === 1 ? 'red conexa ✓' : 'islas rotas ⚠')}</div>`;
      if (a >= 0) {
        const nb = G.W[a].map((w, j) => [w, j]).filter((x) => x[0] > 0).sort((x, y) => y[0] - x[0]);
        h += `<div class="cf-sub">${ST[a].nombre}: vecinas</div><ul class="cf-lista">${nb.map(([w, j]) => `<li><span>${ST[j].nombre}</span><b>${f2(w)}</b></li>`).join('')}</ul>`;
      }
      el.innerHTML = h;
    }
    if (st.stage === 'centralidad') {
      const o = PR.r.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]), w = st.walk;
      const li = (arr) => arr.map(([v, i]) => `<li><span>${ST[i].nombre}</span><b>${f2(v * 100)} %</b></li>`).join('');
      let err = ''; if (w && w.steps > 0) { const e = w.counts.reduce((s, c, i) => s + Math.abs(c / w.steps - PR.r[i]), 0); err = stat(w.steps, 'saltos') + stat(f2(e), 'error L1 vs PR'); }
      el.innerHTML = `<div class="cf-stats">${stat(PR.it, 'iteraciones')}${err}</div>
        <div class="cf-sub">Más centrales</div><ul class="cf-lista">${li(o.slice(0, 4))}</ul>
        <div class="cf-sub">Más aisladas</div><ul class="cf-lista">${li(o.slice(-3).reverse())}</ul>`;
    }
    if (st.stage === 'agrupar') {
      const groups = {}; LV.label.forEach((l, i) => (groups[l] = groups[l] || []).push(i));
      let h = `<div class="cf-stats">${stat(LV.n, 'comunidades')}${stat(f2(LV.q), 'modularidad Q')}</div>`;
      Object.keys(groups).forEach((l) => { h += `<div class="cf-sub"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${colorOf(+l)};margin-right:6px"></span>Comunidad ${+l + 1} · ${groups[l].length} est.</div><div>${groups[l].map((i) => `<span class="chip">${ST[i].nombre}</span>`).join('')}</div>`; });
      el.innerHTML = h;
    }
    if (st.stage === 'desvios') {
      const fl = FL.map((f, i) => ({ f, i })).filter((x) => x.f.flag).sort((x, y) => y.f.maxRun - x.f.maxRun);
      const me = FL[st.sel5];
      let h = `<div>${me.flag ? `<span class="cf-pill warn">☢ ${ST[st.sel5].nombre}: ALARMA (${me.maxRun} ventanas)</span>` : `<span class="cf-pill">✓ ${ST[st.sel5].nombre}: normal</span>`}</div>`;
      h += `<div class="cf-sub">Ciudades en alerta (${fl.length})</div>`;
      h += fl.length ? `<ul class="cf-lista">${fl.map(({ f, i }) => `<li><span><a href="#como-funciona" data-pick="${i}">${ST[i].nombre}, ${ST[i].estado}</a> · C${LV.label[i] + 1}</span><b>${f.maxRun} vent.</b></li>`).join('')}</ul>` : `<p class="nota">Ninguna ciudad marcada con estos parámetros.</p>`;
      el.innerHTML = h;
    }
  }

  /* ===== 6. Caminante aleatorio y ciclo de actualización ===== */
  function walkInit() { stopWalk(); st.walk = { pos: Math.floor(Math.random() * N), counts: new Array(N).fill(0), steps: 0, raf: 0, run: false }; }
  function stopWalk() { if (st.walk) { st.walk.run = false; cancelAnimationFrame(st.walk.raf); } }
  function stepWalk(w) {
    if (Math.random() < st.alpha) { const row = PR.P[w.pos]; let u = Math.random(), c = 0; for (let j = 0; j < N; j++) { c += row[j]; if (u <= c) { w.pos = j; break; } } }
    else w.pos = Math.floor(Math.random() * N);
    w.counts[w.pos]++; w.steps++;
  }
  function loopWalk() {
    const w = st.walk; if (!w || !w.run) return;
    for (let q2 = 0; q2 < 8; q2++) stepWalk(w);
    draw(); updateRead(); w.raf = requestAnimationFrame(loopWalk);
  }

  function draw() { const v = VIEWS[st.stage](); const svg = $('#svg'); svg.setAttribute('viewBox', v.vb); svg.innerHTML = v.html; }
  function update() {
    recompute();
    if (st.stage === 'centralidad' && st.walk) { stopWalk(); st.walk.counts.fill(0); st.walk.steps = 0; }
    draw(); updateRead(); dibujarPeligro();
  }

  function mountPanel() {
    const aside = $('#aside'); aside.innerHTML = PANELS[st.stage]();
    const bind = (id, key, conv, fmt) => { const el = $('#' + id); if (!el) return; el.addEventListener('input', () => { st[key] = conv(el.value); $('#' + id + '-v').textContent = fmt(st[key]); update(); }); };
    bind('kc', 'kc', Number, (v) => v); bind('k', 'k', Number, (v) => v); bind('alpha', 'alpha', Number, (v) => f2(v)); bind('gamma', 'gamma', Number, (v) => f2(v));
    bind('pct', 'pct', Number, (v) => 'p' + v); bind('run', 'run', Number, (v) => v);
    const s1 = $('#sel1'); if (s1) s1.addEventListener('change', () => { st.sel1 = +s1.value; draw(); updateRead(); });
    const s5 = $('#sel5'); if (s5) s5.addEventListener('change', () => { st.sel5 = +s5.value; draw(); updateRead(); });
    const rn = $('#rain'); if (rn) rn.addEventListener('change', () => { st.rain = rn.checked; update(); });
    const wb = $('#walk'); if (wb) wb.addEventListener('click', () => { if (!st.walk) walkInit(); const w = st.walk; w.run = !w.run; wb.textContent = w.run ? 'Detener' : 'Soltar inspector'; if (w.run) loopWalk(); });
    const wr = $('#walkreset'); if (wr) wr.addEventListener('click', () => { walkInit(); const b = $('#walk'); if (b) b.textContent = 'Soltar inspector'; draw(); updateRead(); });
  }

  $('#aside').addEventListener('click', (e) => {
    const a = e.target.closest('[data-pick]');
    if (a) { e.preventDefault(); st.sel5 = +a.dataset.pick; const s = $('#sel5'); if (s) s.value = st.sel5; q('#sel-escuadron').value = st.sel5; draw(); updateRead(); }
  });

  function setStage(id) {
    if (!VIEWS[id]) id = 'desvios';
    stopWalk(); st.walk = null; st.hover = -1; st.pin = -1; st.stage = id;
    document.querySelectorAll('#cf-steps button').forEach((b) => b.setAttribute('aria-selected', b.dataset.id === id));
    mountPanel(); recompute(); draw(); updateRead(); dibujarPeligro();
  }

  $('#steps').innerHTML = STAGES.map((s) => `<button role="tab" data-id="${s.id}" aria-selected="false"><small>${s.f}</small>${s.name}</button>`).join('');
  $('#steps').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setStage(b.dataset.id); });

  const svgEl = $('#svg');
  svgEl.addEventListener('pointerover', (e) => { const n = e.target.closest('[data-i]'); if (n && ['conectar', 'centralidad', 'agrupar'].includes(st.stage)) { const i = +n.dataset.i; if (i !== st.hover) { st.hover = i; draw(); updateRead(); } } });
  svgEl.addEventListener('pointerleave', () => { if (st.hover !== -1) { st.hover = -1; draw(); updateRead(); } });
  svgEl.addEventListener('click', (e) => {
    const n = e.target.closest('[data-i]'); if (n) { const i = +n.dataset.i; st.pin = st.pin === i ? -1 : i; st.hover = -1; draw(); updateRead(); return; }
    const r = e.target.closest('[data-j]'); if (r) { st.sel5 = +r.dataset.j; const s = $('#sel5'); if (s) s.value = st.sel5; q('#sel-escuadron').value = st.sel5; draw(); updateRead(); }
  });

  /* ===== 7. Botones de retos cómicos y despacho del helicóptero ===== */
  const selEsc = q('#sel-escuadron');
  selEsc.innerHTML = stationOptions(DECOY);

  q('#btn-sabotaje').addEventListener('click', () => {
    Object.assign(st, { kc: 4, k: 1, alpha: 0.98, gamma: 4.5, pct: 10, run: 2, rain: false, sel5: IDX('Miami') });
    setStage(st.stage);
    sacudirConsola();
    const ver = q('#veredicto');
    ver.className = 'veredicto fail';
    ver.innerHTML = '💥 <b>¡SABOTAJE TOTAL!</b> Pusimos 4 canales ruidosos, <code>k = 1</code>, <code>γ = 4.5</code> y umbral laxo sin filtrar lluvia. ¡Recorran F1 → F5 con el grupo para bajar el peligro antes de que vuele el búnker!';
  });

  q('#btn-trampa').addEventListener('click', () => {
    Object.assign(st, { kc: 1, k: 5, alpha: 0.85, gamma: 1, pct: 3, run: 5, rain: false, sel5: DECOY });
    selEsc.value = DECOY;
    setStage('desvios');
    const ver = q('#veredicto');
    ver.className = 'veredicto';
    ver.innerHTML = '🌧 <b>Estado base cargado:</b> miren cómo <b>Tucson</b> y <b>Chicago</b> aparecen en alerta naranja abajo. ¿Cuál es tormenta y cuál es anomalía real?';
  });

  q('#btn-pista').addEventListener('click', () => {
    const ver = q('#veredicto');
    ver.className = 'veredicto rain';
    ver.innerHTML = '🧭 <b>Susurro del becario senior:</b> Dejen <code>c1</code> sola en F1, <code>k = 5</code> en F2, <code>γ = 1.0</code> en F4 y en <b>F5</b> marquen la casilla <b>🌧 Excluir días de lluvia</b>. ¡Vean quién desaparece y quién sobrevive!';
  });

  q('#btn-despachar').addEventListener('click', () => {
    const elegido = +selEsc.value;
    const ver = q('#veredicto');
    if (elegido === ANOM && st.rain && peligroActual <= 30) {
      ver.className = 'veredicto ok';
      ver.innerHTML = '🎉 <b>¡MISIÓN CUMPLIDA, DIEZ EN DATOS MASIVOS II!</b> Filtraron el aguacero de Tucson, estabilizaron la red y atraparon el sensor desacoplado en <b>Chicago, IL</b>. ¡El director regresa con tamales para todos!';
    } else if (elegido === ANOM && !st.rain) {
      ver.className = 'veredicto rain';
      ver.innerHTML = '⚠️ <b>¡ATINARON DE CHIRIPA!</b> Encontraron la anomalía en <b>Chicago</b>, pero olvidaron activar <b>🌧 Excluir días de lluvia</b> y dejaron a Tucson en pánico innecesario.';
    } else if (elegido === ANOM && peligroActual > 30) {
      ver.className = 'veredicto rain';
      ver.innerHTML = `⚠️ <b>¡CASI!</b> Eligieron <b>Chicago</b>, pero su consola sigue con <b>${peligroActual} % de peligro</b> por malos hiperparámetros en el grafo o comunidades. ¡Estabilícenla primero!`;
    } else if (elegido === DECOY) {
      sacudirConsola();
      ver.className = 'veredicto rain';
      ver.innerHTML = '🌧️☂️ <b>¡OSO BUROCRÁTICO EN TUCSON!</b> Mandaron 40 especialistas en traje de plomo al desierto de Arizona… ¡y solo era radón lavado por lluvia! Activen <em>Excluir días de lluvia</em> en F5 y vuelvan a intentarlo.';
    } else {
      sacudirConsola();
      ver.className = 'veredicto fail';
      ver.innerHTML = `💥☢️ <b>¡BOOM PRESUPUESTAL!</b> Enviaron el único helicóptero a <b>${ST[elegido].nombre}</b> (que estaba tranquilísima tomando café) mientras el sensor de Chicago seguía desacoplado.`;
    }
  });

  setStage('desvios');
})();
