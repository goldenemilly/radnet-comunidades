/* Utilidades comunes: decodificación de datos, formato es-MX, colores, símbolos, mapa, ejes y tooltip.
   Todo cuelga de window.RN. Scripts clásicos (sin módulos) para que funcione con file://. */
(function () {
  'use strict';
  const D = window.RADNET;
  const RN = (window.RN = {});
  RN.D = D;
  RN.reducido = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  RN.dur = (ms) => (RN.reducido ? 0 : ms);

  /* ---------------------------------------------------------------- decodificación */
  function bytes(s) {
    const bin = atob(s), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  RN.decI16 = function (o) {
    const u = bytes(o.b64), dv = new DataView(u.buffer), n = u.length / 2, out = new Float64Array(n);
    for (let i = 0; i < n; i++) { const v = dv.getInt16(2 * i, true); out[i] = v === -32768 ? NaN : v / o.escala; }
    out.forma = o.forma; return out;
  };
  RN.decU16 = function (o) {
    const u = bytes(o.b64), dv = new DataView(u.buffer), n = u.length / 2, out = new Float64Array(n);
    for (let i = 0; i < n; i++) { const v = dv.getUint16(2 * i, true); out[i] = v === 65535 ? NaN : v / o.escala; }
    out.forma = o.forma; return out;
  };
  RN.decBits = function (o) {
    const u = bytes(o.b64), bpf = o.bytes_por_fila;
    return (fila, col) => (u[fila * bpf + (col >> 3)] >> (7 - (col & 7))) & 1;
  };
  const memo = {};
  RN.memo = (k, fn) => (k in memo ? memo[k] : (memo[k] = fn()));

  /* ---------------------------------------------------------------- formato es-MX */
  const nfs = {};
  RN.num = function (x, d = 0) {
    if (x === null || x === undefined || !isFinite(x)) return '—';
    const f = nfs[d] || (nfs[d] = new Intl.NumberFormat('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d }));
    return f.format(x).replace('-', '−');
  };
  RN.pct = (x, d = 1) => RN.num(x * 100, d) + ' %';
  RN.ORIGEN = Date.UTC(2018, 9, 1);
  const fmtF = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const fmtM = new Intl.DateTimeFormat('es-MX', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  RN.fechaDia = (d) => new Date(RN.ORIGEN + d * 864e5);
  RN.fecha = (d) => fmtF.format(RN.fechaDia(d)).replace(/\./g, '');
  RN.mes = (dt) => fmtM.format(dt).replace(/\./g, '');
  RN.iso = (d) => RN.fechaDia(d).toISOString().slice(0, 10);

  /* ---------------------------------------------------------------- colores (estética espectrometría gamma / Cherenkov / lluvia) */
  RN.C = {
    azul: '#4cc9f0', azulFuerte: '#154c68', azulBrillo: '#90e0ef', naranja: '#ff6624', naranjaClaro: '#ffa463',
    gris: '#7c8a86', tinta: '#eaf4ee', tinta2: '#a8beb3', tinta3: '#748c81', linea: '#1d362c', rejilla: '#12241d',
    fondo: '#060c0a', panel: '#0b1612', fosforo: '#a8ff3e', rad: '#a8ff3e', lluvia: '#38bdf8',
    sinDato: '#1d2d27', neutro: '#1a2824'
  };
  // 7 comunidades: categórico validado para fondo oscuro (banda de luminosidad, croma, CVD en pares geográficamente vecinos)
  RN.COM = ['#d28e05', '#0aac23', '#00a888', '#9887ef', '#e24d8b', '#a89a2a', '#3a9fd8'];
  RN.colorCom = (c) => RN.COM[(c - 1) % 7];
  // Mismas formas que src/viz.py (o s ^ D v P X)
  const FORMAS = [
    { t: 'symbolCircle', r: 0 }, { t: 'symbolSquare', r: 0 }, { t: 'symbolTriangle', r: 0 }, { t: 'symbolSquare', r: 45, k: 0.85 },
    { t: 'symbolTriangle', r: 180 }, { t: 'symbolCross', r: 0 }, { t: 'symbolCross', r: 45 }
  ];
  RN.formaCom = (c) => FORMAS[(c - 1) % 7];
  RN.simbolo = function (c, area) {
    const f = RN.formaCom(c);
    return d3.symbol().type(d3[f.t]).size(area * (f.k || 1))();
  };
  RN.rotCom = (c) => RN.formaCom(c).r;
  RN.chipCom = function (c, tam = 16) {
    const f = RN.formaCom(c), d = RN.simbolo(c, tam * tam * 0.55);
    return `<svg width="${tam}" height="${tam}" viewBox="${-tam / 2} ${-tam / 2} ${tam} ${tam}" aria-hidden="true"><path d="${d}" transform="rotate(${f.r})" fill="${RN.colorCom(c)}" stroke="#070b12" stroke-width="1"/></svg>`;
  };

  /* ---------------------------------------------------------------- estaciones */
  const base = D.base;
  RN.meta = base.meta;
  RN.est = new Map();
  base.estaciones.forEach((e) => RN.est.set(e.id, Object.assign({ nombre: `${e.ciudad}, ${e.estado}` }, e)));
  RN.nombre = (id) => (RN.est.get(id) ? RN.est.get(id).nombre : id);
  // Enriquecer con los resultados de cada fase
  D.f1.estaciones.forEach((id, i) => { const e = RN.est.get(id); e.varianza = D.f1.varianza[i]; e.cargas = D.f1.cargas[i]; e.i1 = i; });
  D.f3.tabla.forEach((t) => Object.assign(RN.est.get(t.id), { pagerank: t.pagerank, fuerza: t.fuerza, ranking: t.ranking }));
  Object.entries(D.f4.etiquetas).forEach(([id, c]) => { RN.est.get(id).comunidad = c; });
  D.f5.catalogo.forEach((c) => { RN.est.get(c.id).desvio = c; });
  D.f5.estaciones.forEach((id, i) => { RN.est.get(id).i5 = i; });
  RN.analizadas = base.estaciones.filter((e) => !e.excluida).map((e) => e.id);

  /* ---------------------------------------------------------------- bus de eventos y registro de secciones */
  const oyentes = {};
  RN.on = (ev, fn) => (oyentes[ev] = oyentes[ev] || []).push(fn);
  RN.emit = (ev, ...a) => (oyentes[ev] || []).forEach((fn) => fn(...a));
  RN.secciones = {};
  RN.registrar = (id, mod) => { RN.secciones[id] = mod; };

  /* ---------------------------------------------------------------- tooltip */
  const tip = document.createElement('div');
  tip.className = 'tooltip'; tip.setAttribute('role', 'tooltip');
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(tip));
  RN.tip = {
    show(html, ev) {
      tip.innerHTML = html; tip.classList.add('on');
      const r = tip.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
      let x = ev.clientX + 16, y = ev.clientY + 16;
      if (x + r.width > vw - 8) x = ev.clientX - r.width - 16;
      if (y + r.height > vh - 8) y = ev.clientY - r.height - 16;
      tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
    },
    hide() { tip.classList.remove('on'); }
  };
  RN.fila = (k, v) => `<div class="t-fila"><span>${k}</span><span>${v}</span></div>`;

  /* ---------------------------------------------------------------- SVG y ejes */
  RN.medir = function (el, hMin = 200) {
    const r = el.getBoundingClientRect();
    return { w: Math.max(260, Math.floor(r.width)), h: Math.max(hMin, Math.floor(r.height)) };
  };
  RN.svg = function (cont, w, h, etiqueta) {
    const s = d3.select(cont).selectAll('svg.g-svg').data([0]).join('svg').attr('class', 'g-svg')
      .attr('width', w).attr('height', h).attr('viewBox', `0 0 ${w} ${h}`).attr('role', 'img');
    if (etiqueta) s.attr('aria-label', etiqueta);
    s.selectAll('*').remove();
    return s;
  };
  RN.ejes = function (g, x, y, o) {
    const w = o.w, h = o.h;
    if (o.rejillaY !== false) g.append('g').attr('class', 'rejilla').call(d3.axisLeft(y).ticks(o.yTicks || 5).tickSize(-w).tickFormat(''));
    if (o.rejillaX) g.append('g').attr('class', 'rejilla').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).ticks(o.xTicks || 6).tickSize(-h).tickFormat(''));
    const axX = o.axX || d3.axisBottom(x).ticks(o.xTicks || 6).tickFormat(o.xFmt || null).tickSizeOuter(0);
    const ax = g.append('g').attr('class', 'eje').attr('transform', `translate(0,${h})`).call(axX);
    const ay = g.append('g').attr('class', 'eje').call(o.axY || d3.axisLeft(y).ticks(o.yTicks || 5).tickFormat(o.yFmt || null).tickSizeOuter(0));
    ay.select('.domain').remove();
    if (o.xLabel) g.append('text').attr('class', 'etq-eje').attr('x', w).attr('y', h + (o.xLabelDy || 40)).attr('text-anchor', 'end').text(o.xLabel);
    if (o.yLabel) g.append('text').attr('class', 'etq-eje').attr('x', 0).attr('y', -14).attr('text-anchor', 'start').text(o.yLabel);
    return { ax, ay };
  };
  // Formateadores de ejes con es-MX
  RN.fx = (d) => (x) => RN.num(x, d);

  /* ---------------------------------------------------------------- mapa (proyección de src/viz.py MapaUSA, ya proyectada) */
  RN.mapa = function (g, w, h, pad = 6) {
    const M = base.mapa, [x0, x1] = M.xlim, [y0, y1] = M.ylim;
    const k = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0));
    const ox = pad + ((w - 2 * pad) - k * (x1 - x0)) / 2, oy = pad + ((h - 2 * pad) - k * (y1 - y0)) / 2;
    g.append('g').attr('class', 'estados').attr('transform', `translate(${ox - x0 * k},${oy + y1 * k}) scale(${k},${-k})`)
      .selectAll('path').data(M.estados).join('path').attr('class', 'estado').attr('d', (d) => d.d);
    const px = (x) => ox + (x - x0) * k, py = (y) => oy + (y1 - y) * k;
    return { px, py, k, xy: (e) => [px(e.x), py(e.y)] };
  };

  /* ---------------------------------------------------------------- utilidades varias */
  RN.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  RN.html = (el, s) => { el.innerHTML = s; return el; };
  RN.q = (s, r = document) => r.querySelector(s);
  RN.qa = (s, r = document) => Array.from(r.querySelectorAll(s));
  RN.cuantil = function (vals, p) { // como numpy.percentile (interpolación lineal)
    const v = vals.filter((x) => isFinite(x)).sort((a, b) => a - b);
    const i = (p / 100) * (v.length - 1), lo = Math.floor(i), hi = Math.ceil(i);
    return v[lo] + (v[hi] - v[lo]) * (i - lo);
  };
  RN.mediana = (a) => { const v = a.filter(isFinite).sort((x, y) => x - y), n = v.length; return n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2; };
  RN.media = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  RN.de = (a, ddof = 0) => { const m = RN.media(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - ddof)); };
  RN.contarUp = function (el, fin, dec = 0, ms = 1400) {
    if (RN.reducido) { el.textContent = RN.num(fin, dec); return; }
    const t0 = performance.now();
    const paso = (t) => { const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3); el.textContent = RN.num(fin * e, dec); if (p < 1) requestAnimationFrame(paso); else el.textContent = RN.num(fin, dec); };
    requestAnimationFrame(paso);
  };
})();
