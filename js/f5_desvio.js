/* F5 · Desvío persistente y lluvia.
   Paso 1: mapa de calor 127 estaciones × 192 ventanas agrupado por comunidad (figura 15) con conmutador
           con/sin lluvia y panel de detalle: serie vs mediana leave-one-out con la racha sombreada (figura 14).
   Paso 2: racha máxima con y sin lluvia (figura 13) y PageRank vs % de ventanas bajo P5 (figura 21).
   Paso 3: las 4 categorías y el catálogo filtrable (tablas 8 y 12). */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D, C = RN.C, F5 = D.f5;
  const EST = F5.estaciones, NE = EST.length, NW = F5.ventanas.length, ND = F5.dias.length;
  const idx = new Map(EST.map((id, i) => [id, i]));
  const CAT = F5.catalogo.reduce((m, c) => m.set(c.id, c), new Map());
  const CATS = [
    { k: 'Persiste sin lluvia', cls: 'persiste', d: 'Marcada con todos los días y también sin días lluviosos: la lluvia no lo explica.' },
    { k: 'Aparece al quitar lluvia', cls: 'aparece', d: 'Solo se marca sin días lluviosos: las tormentas compartidas ocultaban el desacople.' },
    { k: 'La lluvia lo explica', cls: 'explica', d: 'Marcada con todos los días, pero no al quitar los días lluviosos.' },
    { k: 'Sin desvío', cls: 'sin', d: 'Nunca alcanza 6 ventanas seguidas bajo el umbral en ninguna variante.' }
  ];
  let variante = 'con', sel = 'SD_rapid_city', filtroCat = null, vistaSerie = 'racha';
  const datos = () => RN.memo('f5', () => ({
    A: RN.decI16(F5.serie), M: RN.decI16(F5.mediana), lluvia: RN.decBits(F5.lluvia),
    cv: { sin: RN.decI16(F5.cv_sin), con: RN.decI16(F5.cv_con) }
  }));
  const umbral = () => (variante === 'con' ? F5.umbral_con : F5.umbral_sin);
  const marcas = () => (variante === 'con' ? F5.marcas_con : F5.marcas_sin);
  const fechaV = (w) => RN.fechaDia(F5.ventanas[w]);
  const fechaD = (k) => RN.fechaDia(F5.dias[k]);
  const textoVar = () => (variante === 'con' ? 'sin días de lluvia (≥ 1 mm)' : 'con todos los días');

  /* ------------------------------------------------ mapa de calor */
  let heat = null;
  function colorHeat(v, u) {
    if (!isFinite(v)) return C.sinDato;
    // TwoSlopeNorm(vmin = −0.4, vcenter = umbral, vmax = 0.9) con el mapa divergente naranja–neutro–azul de src/viz.py
    const t = v < u ? 0.5 * Math.max(0, (v + 0.4) / (u + 0.4)) : 0.5 + 0.5 * Math.min(1, (v - u) / (0.9 - u));
    return t < 0.5 ? d3.interpolateRgb(C.naranja, '#262c38')(t / 0.5) : d3.interpolateRgb('#262c38', '#8fa6f0')((t - 0.5) / 0.5);
  }
  function heatmap() {
    const cont = RN.q('#f5-heat');
    const { w, h } = RN.medir(cont, 310);
    const orden = F5.orden_heatmap, mg = { t: 8, l: w < 620 ? 142 : 172, r: 8, b: 56 };
    const iw = w - mg.l - mg.r, ih = h - mg.t - mg.b, fh = ih / NE, cw = iw / NW;
    d3.select(cont).selectAll('*').remove();
    const dpr = window.devicePixelRatio || 1;
    const cv = d3.select(cont).append('canvas').attr('width', Math.round(iw * dpr)).attr('height', Math.round(ih * dpr))
      .style('position', 'absolute').style('left', mg.l + 'px').style('top', mg.t + 'px').style('width', iw + 'px').style('height', ih + 'px')
      .attr('role', 'img').attr('aria-label', 'Mapa de calor de la correlación de cada estación con su comunidad en cada ventana');
    const svg = d3.select(cont).append('svg').attr('width', w).attr('height', h).style('position', 'absolute').style('left', 0).style('top', 0).style('pointer-events', 'none');
    heat = { cv, svg, mg, iw, ih, fh, cw, orden };
    pintarHeat();
  }
  function pintarHeat() {
    if (!heat) return;
    const { cv, svg, mg, iw, ih, fh, cw, orden } = heat, X = datos().cv[variante], u = umbral(), mk = marcas();
    const ctx = cv.node().getContext('2d'), dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, iw, ih);
    orden.forEach((id, r) => {
      const i = idx.get(id);
      for (let w = 0; w < NW; w++) { ctx.fillStyle = colorHeat(X[i * NW + w], u); ctx.fillRect(w * cw, r * fh, Math.ceil(cw) + 0.5, Math.ceil(fh) + 0.5); }
    });
    const coms = orden.map((id) => RN.est.get(id).comunidad), lim = d3.range(1, 8).map((c) => coms.lastIndexOf(c) + 1);
    ctx.fillStyle = C.fondo;
    lim.slice(0, -1).forEach((b) => ctx.fillRect(0, b * fh - 1, iw, 2));
    svg.selectAll('*').remove();
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    // franja de comunidad
    const ini = [0, ...lim.slice(0, -1)];
    d3.range(1, 8).forEach((c, k) => {
      g.append('rect').attr('x', -10).attr('width', 6).attr('y', ini[k] * fh + 1).attr('height', (lim[k] - ini[k]) * fh - 2).attr('fill', RN.colorCom(c));
      g.append('path').attr('d', RN.simbolo(c, 46)).attr('transform', `translate(-20,${((ini[k] + lim[k]) / 2) * fh}) rotate(${RN.rotCom(c)})`).attr('fill', RN.colorCom(c));
    });
    // etiquetas de las estaciones marcadas, separadas para no encimarse (como el notebook 06)
    const filas = orden.map((id, r) => [r, id]).filter(([, id]) => mk[id].desviada);
    let previo = -99; const ys = filas.map(([r]) => (previo = Math.max(r * fh + fh / 2, previo + 12.5)));
    const desborde = ys.length ? ys[ys.length - 1] - (ih - 6) : 0;
    if (desborde > 0) for (let k = ys.length - 1, lim2 = ih - 6; k >= 0; k--) { ys[k] = Math.min(ys[k], lim2); lim2 = ys[k] - 12.5; }
    filas.forEach(([r, id], k) => {
      g.append('path').attr('d', `M-26,${ys[k]} L-14,${ys[k]} L-11,${r * fh + fh / 2}`).attr('fill', 'none').attr('stroke', C.naranja).attr('stroke-width', 0.8);
      g.append('text').attr('x', -30).attr('y', ys[k] + 4).attr('text-anchor', 'end').style('font-size', '11.5px').attr('fill', C.naranjaClaro).style('font-weight', 600).text(RN.nombre(id));
    });
    // eje x: años (columna más cercana al 1 de enero)
    const anios = d3.range(2019, 2027);
    anios.forEach((a) => {
      const t = Date.UTC(a, 0, 1), w = d3.minIndex(F5.ventanas, (d) => Math.abs(RN.ORIGEN + d * 864e5 - t));
      g.append('line').attr('x1', w * cw + cw / 2).attr('x2', w * cw + cw / 2).attr('y1', ih).attr('y2', ih + 5).attr('stroke', C.tinta3);
      g.append('text').attr('class', 'mono').attr('x', w * cw + cw / 2).attr('y', ih + 18).attr('text-anchor', 'middle').style('font-size', '12px').attr('fill', C.tinta3).text(a);
    });
    // leyenda
    const lw = Math.min(300, iw * 0.45), lg = g.append('g').attr('transform', `translate(0,${ih + 32})`);
    const gid = 'f5-grad-' + variante, gr = svg.append('defs').append('linearGradient').attr('id', gid);
    d3.range(0, 1.001, 0.05).forEach((t) => gr.append('stop').attr('offset', t).attr('stop-color', colorHeat(-0.4 + 1.3 * t, u)));
    lg.append('rect').attr('width', lw).attr('height', 9).attr('rx', 2).attr('fill', `url(#${gid})`);
    const xs = d3.scaleLinear().domain([-0.4, 0.9]).range([0, lw]);
    lg.append('line').attr('x1', xs(u)).attr('x2', xs(u)).attr('y1', -3).attr('y2', 12).attr('stroke', C.fosforo).attr('stroke-width', 1.5);
    lg.append('text').attr('class', 'mono').attr('x', xs(u)).attr('y', 23).attr('text-anchor', 'middle').style('font-size', '11px').attr('fill', C.fosforo).text(`P5 = ${RN.num(u, 3)}`);
    [-0.4, 0.9].forEach((v) => lg.append('text').attr('class', 'mono').attr('x', xs(v)).attr('y', 23).attr('text-anchor', v < 0 ? 'start' : 'end').style('font-size', '11px').text(RN.num(v, 1)));
    lg.append('rect').attr('x', lw + 18).attr('width', 12).attr('height', 9).attr('fill', C.sinDato);
    lg.append('text').attr('x', lw + 36).attr('y', 9).style('font-size', '12px').text('sin datos suficientes');
    lg.append('text').attr('x', lw + 170).attr('y', 9).style('font-size', '12px').text('naranja: bajo el umbral · azul: sigue a su comunidad');
    // selección e interacción
    const selR = g.append('rect').attr('x', -2).attr('width', iw + 4).attr('height', fh + 2).attr('fill', 'none').attr('stroke', C.fosforo).attr('stroke-width', 1.6);
    const ponerSel = () => { const r = heat.orden.indexOf(sel); selR.attr('y', r * fh - 1); };
    ponerSel(); heat.ponerSel = ponerSel;
    cv.on('pointermove', (ev) => {
      const [mx, my] = d3.pointer(ev), w = Math.floor(mx / cw), r = Math.floor(my / fh);
      if (w < 0 || r < 0 || w >= NW || r >= NE) return;
      const id = heat.orden[r], v = datos().cv[variante][idx.get(id) * NW + w];
      RN.tip.show(`<b>${RN.nombre(id)}</b> · comunidad ${RN.est.get(id).comunidad}` + RN.fila('Ventana centrada en', RN.fecha(F5.ventanas[w])) +
        RN.fila('Correlación', isFinite(v) ? RN.num(v, 3) : 'sin datos') + RN.fila('Umbral P5', RN.num(u, 3)) + (isFinite(v) && v < u ? '<div class="t-fila"><span style="color:var(--naranja-claro)">bajo el umbral</span><span></span></div>' : ''), ev);
      if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(id);
    }).on('pointerleave', () => { RN.tip.hide(); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); }).on('click', (ev) => { const r = Math.floor(d3.pointer(ev)[1] / fh); if (r >= 0 && r < NE) seleccionar(heat.orden[r]); });
    const n = Object.values(mk).filter((m) => m.desviada).length;
    RN.q('#f5-titular').textContent = variante === 'con'
      ? `La mayoría sigue a su comunidad; ${n} estaciones se desvían de forma persistente aun sin días de lluvia`
      : `Con todos los días, ${n} estaciones se desvían de forma persistente de su comunidad`;
    RN.q('#f5-fuente-heat').innerHTML = `Cada fila es una estación (agrupadas por comunidad); cada columna, una ventana de ${RN.meta.ventana_dias} días con paso de ${RN.meta.paso_dias} (${NW} ventanas), ${textoVar()}. Umbral r<sub>P5</sub> = ${RN.num(u, 3)}. Se etiquetan las ${n} estaciones con ≥ ${RN.meta.racha_min} ventanas seguidas bajo el umbral. Recalculado con <code>src/desviacion.py</code> (coincide con <code>desviaciones.csv</code>) · figura 15.`;
  }

  /* ------------------------------------------------ detalle de la estación */
  function detalle() {
    const e = RN.est.get(sel), c = CAT.get(sel), m = marcas()[sel], u = umbral();
    const etqCat = c.categoria === 'Sin desvío' ? '<span class="etq g">sin desvío</span>' : `<span class="etq ${c.categoria === 'La lluvia lo explica' ? 'a' : 'n'}">${c.categoria.toLowerCase()}</span>`;
    const tipo = m.desviada ? `<span class="etq n">${m.tipo}</span>` : '';
    RN.q('#f5-det-cab').innerHTML = `<div style="display:flex;justify-content:space-between;gap:1rem;align-items:baseline;flex-wrap:wrap">
      <h3 style="font-size:1.35rem">${e.nombre}</h3><span class="chip">${RN.chipCom(e.comunidad, 15)} comunidad ${e.comunidad}</span></div>
      <div class="controles" style="margin:.35rem 0 .2rem">${etqCat}${tipo}<span class="etq">racha máx. ${m.racha} ventanas</span><span class="etq">${RN.pct(m.fraccion)} bajo P5</span><span class="etq">PageRank #${e.ranking}</span>
      <button class="btn" type="button" id="f5-vista" style="margin-left:auto">${vistaSerie === 'racha' ? 'Ver serie completa' : 'Ver solo la racha'}</button></div>
      <p class="nota">${textoVar()} · racha con todos los días: ${c.racha_sin} · sin lluvia: ${c.racha_con}</p>`;
    RN.q('#f5-vista').onclick = () => { vistaSerie = vistaSerie === 'racha' ? 'completa' : 'racha'; detalle(); };
    serie(e, m, u); ventanas(m, u);
  }
  function serie(e, m, u) {
    const cont = RN.q('#f5-serie');
    const { w, h } = RN.medir(cont, 200);
    const mg = { t: 50, r: 12, b: 28, l: 44 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const svg = RN.svg(cont, w, h, `Anomalías diarias de ${e.nombre} y mediana de su comunidad`);
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const { A, M, lluvia } = datos(), i = idx.get(sel);
    let k0 = 0, k1 = ND - 1;
    const hayRacha = m.racha_ini !== null && m.racha > 0;
    if (vistaSerie === 'racha' && hayRacha) {   // como figura 14: de 120 días antes del inicio a 120 después del fin
      const a = F5.ventanas[m.racha_ini] - 120, b = F5.ventanas[m.racha_fin] + 120;
      k0 = d3.bisectLeft(F5.dias, a); k1 = Math.min(ND - 1, d3.bisectRight(F5.dias, b) - 1);
    }
    const ks = d3.range(k0, k1 + 1);
    const x = d3.scaleUtc().domain([fechaD(k0), fechaD(k1)]).range([0, iw]);
    const vals = ks.map((k) => A[i * ND + k]).concat(ks.map((k) => M[i * ND + k])).filter(isFinite);
    const lim = Math.max(3, d3.quantile(vals.map(Math.abs).sort(d3.ascending), 0.995) || 3);
    const y = d3.scaleLinear().domain([-lim, lim]).nice().range([ih, 0]);
    RN.ejes(g, x, y, { w: iw, h: ih, xTicks: Math.max(3, Math.floor(iw / 110)), xFmt: (d) => RN.mes(d), yFmt: RN.fx(0), yTicks: 4, yLabel: 'Anomalía diaria de c1' });
    if (hayRacha) {
      const xa = x(fechaV(m.racha_ini)), xb = x(fechaV(m.racha_fin));
      g.append('rect').attr('x', Math.max(0, xa)).attr('width', Math.max(0, Math.min(iw, xb) - Math.max(0, xa))).attr('y', 0).attr('height', ih).attr('fill', C.naranja).attr('opacity', 0.14);
      g.append('text').attr('class', 'anot-n').attr('x', Math.max(4, xa + 4)).attr('y', 12).style('font-size', '11.5px').text(`racha máxima: ${m.racha} ventanas`);
    }
    if (variante === 'con') {
      const ll = ks.filter((k) => lluvia(i, k));
      g.append('g').selectAll('rect').data(ll).join('rect').attr('x', (k) => x(fechaD(k))).attr('width', Math.max(1, iw / ks.length)).attr('y', ih - 5).attr('height', 5).attr('fill', C.tinta3).attr('opacity', 0.6);
    }
    const ln = (arr) => d3.line().defined((k) => isFinite(arr[i * ND + k])).x((k) => x(fechaD(k))).y((k) => y(Math.max(-lim, Math.min(lim, arr[i * ND + k]))));
    g.append('path').attr('d', ln(M)(ks)).attr('fill', 'none').attr('stroke', C.azul).attr('stroke-width', ks.length > 800 ? 1 : 2);
    g.append('path').attr('d', ln(A)(ks)).attr('fill', 'none').attr('stroke', C.naranja).attr('stroke-width', ks.length > 800 ? 0.8 : 1.5).attr('opacity', 0.9);
    const lg = svg.append('g').attr('transform', `translate(${mg.l},12)`);
    lg.append('rect').attr('width', 14).attr('height', 3).attr('y', -4).attr('fill', C.azul); lg.append('text').attr('x', 20).style('font-size', '12px').text('mediana de su comunidad (sin ella)');
    lg.append('rect').attr('x', 230).attr('width', 14).attr('height', 3).attr('y', -4).attr('fill', C.naranja); lg.append('text').attr('x', 250).style('font-size', '12px').text(e.nombre);
    if (variante === 'con') { lg.append('rect').attr('x', 400).attr('width', 4).attr('height', 8).attr('y', -7).attr('fill', C.tinta3); lg.append('text').attr('x', 410).style('font-size', '12px').text('día lluvioso (excluido)'); }
    const foco = g.append('line').attr('y1', 0).attr('y2', ih).attr('stroke', C.tinta3).attr('opacity', 0);
    g.append('rect').attr('class', 'golpe').attr('width', iw).attr('height', ih).on('pointermove', (ev) => {
      const [mx] = d3.pointer(ev), dd = (x.invert(mx) - RN.ORIGEN) / 864e5, k = Math.min(k1, Math.max(k0, d3.bisectLeft(F5.dias, dd)));
      foco.attr('x1', x(fechaD(k))).attr('x2', x(fechaD(k))).attr('opacity', 1);
      RN.tip.show(`<b>${RN.fecha(F5.dias[k])}</b>` + RN.fila(e.nombre, RN.num(A[i * ND + k], 2)) + RN.fila('Mediana comunidad', RN.num(M[i * ND + k], 2)) + (lluvia(i, k) ? RN.fila('Lluvia', '≥ 1 mm') : ''), ev);
    }).on('pointerleave', () => { foco.attr('opacity', 0); RN.tip.hide(); });
  }
  function ventanas(m, u) {
    const cont = RN.q('#f5-ventanas');
    const { w, h } = RN.medir(cont, 150);
    const mg = { t: 22, r: 96, b: 26, l: 44 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const svg = RN.svg(cont, w, h, 'Correlación de la estación con su comunidad en cada ventana');
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const X = datos().cv[variante], i = idx.get(sel), v = d3.range(NW).map((w2) => X[i * NW + w2]);
    const x = d3.scaleUtc().domain([fechaV(0), fechaV(NW - 1)]).range([0, iw]);
    const y = d3.scaleLinear().domain([Math.min(-0.4, d3.min(v.filter(isFinite))), 1]).nice().range([ih, 0]);
    RN.ejes(g, x, y, { w: iw, h: ih, xTicks: 8, xFmt: (d) => d.getUTCFullYear(), yFmt: RN.fx(1), yTicks: 4, yLabel: `Correlación por ventana (${variante === 'con' ? 'sin lluvia' : 'todos los días'})` });
    if (m.racha_ini !== null && m.racha > 0) g.append('rect').attr('x', x(fechaV(m.racha_ini))).attr('width', x(fechaV(m.racha_fin)) - x(fechaV(m.racha_ini))).attr('height', ih).attr('fill', C.naranja).attr('opacity', 0.14);
    g.append('line').attr('x1', 0).attr('x2', iw).attr('y1', y(u)).attr('y2', y(u)).attr('stroke', C.naranja).attr('stroke-dasharray', '5 4');
    g.append('text').attr('class', 'anot-n').attr('x', iw + 6).attr('y', y(u) + 4).style('font-size', '11.5px').text(`P5 = ${RN.num(u, 3)}`);
    g.append('path').attr('d', d3.line().defined((d) => isFinite(d)).x((d, k) => x(fechaV(k))).y((d) => y(d))(v)).attr('fill', 'none').attr('stroke', C.azul).attr('stroke-width', 1.5);
    g.append('g').selectAll('circle').data(v.map((d, k) => [d, k]).filter(([d]) => isFinite(d) && d < u)).join('circle')
      .attr('cx', ([, k]) => x(fechaV(k))).attr('cy', ([d]) => y(d)).attr('r', 2.6).attr('fill', C.naranja);
  }

  function seleccionar(id, irAlMapa) {
    if (!idx.has(id)) return;
    sel = id;
    if (heat && heat.ponerSel) heat.ponerSel();
    detalle();
    if (RN.mapaRecorrido) RN.mapaRecorrido.actualizar({ estF5: id }, false);
    if (irAlMapa) RN.irA('desvio', 0);
  }
  RN.f5Seleccionar = seleccionar;
  function ponerVariante(v) {
    variante = v;
    RN.qa('#f5-lluvia button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
    pintarHeat(); detalle();
    if (RN.mapaRecorrido) RN.mapaRecorrido.actualizar({ varianteF5: v }, false);
  }

  /* ------------------------------------------------ paso 2: efecto de la lluvia */
  function pesas() {
    const cont = RN.q('#f5-pesas');
    const { w, h } = RN.medir(cont, 360);
    const marcadas = F5.orden_pesas.map((id) => CAT.get(id));   // mismo orden que la figura 13 (exportado del notebook 06)
    const mg = { t: 52, r: 150, b: 46, l: 150 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const svg = RN.svg(cont, w, h, 'Racha máxima de ventanas bajo el umbral con todos los días y sin días de lluvia');
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const y = d3.scaleBand().domain(marcadas.map((c) => c.id)).range([0, ih]).padding(0.2);
    const x = d3.scaleLinear().domain([0, d3.max(marcadas, (c) => Math.max(c.racha_sin, c.racha_con)) + 1]).range([0, iw]);
    RN.ejes(g, x, y, { w: iw, h: ih, rejillaY: false, rejillaX: true, xTicks: 8, xFmt: RN.fx(0), axY: d3.axisLeft(y).tickFormat(RN.nombre).tickSizeOuter(0).tickSize(0), xLabel: 'Ventanas seguidas bajo el umbral (racha máxima)' });
    g.selectAll('.eje text').style('font-family', 'var(--cuerpo)').style('font-size', '12.5px').attr('fill', C.tinta2);
    g.selectAll('.eje').filter((d, i) => i === 0).selectAll('text').style('font-family', null);
    const R = RN.meta.racha_min;
    g.append('line').attr('x1', x(R)).attr('x2', x(R)).attr('y1', -8).attr('y2', ih).attr('stroke', C.tinta3).attr('stroke-dasharray', '6 4');
    g.append('text').attr('class', 'anot halo').attr('x', x(R) + 6).attr('y', -10).text(`se marca con ${R} ventanas (≈ 165 días)`);
    const cy = (c) => y(c.id) + y.bandwidth() / 2;
    const fil = g.append('g').selectAll('g').data(marcadas).join('g').attr('class', 'nodo');
    fil.append('rect').attr('class', 'golpe').attr('x', -mg.l).attr('width', w).attr('y', (c) => y(c.id)).attr('height', y.bandwidth());
    fil.append('line').attr('x1', (c) => x(c.racha_sin)).attr('x2', (c) => x(c.racha_con)).attr('y1', cy).attr('y2', cy).attr('stroke', '#3a465e').attr('stroke-width', 3);
    fil.append('circle').attr('cx', (c) => x(c.racha_sin)).attr('cy', cy).attr('r', 6).attr('fill', C.azul).attr('stroke', C.fondo);
    fil.append('circle').attr('cx', (c) => x(c.racha_con)).attr('cy', cy).attr('r', 6).attr('fill', C.naranja).attr('stroke', C.fondo);
    fil.append('text').attr('x', iw + 10).attr('y', (c) => cy(c) + 4).style('font-size', '11.5px')
      .attr('fill', (c) => (c.categoria === 'La lluvia lo explica' ? C.azulBrillo : c.categoria === 'Aparece al quitar lluvia' ? C.fosforo : C.tinta3))
      .text((c) => (c.categoria === 'Persiste sin lluvia' ? 'persiste' : c.categoria === 'La lluvia lo explica' ? 'la lluvia lo explica' : 'aparece sin lluvia'));
    fil.on('pointermove', (ev, c) => { RN.tip.show(`<b>${RN.nombre(c.id)}</b>` + RN.fila('Racha con todos los días', c.racha_sin) + RN.fila('Racha sin días de lluvia', c.racha_con) + RN.fila('Categoría', c.categoria), ev); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(c.id); })
      .on('pointerleave', () => { RN.tip.hide(); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); }).on('click', (ev, c) => seleccionar(c.id, true));
    const lg = svg.append('g').attr('transform', `translate(${mg.l + iw - 300},16)`);
    lg.append('circle').attr('r', 6).attr('cy', -4).attr('fill', C.azul); lg.append('text').attr('x', 12).text('Con todos los días');
    lg.append('circle').attr('r', 6).attr('cx', 160).attr('cy', -4).attr('fill', C.naranja); lg.append('text').attr('x', 172).text('Sin días de lluvia');
  }
  function dispersion() {
    const cont = RN.q('#f5-disp');
    const { w, h } = RN.medir(cont, 300);
    const mg = { t: 34, r: 24, b: 50, l: 60 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const svg = RN.svg(cont, w, h, 'PageRank contra porcentaje de ventanas bajo el umbral sin días de lluvia');
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const P = F5.catalogo.map((c) => ({ c, pr: RN.est.get(c.id).pagerank * 100, f: c.fraccion_con * 100, m: c.categoria !== 'Sin desvío' }));
    const x = d3.scaleLinear().domain(d3.extent(P, (p) => p.pr)).nice().range([0, iw]);
    const y = d3.scaleLinear().domain([0, d3.max(P, (p) => p.f) * 1.08]).nice().range([ih, 0]);
    RN.ejes(g, x, y, { w: iw, h: ih, rejillaX: true, xFmt: RN.fx(1), yFmt: RN.fx(0), xLabel: 'PageRank (%)', yLabel: 'Ventanas bajo el umbral, sin lluvia (%)' });
    g.append('g').selectAll('circle').data(P.sort((a, b) => a.m - b.m)).join('circle').attr('class', 'nodo').attr('cx', (p) => x(p.pr)).attr('cy', (p) => y(p.f))
      .attr('r', (p) => (p.m ? 7 : 5)).attr('fill', (p) => (p.m ? C.naranja : C.azul)).attr('stroke', C.fondo).attr('stroke-width', 1.2).attr('opacity', (p) => (p.m ? 1 : 0.75))
      .on('pointermove', (ev, p) => { RN.tip.show(`<b>${RN.nombre(p.c.id)}</b>` + RN.fila('PageRank', `${RN.num(p.pr, 2)} % (#${p.c.ranking})`) + RN.fila('Bajo P5 sin lluvia', RN.num(p.f, 1) + ' %') + RN.fila('Categoría', p.c.categoria), ev); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(p.c.id); })
      .on('pointerleave', () => { RN.tip.hide(); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); }).on('click', (ev, p) => seleccionar(p.c.id, true));
    P.filter((p) => p.c.tipo === 'estructural').forEach((p) => g.append('text').attr('class', 'anot-n halo').attr('x', x(p.pr) + 10).attr('y', y(p.f) + 4).style('font-size', '12px').text(RN.nombre(p.c.id)));
    const lg = g.append('g').attr('transform', `translate(${iw - 230},4)`);
    lg.append('circle').attr('r', 5).attr('fill', C.azul); lg.append('text').attr('x', 12).attr('y', 4).text('Sin desvío persistente');
    lg.append('circle').attr('r', 7).attr('cy', 22).attr('fill', C.naranja); lg.append('text').attr('x', 12).attr('y', 26).text('Marcada en alguna variante');
    g.append('text').attr('class', 'anot halo').attr('x', iw).attr('y', y(40)).attr('text-anchor', 'end').style('fill', C.tinta2).text('las periféricas (PageRank bajo)');
    g.append('text').attr('class', 'anot halo').attr('x', iw).attr('y', y(40) + 18).attr('text-anchor', 'end').style('fill', C.tinta2).text('pasan más tiempo fuera de su comunidad');
  }

  /* ------------------------------------------------ paso 3: categorías y catálogo */
  function categorias() {
    const n = (k) => F5.catalogo.filter((c) => c.categoria === k).length;
    RN.q('#f5-cats').innerHTML = CATS.map((c) => `<button type="button" class="categoria ${c.cls}" data-k="${c.k}" aria-pressed="false"><b class="num">${n(c.k)}</b><span>${c.k}</span><small>${c.d}</small></button>`).join('');
    RN.q('#f5-cats').addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      filtroCat = filtroCat === b.dataset.k ? null : b.dataset.k;
      RN.qa('#f5-cats button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.k === filtroCat));
      tabla();
      if (RN.mapaRecorrido) RN.mapaRecorrido.actualizar({ catF5: filtroCat }, false);
    });
  }
  function tabla() {
    const ordCat = (c) => ['Persiste sin lluvia', 'Aparece al quitar lluvia', 'La lluvia lo explica', 'Sin desvío'].indexOf(c.categoria);
    const filas = F5.catalogo.filter((c) => (filtroCat ? c.categoria === filtroCat : c.categoria !== 'Sin desvío'))
      .sort((a, b) => ordCat(a) - ordCat(b) || (b.tipo === 'estructural') - (a.tipo === 'estructural') || b.fraccion_con - a.fraccion_con);
    const titulo = filtroCat ? `${filtroCat} (${filas.length})` : `Las ${filas.length} estaciones marcadas en alguna variante`;
    RN.q('#f5-tabla').innerHTML = `<table class="tabla"><caption class="sr">${titulo}</caption><thead><tr><th>Ciudad, Est.</th><th>Com.</th><th class="n">Rank PR</th><th class="n">Racha s/c</th><th class="n">Racha c/c</th><th class="n">% bajo P5</th><th>Tipo (c/c)</th><th>Categoría</th><th>Racha máx. sin lluvia (centros de ventana)</th></tr></thead><tbody>` +
      filas.map((c) => `<tr data-id="${c.id}"><td>${RN.nombre(c.id)}</td><td><span class="chip">${RN.chipCom(c.comunidad, 14)} ${c.comunidad}</span></td><td class="n">#${c.ranking}</td>
        <td class="n">${c.racha_sin}</td><td class="n">${c.racha_con}</td><td class="n">${RN.num(c.fraccion_con * 100, 1)}</td>
        <td>${c.tipo ? `<span class="etq ${c.tipo === 'estructural' ? 'n' : ''}">${c.tipo === 'estructural' ? 'Estructural' : 'Episodio'}</span>` : '—'}</td>
        <td>${c.categoria}</td><td class="num" style="font-size:.74rem">${c.racha_inicio && c.racha_con > 0 ? `${c.racha_inicio} a ${c.racha_fin}` : '—'}</td></tr>`).join('') + '</tbody></table>';
  }

  RN.registrar('desvio', {
    init() {
      heatmap(); detalle(); pesas(); dispersion(); categorias(); tabla();
      heatmap(); detalle();   // segundo trazo: el titular y la nota ya tienen su alto final
      RN.q('#f5-lluvia').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) ponerVariante(b.dataset.v); });
      RN.q('#f5-tabla').addEventListener('click', (ev) => { const tr = ev.target.closest('tr[data-id]'); if (tr) seleccionar(tr.dataset.id, true); });
      RN.q('#f5-tabla').addEventListener('pointerover', (ev) => { const tr = ev.target.closest('tr[data-id]'); if (tr && RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(tr.dataset.id); });
      RN.q('#f5-tabla').addEventListener('pointerleave', () => { if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); });
    },
    redibujar() { heatmap(); detalle(); pesas(); dispersion(); }
  });
})();
