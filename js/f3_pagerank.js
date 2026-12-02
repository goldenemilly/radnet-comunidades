/* F3 · Centralidad: mapa de PageRank (figura 9, tabla 6), ranking completo ordenable (figura 19),
   convergencia del método de potencias (figura 18a), |λ| de P con la brecha espectral y PageRank vs fuerza (figura 18b). */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D, C = RN.C, F3 = D.f3, F2 = D.f2;
  const T = F3.tabla.slice().sort((a, b) => a.ranking - b.ranking);
  const N = T.length, TOP = new Set(T.slice(0, 5).map((t) => t.id)), BOT = new Set(T.slice(-5).map((t) => t.id));
  const colRank = (id) => (TOP.has(id) ? C.azul : BOT.has(id) ? C.naranja : '#4a5670');
  const prMax = d3.max(T, (t) => t.pagerank);

  function tipPR(id) {
    const e = RN.est.get(id);
    return `<b>${e.nombre}</b>` + RN.fila('PageRank', RN.num(e.pagerank * 100, 2) + ' %') + RN.fila('Lugar', `#${e.ranking} de ${N}`) + RN.fila('Fuerza', RN.num(e.fuerza, 3)) + RN.fila('Comunidad', e.comunidad);
  }

  function mapa() {
    const cont = RN.q('#f3-mapa');
    if (!cont) return;
    const { w, h } = RN.medir(cont, 320);
    const svg = RN.svg(cont, w, h, 'Mapa con el tamaño de cada estación proporcional a su PageRank');
    const g = svg.append('g');
    const m = RN.mapa(g, w, h, 4);
    const nodos = F2.nodos.map((id) => RN.est.get(id));
    g.append('g').selectAll('line').data(F2.aristas).join('line').attr('class', 'arista')
      .attr('x1', (a) => m.px(nodos[a[0]].x)).attr('y1', (a) => m.py(nodos[a[0]].y)).attr('x2', (a) => m.px(nodos[a[1]].x)).attr('y2', (a) => m.py(nodos[a[1]].y))
      .attr('stroke-width', 0.8).attr('opacity', 0.3);
    const r = d3.scaleSqrt().domain([0, prMax]).range([0, Math.max(9, Math.min(w, h) * 0.022)]);
    const orden = T.slice().reverse().map((t) => RN.est.get(t.id));
    const nd = g.append('g').selectAll('g').data(orden).join('g').attr('class', 'nodo').attr('transform', (e) => `translate(${m.px(e.x)},${m.py(e.y)})`);
    nd.append('circle').attr('r', (e) => r(e.pagerank)).attr('fill', C.azul).attr('fill-opacity', 0.85)
      .attr('stroke', (e) => (BOT.has(e.id) ? C.naranja : C.fondo)).attr('stroke-width', (e) => (BOT.has(e.id) ? 2.6 : 1));
    nd.append('circle').attr('class', 'golpe').attr('r', 11);
    nd.on('pointermove', (ev, e) => RN.tip.show(tipPR(e.id), ev)).on('pointerleave', RN.tip.hide).on('click', (ev, e) => RN.emit('explorador:abrir', e.id));
    const desp = { NY_yaphank: [10, 16, 'start'], OH_toledo: [10, -10, 'start'], WI_madison: [-12, -10, 'end'], FL_miami: [-10, 4, 'end'], SC_columbia: [10, 6, 'start'] };
    [...TOP, ...BOT].forEach((id) => {
      const e = RN.est.get(id), [dx, dy, an] = desp[id] || [10, -8, 'start'];
      g.append('text').attr('class', BOT.has(id) ? 'anot-n halo' : 'anot-a halo').attr('x', m.px(e.x) + dx).attr('y', m.py(e.y) + dy).attr('text-anchor', an)
        .style('font-size', '12px').text(`#${e.ranking} ${e.nombre}`);
    });
    const lg = svg.append('g').attr('transform', `translate(14,${h - 46})`);
    [0.004, 0.008, 0.012].forEach((v, i) => {
      lg.append('circle').attr('cx', i * 70 + 12).attr('cy', 14).attr('r', r(v)).attr('fill', 'none').attr('stroke', C.tinta3);
      lg.append('text').attr('class', 'mono').attr('x', i * 70 + 12).attr('y', 44).attr('text-anchor', 'middle').style('font-size', '11px').text(RN.num(v * 100, 1) + ' %');
    });
    lg.append('text').attr('x', 220).attr('y', 18).text('PageRank (área)');
  }

  function listas() {
    const fila = (t) => `<tr data-id="${t.id}"><td class="n">${t.ranking}</td><td>${RN.nombre(t.id)}</td><td class="n">${RN.num(t.pagerank, 4)}</td><td class="n">${RN.num(t.fuerza, 3)}</td></tr>`;
    const cab = '<thead><tr><th class="n">#</th><th>Estación</th><th class="n">PageRank</th><th class="n">Fuerza s<sub>i</sub></th></tr></thead>';
    RN.q('#f3-listas').innerHTML = `<h3 style="color:var(--azul-brillo)">Más centrales</h3><table class="tabla">${cab}<tbody>${T.slice(0, 5).map(fila).join('')}</tbody></table>
      <h3 style="color:var(--naranja-claro);margin-top:.6rem">Más periféricas</h3><table class="tabla">${cab}<tbody>${T.slice(-5).map(fila).join('')}</tbody></table>
      <p class="nota" style="margin-top:.4rem">Un caminante aleatorio que sigue los vínculos (y con probabilidad 1 − α salta a cualquier estación) pasa más tiempo en las centrales. Las periféricas están en bordes costeros, islas o zonas aisladas.</p>`;
    RN.q('#f3-listas').addEventListener('click', (ev) => { const tr = ev.target.closest('tr[data-id]'); if (tr) RN.emit('explorador:abrir', tr.dataset.id); });
    RN.q('#f3-listas').addEventListener('pointerover', (ev) => { const tr = ev.target.closest('tr[data-id]'); if (tr && RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(tr.dataset.id); });
    RN.q('#f3-listas').addEventListener('pointerleave', () => { if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); });
  }

  /* ------------------------------------------------ ranking completo */
  let ordenRk = 'pr-desc', rk = null;
  const ORDEN = {
    'pr-desc': (a, b) => b.pagerank - a.pagerank, 'pr-asc': (a, b) => a.pagerank - b.pagerank, fuerza: (a, b) => b.fuerza - a.fuerza,
    nombre: (a, b) => RN.nombre(a.id).localeCompare(RN.nombre(b.id), 'es'), comunidad: (a, b) => RN.est.get(a.id).comunidad - RN.est.get(b.id).comunidad || b.pagerank - a.pagerank
  };
  function ranking() {
    const cont = RN.q('#f3-ranking');
    const w = Math.max(320, cont.getBoundingClientRect().width - 6), fh = 23, mg = { t: 30, r: w < 700 ? 56 : 90, b: 10, l: w < 700 ? 230 : 320 }, h = mg.t + N * fh + mg.b;
    const svg = RN.svg(cont, w, h, 'Ranking completo de PageRank de las 127 estaciones');
    const iw = w - mg.l - mg.r;
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const x = d3.scaleLinear().domain([0, prMax * 100]).nice().range([0, iw]);
    g.append('g').attr('class', 'rejilla').call(d3.axisTop(x).ticks(6).tickSize(-N * fh).tickFormat(''));
    g.append('g').attr('class', 'eje').call(d3.axisTop(x).ticks(6).tickFormat((v) => RN.num(v, 1) + ' %').tickSizeOuter(0));
    const prom = 100 / N;
    g.append('line').attr('x1', x(prom)).attr('x2', x(prom)).attr('y1', 0).attr('y2', N * fh).attr('stroke', C.tinta3).attr('stroke-dasharray', '4 4');
    g.append('text').attr('class', 'anot halo-p').attr('x', x(prom) + 6).attr('y', 14).text(`promedio 1/${N} = ${RN.num(prom, 3)} %`);
    const filas = g.append('g').selectAll('g').data(T, (t) => t.id).join('g').attr('class', 'nodo');
    filas.append('rect').attr('class', 'golpe').attr('x', -mg.l).attr('width', w).attr('height', fh);
    filas.append('rect').attr('y', 4).attr('height', fh - 8).attr('width', (t) => x(t.pagerank * 100)).attr('rx', 2).attr('fill', (t) => colRank(t.id));
    filas.append('text').attr('class', 'mono').attr('x', -mg.l + 8).attr('y', fh / 2 + 4).style('font-size', '12px').attr('fill', C.tinta3).text((t) => '#' + t.ranking);
    filas.append('path').attr('d', (t) => RN.simbolo(RN.est.get(t.id).comunidad, 70)).attr('fill', (t) => RN.colorCom(RN.est.get(t.id).comunidad))
      .attr('transform', (t) => `translate(${-mg.l + 66},${fh / 2}) rotate(${RN.rotCom(RN.est.get(t.id).comunidad)})`);
    filas.append('text').attr('x', -mg.l + 80).attr('y', fh / 2 + 4).style('font-size', '13px').attr('fill', (t) => (TOP.has(t.id) || BOT.has(t.id) ? C.tinta : C.tinta2)).text((t) => RN.nombre(t.id));
    filas.append('text').attr('class', 'mono').attr('x', (t) => x(t.pagerank * 100) + 6).attr('y', fh / 2 + 4).style('font-size', '12px').attr('fill', C.tinta2).text((t) => RN.num(t.pagerank * 100, 2) + ' %');
    filas.on('pointermove', (ev, t) => { RN.tip.show(tipPR(t.id), ev); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(t.id); })
      .on('pointerleave', () => { RN.tip.hide(); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); })
      .on('click', (ev, t) => RN.emit('explorador:abrir', t.id));
    rk = { filas, fh };
    reordenar(false);
  }
  function reordenar(animar = true) {
    if (!rk) return;
    const ord = T.slice().sort(ORDEN[ordenRk]), pos = new Map(ord.map((t, i) => [t.id, i]));
    rk.filas.transition().duration(animar ? RN.dur(700) : 0).attr('transform', (t) => `translate(0,${pos.get(t.id) * rk.fh})`);
    RN.qa('#f3-orden button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === ordenRk));
    if (animar && RN.mapaRecorrido) RN.mapaRecorrido.actualizar({ ordenF3: ordenRk }, false);
  }

  /* ------------------------------------------------ convergencia y espectro */
  function convergencia() {
    const cont = RN.q('#f3-conv');
    const { w, h } = RN.medir(cont, 300);
    const mg = { t: 34, r: 24, b: 48, l: 74 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const svg = RN.svg(cont, w, h, 'Cambio entre iteraciones del método de potencias en escala logarítmica');
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const H = F3.historial, tol = RN.meta.tol;
    const x = d3.scaleLinear().domain([1, H.length]).range([0, iw]);
    const y = d3.scaleLog().domain([Math.min(tol / 10, d3.min(H)), d3.max(H) * 2]).range([ih, 0]);
    const fmtE = (v) => { const e = Math.round(Math.log10(v)); return Math.abs(Math.log10(v) - e) < 1e-9 ? `10${String(e).replace('-', '⁻').replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c])}` : ''; };
    RN.ejes(g, x, y, { w: iw, h: ih, xFmt: RN.fx(0), axY: d3.axisLeft(y).ticks(8).tickFormat(fmtE).tickSizeOuter(0), xLabel: 'Iteración del método de potencias', yLabel: 'Cambio entre iteraciones (norma L1, escala log)' });
    g.append('line').attr('x1', 0).attr('x2', iw).attr('y1', y(tol)).attr('y2', y(tol)).attr('stroke', C.naranja).attr('stroke-dasharray', '6 4');
    g.append('text').attr('class', 'anot-n halo').attr('x', 6).attr('y', y(tol) + 18).text('tolerancia 10⁻¹⁰');
    const camino = g.append('path').attr('d', d3.line().x((d, i) => x(i + 1)).y((d) => y(d))(H)).attr('fill', 'none').attr('stroke', C.azul).attr('stroke-width', 2.6);
    if (!RN.reducido) { const L = camino.node().getTotalLength(); camino.attr('stroke-dasharray', `${L} ${L}`).attr('stroke-dashoffset', L).transition().duration(1400).attr('stroke-dashoffset', 0); }
    g.append('circle').attr('cx', x(H.length)).attr('cy', y(H[H.length - 1])).attr('r', 5).attr('fill', C.fosforo);
    g.append('text').attr('class', 'anot halo').attr('x', iw).attr('y', y(tol) + 20).attr('text-anchor', 'end')
      .text(`${H.length} iteraciones · α = ${RN.meta.alfa}`);
    g.append('text').attr('class', 'anot halo').attr('x', iw).attr('y', 4).attr('text-anchor', 'end').style('fill', C.tinta2)
      .text(`coincide con networkx hasta ${RN.num(F3.dif_networkx / 1e-12, 2)} × 10⁻¹²`);
    const foco = g.append('circle').attr('r', 5).attr('fill', C.fosforo).attr('opacity', 0);
    g.append('rect').attr('class', 'golpe').attr('width', iw).attr('height', ih)
      .on('pointermove', (ev) => { const [mx] = d3.pointer(ev); const i = Math.max(1, Math.min(H.length, Math.round(x.invert(mx)))); foco.attr('cx', x(i)).attr('cy', y(H[i - 1])).attr('opacity', 1); RN.tip.show(`<b>Iteración ${i}</b>` + RN.fila('Cambio L1', H[i - 1].toExponential(2).replace('e', ' × 10^')), ev); })
      .on('pointerleave', () => { foco.attr('opacity', 0); RN.tip.hide(); });
  }
  function espectro() {
    const cont = RN.q('#f3-eig');
    const { w, h } = RN.medir(cont, 300);
    const svg = RN.svg(cont, w, h, 'Los cinco mayores valores propios en módulo de la matriz de transición');
    const V = F3.valores_propios, lab = V.map((v, i) => `|λ${i + 1}|`);
    const mg = { t: 34, r: 16, b: 48, l: 56 }, ih = h - mg.t - mg.b, wa = w * 0.42, iwa = wa - mg.l - 10;
    // izquierda: barras desde cero (escala honesta)
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const x = d3.scaleBand().domain(lab).range([0, iwa]).padding(0.28);
    const y = d3.scaleLinear().domain([0, 1]).range([ih, 0]);
    RN.ejes(g, x, y, { w: iwa, h: ih, axX: d3.axisBottom(x).tickSizeOuter(0), yFmt: RN.fx(1), yLabel: 'Módulo del valor propio de P' });
    g.append('g').selectAll('rect').data(V).join('rect').attr('x', (v, i) => x(lab[i])).attr('width', x.bandwidth()).attr('y', (v) => y(v)).attr('height', (v) => ih - y(v))
      .attr('rx', 2).attr('fill', (v, i) => (i < 2 ? C.azul : C.azulFuerte)).attr('stroke', C.azul);
    const z0 = 0.92;
    g.append('rect').attr('x', -4).attr('width', iwa + 8).attr('y', y(1) - 3).attr('height', y(z0) - y(1) + 6).attr('fill', 'none').attr('stroke', C.fosforo).attr('stroke-dasharray', '3 3');
    // derecha: ampliación del tramo 0.92–1.00
    const gx = wa + 50, iwb = w - gx - mg.r - 30;
    const g2 = svg.append('g').attr('transform', `translate(${gx},${mg.t})`);
    const x2 = d3.scaleBand().domain(lab).range([0, iwb]).padding(0.4);
    const y2 = d3.scaleLinear().domain([z0, 1.0]).range([ih, 0]);
    RN.ejes(g2, x2, y2, { w: iwb, h: ih, axX: d3.axisBottom(x2).tickSizeOuter(0), yFmt: RN.fx(2), yTicks: 5, yLabel: 'Ampliación del eje: 0.92–1.00 (no parte de cero)' });
    svg.append('path').attr('d', `M${mg.l + iwa + 4},${mg.t + y(1)} C ${gx - 30},${mg.t + y(1)} ${gx - 30},${mg.t} ${gx - 6},${mg.t}`).attr('fill', 'none').attr('stroke', C.fosforo).attr('stroke-dasharray', '3 3').attr('opacity', 0.7);
    g2.append('g').selectAll('line').data(V).join('line').attr('x1', (v, i) => x2(lab[i]) + x2.bandwidth() / 2).attr('x2', (v, i) => x2(lab[i]) + x2.bandwidth() / 2)
      .attr('y1', ih).attr('y2', (v) => y2(v)).attr('stroke', C.azul).attr('stroke-width', 2);
    g2.append('g').selectAll('circle').data(V).join('circle').attr('cx', (v, i) => x2(lab[i]) + x2.bandwidth() / 2).attr('cy', (v) => y2(v)).attr('r', 6).attr('fill', C.azul).attr('stroke', C.fondo)
      .on('pointermove', (ev, v) => RN.tip.show(`<b>${lab[V.indexOf(v)]}</b>` + RN.fila('Módulo', RN.num(v, 4)), ev)).on('pointerleave', RN.tip.hide);
    g2.append('g').selectAll('text').data(V).join('text').attr('class', 'mono').attr('x', (v, i) => x2(lab[i]) + x2.bandwidth() / 2 + 10).attr('y', (v) => y2(v) + 4).style('font-size', '12px').text((v) => RN.num(v, 4));
    // brecha espectral
    const cx = x2(lab[0]) + x2.bandwidth() / 2 - 16;
    g2.append('path').attr('d', `M${cx + 6},${y2(V[0])} H${cx} V${y2(V[1])} H${cx + 6}`).attr('fill', 'none').attr('stroke', C.fosforo).attr('stroke-width', 1.6);
    const xt = x2(lab[1]) + x2.bandwidth() / 2 + 16;
    g2.append('text').attr('class', 'anot halo').attr('x', xt).attr('y', y2(V[1]) + 52).style('fill', C.fosforo)
      .text(`brecha 1 − |λ2| = ${RN.num(F3.brecha, 4)}`);
    g2.append('text').attr('class', 'halo').attr('x', xt).attr('y', y2(V[1]) + 72).style('font-size', '12px').style('fill', C.tinta2)
      .text('pequeña → el caminante queda atrapado en regiones');
  }

  /* ------------------------------------------------ PageRank vs fuerza */
  function rangos(a) { // como pandas .rank() (promedio en empates)
    const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = new Array(a.length);
    for (let i = 0; i < o.length;) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; const m = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[o[k][1]] = m; i = j + 1; }
    return r;
  }
  function pearson(a, b) { const ma = RN.media(a), mb = RN.media(b); let c = 0, va = 0, vb = 0; a.forEach((x, i) => { c += (x - ma) * (b[i] - mb); va += (x - ma) ** 2; vb += (b[i] - mb) ** 2; }); return c / Math.sqrt(va * vb); }
  RN.spearman = (a, b) => pearson(rangos(a), rangos(b));
  function dispersion() {
    const cont = RN.q('#f3-disp');
    const { w, h } = RN.medir(cont, 300);
    const mg = { t: 30, r: 30, b: 50, l: 64 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const svg = RN.svg(cont, w, h, 'PageRank contra fuerza del nodo');
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const x = d3.scaleLinear().domain([0, d3.max(T, (t) => t.fuerza) * 1.05]).nice().range([0, iw]);
    const y = d3.scaleLinear().domain([0, prMax * 100 * 1.08]).nice().range([ih, 0]);
    RN.ejes(g, x, y, { w: iw, h: ih, rejillaX: true, xFmt: RN.fx(0), yFmt: RN.fx(1), xLabel: 'Fuerza del nodo (suma de pesos de sus aristas)', yLabel: 'PageRank (%)' });
    const rf = rangos(T.map((t) => t.fuerza)), rp = rangos(T.map((t) => t.pagerank));
    const dif = T.map((t, i) => [Math.abs(rf[i] - rp[i]), i]).sort((a, b) => b[0] - a[0]).slice(0, 4).map((d) => d[1]);
    const rho = RN.spearman(T.map((t) => t.pagerank), T.map((t) => t.fuerza));
    g.append('g').selectAll('circle').data(T).join('circle').attr('class', 'nodo').attr('cx', (t) => x(t.fuerza)).attr('cy', (t) => y(t.pagerank * 100))
      .attr('r', (t, i) => (dif.includes(i) ? 7 : 5)).attr('fill', (t, i) => (dif.includes(i) ? C.naranja : C.azul)).attr('stroke', C.fondo).attr('opacity', 0.9)
      .on('pointermove', (ev, t) => { RN.tip.show(tipPR(t.id) + RN.fila('Lugar por fuerza', '#' + (N + 1 - rf[T.indexOf(t)])), ev); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(t.id); })
      .on('pointerleave', () => { RN.tip.hide(); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); })
      .on('click', (ev, t) => RN.emit('explorador:abrir', t.id));
    dif.forEach((i) => g.append('text').attr('class', 'anot-n halo').attr('x', x(T[i].fuerza) + 10).attr('y', y(T[i].pagerank * 100) + 4).style('font-size', '12px').text(RN.nombre(T[i].id)));
    g.append('text').attr('class', 'anot halo').attr('x', 8).attr('y', 10).style('font-size', '15px').style('fill', C.fosforo).text(`Spearman ρ = ${RN.num(rho, 3)}`);
    return rho;
  }
  function alfa() {
    const S = F3.sensibilidad_alfa;
    RN.q('#f3-alfa').innerHTML = `<div class="mini-cifras"><div class="a"><b class="num">${RN.num(F3.spearman_fuerza, 3)}</b><span>Spearman PageRank–fuerza</span></div><div><b class="num">0.95</b><span>umbral para probar la red dirigida</span></div></div>
      <p class="lede" style="font-size:.9rem">La regla, fijada antes de ver los datos (<code>metodologia.md</code>): si ρ &gt; 0.95, PageRank no aportaría nada sobre contar aristas ponderadas y se probaría la red dirigida. Con ρ = ${RN.num(F3.spearman_fuerza, 3)}, PageRank sí capta estructura de segundo orden y <b>se queda la red no dirigida</b>.</p>
      <h3>Sensibilidad del ranking a α</h3>
      <table class="tabla"><thead><tr><th>α</th>${S.map((s) => `<th class="n">${RN.num(s.alfa, 2)}${s.alfa === RN.meta.alfa ? ' (base)' : ''}</th>`).join('')}</tr></thead>
      <tbody><tr><td>ρ vs α = 0.85</td>${S.map((s) => `<td class="n">${RN.num(s.spearman, 3)}</td>`).join('')}</tr></tbody></table>
      <p class="nota">El ranking es muy robusto al factor de amortiguamiento (tabla 10).</p>`;
  }

  RN.registrar('pagerank', {
    init() {
      mapa(); listas(); ranking(); convergencia(); espectro(); dispersion(); alfa();
      RN.q('#f3-orden').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { ordenRk = b.dataset.k; reordenar(); } });
    },
    redibujar() { mapa(); ranking(); convergencia(); espectro(); dispersion(); }
  });
})();
