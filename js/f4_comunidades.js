/* F4 · Comunidades (Louvain): mapa con 7 comunidades filtrables (figura 10), matriz 127×127 ordenada (figura 20a),
   perfil (tabla 7), sensibilidad a γ (tabla 11, figura 20b) y series de las comunidades 3 y 6 (figura 11). */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D, C = RN.C, F4 = D.f4, F2 = D.f2;
  const COMS = d3.range(1, 8);
  const activas = new Set(COMS);
  const tam = COMS.map((c) => Object.values(F4.etiquetas).filter((v) => v === c).length);
  const region = (c) => F4.perfil.find((p) => p.comunidad === c).region;
  let mapaG = null;

  function mapa() {
    const cont = RN.q('#f4-mapa');
    if (!cont) return;
    const { w, h } = RN.medir(cont, 320);
    const svg = RN.svg(cont, w, h, 'Mapa de las 7 comunidades; cada una con color y forma propios');
    const g = svg.append('g');
    const m = RN.mapa(g, w, h, 4);
    const nodos = F2.nodos.map((id) => RN.est.get(id));
    const ar = g.append('g').selectAll('line').data(F2.aristas).join('line').attr('class', 'arista')
      .attr('x1', (a) => m.px(nodos[a[0]].x)).attr('y1', (a) => m.py(nodos[a[0]].y)).attr('x2', (a) => m.px(nodos[a[1]].x)).attr('y2', (a) => m.py(nodos[a[1]].y))
      .attr('stroke-width', 0.8);
    const nd = g.append('g').selectAll('g').data(nodos).join('g').attr('class', 'nodo').attr('transform', (e) => `translate(${m.px(e.x)},${m.py(e.y)})`);
    nd.append('path').attr('d', (e) => RN.simbolo(e.comunidad, 150)).attr('transform', (e) => `rotate(${RN.rotCom(e.comunidad)})`)
      .attr('fill', (e) => RN.colorCom(e.comunidad)).attr('stroke', C.fondo).attr('stroke-width', 1.2);
    nd.append('circle').attr('class', 'golpe').attr('r', 11);
    nd.on('pointermove', (ev, e) => RN.tip.show(`<b>${e.nombre}</b>` + RN.fila('Comunidad', `${e.comunidad} · ${region(e.comunidad)}`) + RN.fila('PageRank', `#${e.ranking}`), ev))
      .on('pointerleave', RN.tip.hide).on('click', (ev, e) => RN.emit('explorador:abrir', e.id));
    mapaG = { ar, nd, nodos };
    filtrar();
  }
  function filtrar() {
    RN.qa('#f4-leyenda button').forEach((b) => b.setAttribute('aria-pressed', activas.has(+b.dataset.c)));
    if (RN.mapaRecorrido) RN.mapaRecorrido.actualizar({ comsF4: new Set(activas) }, false);
    if (!mapaG) return;
    const { ar, nd, nodos } = mapaG;
    nd.transition().duration(RN.dur(300)).attr('opacity', (e) => (activas.has(e.comunidad) ? 1 : 0.08));
    ar.transition().duration(RN.dur(300)).attr('opacity', (a) => {
      const c0 = nodos[a[0]].comunidad, c1 = nodos[a[1]].comunidad;
      return activas.has(c0) && activas.has(c1) ? (activas.size === 7 ? 0.2 : 0.45) : 0.02;
    });
  }
  function panel() {
    RN.q('#f4-cifras').innerHTML = [['a', RN.num(COMS.length), 'comunidades'], ['', RN.num(F4.modularidad, 3), 'modularidad Q'],
      ['', RN.num(F4.ari_medio, 3), `estabilidad ARI (media de ${F4.n_corridas} semillas)`], ['', RN.num(F4.coherencia, 2), 'coherencia geográfica (dist. intra / dist. global)']]
      .map(([c, b, s]) => `<div class="${c}"><b class="num">${b}</b><span>${s}</span></div>`).join('');
    RN.q('#f4-leyenda').innerHTML = COMS.map((c) => `<button type="button" data-c="${c}" aria-pressed="true">${RN.chipCom(c, 18)}<b>${c}</b><span>${region(c)}</span><span class="n">${tam[c - 1]} est.</span></button>`).join('') +
      '<div class="controles" style="margin-top:.4rem"><button class="btn" type="button" id="f4-todas">Mostrar todas</button></div>';
    RN.q('#f4-leyenda').addEventListener('click', (ev) => {
      if (ev.target.closest('#f4-todas')) { COMS.forEach((c) => activas.add(c)); filtrar(); return; }
      const b = ev.target.closest('button[data-c]'); if (!b) return;
      const c = +b.dataset.c;
      if (activas.size === 7) { activas.clear(); activas.add(c); } else if (activas.has(c)) { activas.delete(c); if (!activas.size) COMS.forEach((k) => activas.add(k)); } else activas.add(c);
      filtrar();
    });
  }

  /* ------------------------------------------------ matriz */
  const divergente = d3.scaleLinear().domain([-0.3, 0.2, 0.7]).range([C.naranja, '#262c38', '#8fa6f0']).clamp(true);
  function matriz() {
    const cont = RN.q('#f4-matriz');
    const { w, h } = RN.medir(cont, 320);
    const M = RN.memo('f4-matriz', () => RN.decI16(F4.matriz.valores)), orden = F4.matriz.orden, n = orden.length;
    const mg = { t: 10, l: 46, b: 64 }, lado = Math.floor(Math.min(w - mg.l - 20, h - mg.t - mg.b)), cel = lado / n;
    d3.select(cont).selectAll('*').remove();
    const dpr = window.devicePixelRatio || 1;
    const cv = d3.select(cont).append('canvas').attr('width', lado * dpr).attr('height', lado * dpr)
      .style('position', 'absolute').style('left', mg.l + 'px').style('top', mg.t + 'px').style('width', lado + 'px').style('height', lado + 'px')
      .attr('aria-label', 'Matriz de correlación 127 × 127 ordenada por comunidad').attr('role', 'img');
    const ctx = cv.node().getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.fillStyle = C.fondo; ctx.fillRect(0, 0, lado, lado);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = M[i * n + j];
      if (!isFinite(v)) continue;
      ctx.fillStyle = divergente(v);
      ctx.fillRect(j * cel, i * cel, Math.ceil(cel), Math.ceil(cel));
    }
    const coms = orden.map((id) => RN.est.get(id).comunidad);
    const lim = COMS.map((c) => coms.lastIndexOf(c) + 1);
    ctx.strokeStyle = C.fondo; ctx.lineWidth = 2;
    lim.slice(0, -1).forEach((b) => { ctx.beginPath(); ctx.moveTo(0, b * cel); ctx.lineTo(lado, b * cel); ctx.moveTo(b * cel, 0); ctx.lineTo(b * cel, lado); ctx.stroke(); });
    const svg = d3.select(cont).append('svg').attr('width', w).attr('height', h).style('position', 'absolute').style('left', 0).style('top', 0).style('pointer-events', 'none');
    const ini = [0, ...lim.slice(0, -1)];
    COMS.forEach((c, k) => {
      const yc = mg.t + ((ini[k] + lim[k]) / 2) * cel;
      svg.append('path').attr('d', RN.simbolo(c, 90)).attr('transform', `translate(${mg.l - 30},${yc}) rotate(${RN.rotCom(c)})`).attr('fill', RN.colorCom(c));
      svg.append('text').attr('class', 'mono').attr('x', mg.l - 8).attr('y', yc + 4).attr('text-anchor', 'end').style('font-size', '13px').attr('fill', C.tinta).text(c);
    });
    // barra de color
    const lw = Math.min(lado, 320), lg = svg.append('g').attr('transform', `translate(${mg.l},${mg.t + lado + 18})`);
    const gr = svg.append('defs').append('linearGradient').attr('id', 'f4-grad');
    d3.range(0, 1.001, 0.1).forEach((t) => gr.append('stop').attr('offset', t).attr('stop-color', divergente(-0.3 + t)));
    lg.append('rect').attr('width', lw).attr('height', 9).attr('rx', 2).attr('fill', 'url(#f4-grad)');
    [-0.3, -0.1, 0.1, 0.3, 0.5, 0.7].forEach((v) => lg.append('text').attr('class', 'mono').attr('x', ((v + 0.3) / 1) * lw).attr('y', 24).attr('text-anchor', 'middle').style('font-size', '11px').text(RN.num(v, 1)));
    lg.append('text').attr('x', lw + 10).attr('y', 9).text('Correlación entre estaciones');
    const hl = svg.append('rect').attr('fill', 'none').attr('stroke', C.fosforo).attr('stroke-width', 1.5).attr('opacity', 0);
    cv.on('pointermove', (ev) => {
      const [mx, my] = d3.pointer(ev), j = Math.floor(mx / cel), i = Math.floor(my / cel);
      if (i < 0 || j < 0 || i >= n || j >= n) return;
      hl.attr('x', mg.l + j * cel - 1).attr('y', mg.t + i * cel - 1).attr('width', cel + 2).attr('height', cel + 2).attr('opacity', 1);
      const a = RN.est.get(orden[i]), b = RN.est.get(orden[j]), v = M[i * n + j];
      RN.tip.show(`<b>${a.nombre}</b> × <b>${b.nombre}</b>` + RN.fila('Correlación', i === j ? '— (diagonal)' : RN.num(v, 3)) + RN.fila('Comunidades', `${a.comunidad} y ${b.comunidad}`), ev);
      if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarPar(orden[i], orden[j]);
    }).on('pointerleave', () => { hl.attr('opacity', 0); RN.tip.hide(); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); });
  }
  function perfil() {
    RN.q('#f4-perfil').innerHTML = `<table class="tabla"><thead><tr><th>Com.</th><th class="n">Est.</th><th>Región geográfica / climática</th><th>Estados principales</th><th class="n">PR medio</th></tr></thead><tbody>` +
      F4.perfil.map((p) => `<tr><td><span class="chip">${RN.chipCom(p.comunidad, 15)} ${p.comunidad}</span></td><td class="n">${p.estaciones}</td><td>${p.region}</td><td>${p.estados_principales}</td><td class="n">${RN.num(p.pagerank_medio, 3)}</td></tr>`).join('') +
      `</tbody><tfoot><tr><td>Total</td><td class="n">${d3.sum(F4.perfil, (p) => p.estaciones)}</td><td colspan="3"></td></tr></tfoot></table>
      <p class="nota" style="margin-top:.6rem">Alaska (3) y Hawái no tienen vecinas cercanas: quedan en la comunidad 1 por vínculos débiles. Las comunidades cruzan fronteras estatales (por ejemplo, Texas aparece en las comunidades 2 y 5).</p>`;
  }

  /* ------------------------------------------------ resolución γ */
  function gamma() {
    const cont = RN.q('#f4-gamma');
    const { w, h } = RN.medir(cont, 300);
    const mg = { t: 40, r: 20, b: 50, l: 56 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const svg = RN.svg(cont, w, h, 'Número de comunidades y estabilidad según la resolución de Louvain');
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const S = F4.sensibilidad_resolucion, G0 = RN.meta.resolucion;
    const x = d3.scaleBand().domain(S.map((s) => s.resolucion)).range([0, iw]).padding(0.3);
    const y = d3.scaleLinear().domain([0, 12]).range([ih, 0]);
    RN.ejes(g, x, y, { w: iw, h: ih, axX: d3.axisBottom(x).tickFormat((v) => RN.num(v, 2)).tickSizeOuter(0), yFmt: RN.fx(0), yTicks: 6, xLabel: 'Resolución de Louvain (γ)', yLabel: 'Número de comunidades' });
    g.append('g').selectAll('rect').data(S).join('rect').attr('x', (s) => x(s.resolucion)).attr('width', x.bandwidth()).attr('y', (s) => y(s.comunidades)).attr('height', (s) => ih - y(s.comunidades))
      .attr('rx', 2).attr('fill', (s) => (s.resolucion === G0 ? C.fosforo : C.azulFuerte)).attr('stroke', (s) => (s.resolucion === G0 ? 'none' : C.azul))
      .on('pointermove', (ev, s) => RN.tip.show(`<b>γ = ${RN.num(s.resolucion, 2)}</b>` + RN.fila('Comunidades', s.comunidades) + RN.fila('Modularidad Q', RN.num(s.modularidad, 3)) + RN.fila('ARI', RN.num(s.ARI, 3)), ev))
      .on('pointerleave', RN.tip.hide);
    g.append('g').selectAll('text').data(S).join('text').attr('class', 'mono').attr('x', (s) => x(s.resolucion) + x.bandwidth() / 2).attr('y', (s) => y(s.comunidades) - 22).attr('text-anchor', 'middle')
      .style('font-size', '13px').attr('fill', C.tinta).text((s) => s.comunidades);
    g.append('g').selectAll('text').data(S).join('text').attr('class', 'mono').attr('x', (s) => x(s.resolucion) + x.bandwidth() / 2).attr('y', (s) => y(s.comunidades) - 6).attr('text-anchor', 'middle')
      .style('font-size', '11.5px').attr('fill', C.tinta3).text((s) => `ARI ${RN.num(s.ARI, 3)}`);
    const a = S.filter((s) => s.comunidades === 7);
    const x0 = x(a[0].resolucion), x1 = x(a[a.length - 1].resolucion) + x.bandwidth();
    g.append('path').attr('d', `M${x0},${y(7) - 44} V${y(7) - 50} H${x1} V${y(7) - 44}`).attr('fill', 'none').attr('stroke', C.fosforo);
    g.append('text').attr('class', 'anot halo').attr('x', (x0 + x1) / 2).attr('y', y(7) - 58).attr('text-anchor', 'middle').style('fill', C.fosforo)
      .text(`meseta: 7 comunidades para γ ∈ [${RN.num(a[0].resolucion, 2)}, ${RN.num(a[a.length - 1].resolucion, 2)}] · Q ${RN.num(d3.min(a, (s) => s.modularidad), 3)}–${RN.num(d3.max(a, (s) => s.modularidad), 3)}`);
  }

  /* ------------------------------------------------ series de las comunidades 3 y 6 */
  function series() {
    const cont = RN.q('#f4-series');
    const { w, h } = RN.medir(cont, 300);
    const svg = RN.svg(cont, w, h, 'Anomalías diarias de las estaciones de las comunidades 3 y 6 y su mediana');
    const E = F4.ejemplo, gap = w < 760 ? 28 : 44, mg = { t: 64, r: 14, b: 40, l: 50 }, pw = (w - gap - mg.l * 2 - mg.r) / 2, ih = h - mg.t - mg.b;
    E.forEach((ej, k) => {
      const g = svg.append('g').attr('transform', `translate(${mg.l + k * (pw + gap + mg.l / 2)},${mg.t})`);
      const fechas = ej.fechas.map((f) => new Date(f + 'T00:00:00Z'));
      const x = d3.scaleUtc().domain(d3.extent(fechas)).range([0, pw]);
      const y = d3.scaleLinear().domain([-4, 5]).range([ih, 0]);
      RN.ejes(g, x, y, { w: pw, h: ih, axX: d3.axisBottom(x).ticks(d3.utcWeek.every(2)).tickFormat((d) => `${d.getUTCDate()} ${RN.mes(d).split(' ')[0]}`).tickSizeOuter(0), yFmt: RN.fx(0), yLabel: k === 0 ? 'Anomalía diaria (componente 1)' : '' });
      g.append('line').attr('x1', 0).attr('x2', pw).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', C.linea);
      const ln = d3.line().defined((v) => v !== null).x((v, i) => x(fechas[i])).y((v) => y(Math.max(-4, Math.min(5, v))));
      const col = RN.colorCom(ej.comunidad);
      g.append('g').selectAll('path').data(ej.series).join('path').attr('d', ln).attr('fill', 'none').attr('stroke', col).attr('stroke-width', 1.1).attr('opacity', 0.35)
        .on('pointermove', function (ev, s) { const idM = ej.miembros[ej.series.indexOf(s)]; d3.select(this).attr('opacity', 1).attr('stroke-width', 2); RN.tip.show(`<b>${RN.nombre(idM)}</b>`, ev); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(idM); })
        .on('pointerleave', function () { d3.select(this).attr('opacity', 0.35).attr('stroke-width', 1.1); RN.tip.hide(); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); });
      g.append('path').attr('d', ln(ej.mediana)).attr('fill', 'none').attr('stroke', C.tinta).attr('stroke-width', 3).attr('pointer-events', 'none');
      g.append('path').attr('d', RN.simbolo(ej.comunidad, 110)).attr('transform', `translate(8,-44) rotate(${RN.rotCom(ej.comunidad)})`).attr('fill', col);
      g.append('text').attr('x', 22).attr('y', -39).style('font-size', '15px').attr('fill', C.tinta).text(`Comunidad ${ej.comunidad} · ${region(ej.comunidad)} (${ej.miembros.length} estaciones)`);
      g.append('text').attr('class', 'halo').attr('x', pw).attr('y', 14).attr('text-anchor', 'end').style('font-size', '12px').attr('fill', C.tinta2).text('línea gruesa: mediana de la comunidad');
    });
  }

  RN.registrar('comunidades', {
    init() { panel(); mapa(); matriz(); perfil(); gamma(); series(); },
    redibujar() { mapa(); matriz(); gamma(); series(); }
  });
})();
