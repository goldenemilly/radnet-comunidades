/* F1 · Reducción de dimensionalidad (SVD/PCA).
   Paso 1: 8 canales de 2023 en escala log (figura 2) → botón "Reducir a c1": canales estandarizados y c1 (figura 5).
   Paso 2: cargas medias de c1 ± d.e. (tabla 4, figura 16a) con las de la estación elegida.
   Paso 3: distribución de la varianza explicada por componente (figura 6) y mapa de c1 (figura 16b). */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D, C = RN.C;
  const F1 = D.f1, CAN = RN.meta.canales, NE = F1.estaciones.length;
  const ND = F1.canales_2023.forma[1];
  const DIAS = d3.range(ND).map((d) => new Date(Date.UTC(2023, 0, 1 + d)));
  const COLCAN = d3.quantize(d3.interpolateRgbBasis(['#a9b9ee', '#78b6d8', '#86c9a0', '#d8cf7c', '#f2b48a', '#f28f6b']), 8);
  let sel = 'AZ_phoenix', reducido = false, canalesG = null;
  const canales = () => RN.memo('f1-canales', () => RN.decU16(F1.canales_2023));
  const c1 = () => RN.memo('f1-c1', () => RN.decI16(F1.c1_2023));

  function serieCanales(i) {
    const A = canales(), out = [];
    for (let j = 0; j < 8; j++) { const s = new Array(ND); for (let d = 0; d < ND; d++) s[d] = A[(i * ND + d) * 8 + j]; out.push(s); }
    return out;
  }
  function serieC1(i) { const A = c1(), s = new Array(ND); for (let d = 0; d < ND; d++) s[d] = A[i * ND + d]; return s; }
  // Igual que el notebook 02: z-score de cada canal en 2023 (ddof = 0) y c1 / c1.std() (pandas, ddof = 1)
  function zscore(s) { const v = s.filter(isFinite), m = RN.media(v), sd = RN.de(v, 0); return s.map((x) => (x - m) / sd); }

  /* ------------------------------------------------ paso 1: canales */
  function dibujarCanales() {
    const cont = RN.q('#f1-canales');
    const { w, h } = RN.medir(cont, 320);
    const mg = { t: 28, r: w < 640 ? 124 : 154, b: 36, l: 60 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const i = F1.estaciones.indexOf(sel), e = RN.est.get(sel);
    const raw = serieCanales(i), z = raw.map(zscore), cc = serieC1(i);
    const sdc = RN.de(cc.filter(isFinite), 1), c1n = cc.map((v) => v / sdc);
    const svg = RN.svg(cont, w, h, `Canales gamma diarios de ${e.nombre} en 2023`);
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const x = d3.scaleUtc().domain([DIAS[0], DIAS[ND - 1]]).range([0, iw]);
    const todos = raw.flat().filter((v) => isFinite(v) && v > 0);
    const yA = d3.scaleLog().domain([d3.min(todos) * 0.8, d3.max(todos) * 4]).range([ih, 0]);
    const zz = z.flat().concat(c1n).filter(isFinite);
    const yB = d3.scaleLinear().domain(d3.extent(zz)).nice().range([ih, 0]);
    const ejes = g.append('g');
    function pintarEjes(red) {
      ejes.selectAll('*').remove();
      const y = red ? yB : yA;
      const axY = red ? d3.axisLeft(y).ticks(6).tickFormat(RN.fx(0)) : d3.axisLeft(y).ticks(6, (v) => RN.num(v, 0)).tickSizeOuter(0);
      RN.ejes(ejes, x, y, { w: iw, h: ih, axY, axX: d3.axisBottom(x).ticks(d3.utcMonth.every(1)).tickFormat((d) => RN.mes(d).split(' ')[0]).tickSizeOuter(0),
        yLabel: red ? 'Desviaciones estándar' : 'Conteo diario (CPM, escala log)', yTicks: 6 });
      ejes.selectAll('.rejilla line').attr('opacity', 0.9);
      if (red) ejes.append('line').attr('x1', 0).attr('x2', iw).attr('y1', yB(0)).attr('y2', yB(0)).attr('stroke', C.linea);
    }
    pintarEjes(reducido);
    const linea = (ys) => d3.line().defined((d, k) => isFinite(ys[k])).x((d, k) => x(DIAS[k])).y((d, k) => ys[k]);
    const pxA = raw.map((s) => s.map((v) => (isFinite(v) && v > 0 ? yA(v) : NaN)));
    const pxB = z.map((s) => s.map((v) => (isFinite(v) ? yB(v) : NaN)));
    const lineas = g.append('g').selectAll('path').data(d3.range(8)).join('path').attr('fill', 'none')
      .attr('stroke-linejoin', 'round');
    const etqs = g.append('g').selectAll('text').data(d3.range(8)).join('text').attr('class', 'mono').attr('x', iw + 8).style('font-size', '12px');
    const ultimo = (s) => { for (let k = s.length - 1; k >= 0; k--) if (isFinite(s[k])) return k; return 0; };
    const c1px = c1n.map((v) => (isFinite(v) ? yB(v) : NaN));
    const pc1 = g.append('path').datum(DIAS).attr('fill', 'none').attr('stroke', C.fosforo).attr('stroke-width', 2.6).attr('d', linea(c1px)(DIAS));
    const etc1 = g.append('text').attr('class', 'anot halo').attr('x', iw + 8);
    // Etiquetas directas: en modo log, mediana de CPM de cada canal; separadas para no encimarse
    function separar(ys, gap = 15) {
      const o = ys.map((y, k) => ({ y, k })).sort((a, b) => a.y - b.y);
      for (let k = 1; k < o.length; k++) if (o[k].y - o[k - 1].y < gap) o[k].y = o[k - 1].y + gap;
      const r = []; o.forEach((p) => (r[p.k] = p.y)); return r;
    }
    function estado(red, animar) {
      const dur = animar ? RN.dur(1100) : 0;
      pintarEjes(red);
      lineas.transition().duration(dur).ease(d3.easeCubicInOut)
        .attr('stroke', (j) => (red ? C.azul : COLCAN[j])).attr('stroke-width', red ? 1.1 : 1.7).attr('opacity', red ? 0.32 : 0.95)
        .attrTween('d', function (j) {
          const a = this.__t === undefined ? (red ? 0 : 1) : this.__t, b = red ? 1 : 0, el = this;
          return (t) => { const u = a + (b - a) * t; el.__t = u; const ys = pxA[j].map((v, k) => v + (pxB[j][k] - v) * u); return linea(ys)(DIAS); };
        });
      pc1.transition().duration(dur).attr('opacity', red ? 1 : 0);
      const yl = red ? separar(d3.range(8).map((j) => pxB[j][ultimo(pxB[j])])) : separar(d3.range(8).map((j) => pxA[j][ultimo(pxA[j])]));
      etqs.transition().duration(dur).attr('y', (j) => yl[j] + 4).attr('opacity', red ? 0 : 1)
        .attr('fill', (j) => COLCAN[j])
        .text((j) => `${CAN[j]} · ${RN.num(RN.mediana(raw[j]), 0)} CPM`);
      etc1.transition().duration(dur).attr('opacity', red ? 1 : 0).attr('y', c1px[ultimo(c1px)] - 10).text('c1');
      RN.q('#f1-leyenda').innerHTML = red
        ? `<span class="it"><i class="sw" style="background:${C.azul};opacity:.6"></i>8 canales estandarizados</span><span class="it"><i class="sw" style="background:${C.fosforo};height:4px"></i>Componente 1 (serie reducida) · explica ${RN.pct(e.varianza[0])} en ${e.nombre}</span>`
        : `<span class="it">${e.nombre} · 2023 · cada canal cuenta fotones en un rango de energía</span>`;
      RN.q('#f1-titular').textContent = red ? 'c1 conserva lo que los canales tienen en común y descarta el ruido de conteo'
        : 'Los 8 canales suben y bajan juntos: una sola serie puede resumirlos';
      const b = RN.q('#f1-reducir'); b.textContent = red ? '← Ver los 8 canales' : 'Reducir a c1 →'; b.setAttribute('aria-pressed', red);
    }
    lineas.each(function () { this.__t = reducido ? 1 : 0; });
    lineas.attr('d', (j) => linea(reducido ? pxB[j] : pxA[j])(DIAS));
    estado(reducido, false);
    canalesG = { estado };
  }
  function ponerReducido(v, animar = true) {
    if (v === reducido) return;
    reducido = v; RN.q('#f1-canales').closest('.paso').dataset.sub = v ? 1 : 0;
    if (canalesG) canalesG.estado(v, animar);
    if (RN.mapaRecorrido) RN.mapaRecorrido.actualizar({ reducidoF1: v }, false);
  }

  /* ------------------------------------------------ paso 2: cargas */
  function dibujarCargas() {
    const cont = RN.q('#f1-cargas');
    const { w, h } = RN.medir(cont, 300);
    const mg = { t: 58, r: 16, b: 46, l: 62 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const svg = RN.svg(cont, w, h, 'Cargas medias de cada canal en la componente 1');
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const M = CAN.map((_, j) => F1.cargas.map((c) => c[0][j]));
    const med = M.map(RN.media), sd = M.map((a) => RN.de(a, 1));
    const e = RN.est.get(sel), mia = e.cargas[0];
    const x = d3.scaleBand().domain(CAN).range([0, iw]).padding(0.32);
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(mia)), Math.max(d3.max(med.map((m, j) => m + sd[j])), d3.max(mia)) * 1.08]).nice().range([ih, 0]);
    RN.ejes(g, x, y, { w: iw, h: ih, axX: d3.axisBottom(x).tickSizeOuter(0), yFmt: RN.fx(1), yLabel: 'Peso en la componente 1', xLabel: 'Canal gamma (de menor a mayor energía)' });
    g.append('line').attr('x1', 0).attr('x2', iw).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', C.tinta3);
    g.append('g').selectAll('rect').data(CAN).join('rect').attr('x', (c) => x(c)).attr('width', x.bandwidth())
      .attr('y', (c, j) => y(Math.max(0, med[j]))).attr('height', (c, j) => Math.abs(y(med[j]) - y(0))).attr('fill', C.azulFuerte).attr('stroke', C.azul).attr('rx', 2);
    const eb = g.append('g').attr('stroke', C.tinta2).attr('stroke-width', 1.5);
    CAN.forEach((c, j) => {
      const cx = x(c) + x.bandwidth() / 2;
      eb.append('line').attr('x1', cx).attr('x2', cx).attr('y1', y(med[j] - sd[j])).attr('y2', y(med[j] + sd[j]));
      eb.append('line').attr('x1', cx - 7).attr('x2', cx + 7).attr('y1', y(med[j] - sd[j])).attr('y2', y(med[j] - sd[j]));
      eb.append('line').attr('x1', cx - 7).attr('x2', cx + 7).attr('y1', y(med[j] + sd[j])).attr('y2', y(med[j] + sd[j]));
      g.append('text').attr('class', 'anot').attr('x', x(c) + 4).attr('y', y(med[j]) + 18).text(RN.num(med[j], 3)).style('font-size', '12px');
    });
    // Estación elegida
    const ln = d3.line().x((d, j) => x(CAN[j]) + x.bandwidth() / 2).y((d) => y(d));
    g.append('path').attr('d', ln(mia)).attr('fill', 'none').attr('stroke', C.fosforo).attr('stroke-width', 1.5).attr('stroke-dasharray', '4 3');
    g.append('g').selectAll('circle').data(mia).join('circle').attr('cx', (d, j) => x(CAN[j]) + x.bandwidth() / 2).attr('cy', (d) => y(d)).attr('r', 5.5)
      .attr('fill', C.fosforo).attr('stroke', C.fondo).attr('stroke-width', 1.5)
      .on('pointermove', (ev, d) => { const j = mia.indexOf(d); RN.tip.show(`<b>${CAN[j]}</b>` + RN.fila(e.nombre, RN.num(d, 3)) + RN.fila('Media de la red', RN.num(med[j], 3)) + RN.fila('d.e. entre estaciones', RN.num(sd[j], 3)), ev); })
      .on('pointerleave', RN.tip.hide);
    const lg = svg.append('g').attr('transform', `translate(${mg.l + 4},14)`);
    lg.append('rect').attr('width', 14).attr('height', 10).attr('y', -9).attr('fill', C.azulFuerte).attr('stroke', C.azul);
    lg.append('text').attr('x', 20).text('Media de las 127 estaciones (± 1 d.e.)');
    lg.append('circle').attr('cx', 300).attr('cy', -4).attr('r', 5).attr('fill', C.fosforo);
    lg.append('text').attr('x', 310).text(e.nombre);
    // Panel lateral: tabla 4 recalculada desde cargas_pca.csv
    const filas = [['c1 (media)', 0, 'm'], ['c1 (d.e.)', 0, 's'], ['c2 (media)', 1, 'm'], ['c3 (media)', 2, 'm']];
    const tabla = filas.map(([et, k, t]) => {
      const vs = CAN.map((_, j) => { const a = F1.cargas.map((c) => c[k][j]); return t === 'm' ? RN.media(a) : RN.de(a, 1); });
      return `<tr><td>${et}</td>${vs.map((v) => `<td class="n">${RN.num(v, 3)}</td>`).join('')}</tr>`;
    }).join('');
    RN.q('#f1-cargas-panel').innerHTML = `
      <label class="ctl">Estación a comparar <select id="f1-est2"></select></label>
      <p class="lede" style="font-size:.9rem">En c1, los canales de mayor señal (R03–R07) reciben pesos casi iguales (${RN.num(d3.min(med.slice(1, 6)), 3)}–${RN.num(d3.max(med.slice(1, 6)), 3)}); R08 y R09, de pocos conteos y más ruido, pesan ${RN.num(med[6], 3)} y ${RN.num(med[7], 3)} y se van a c2 y c3 (R09 carga ${RN.num(RN.media(F1.cargas.map((c) => c[2][7])), 3)} en c3).</p>
      <h3>Cargas medias por componente</h3>
      <div class="tabla-scroll"><table class="tabla"><thead><tr><th>Comp.</th>${CAN.map((c) => `<th class="n">${c}</th>`).join('')}</tr></thead><tbody>${tabla}
      <tr class="realce"><td>${e.nombre.split(',')[0]} c1</td>${mia.map((v) => `<td class="n">${RN.num(v, 3)}</td>`).join('')}</tr></tbody></table></div>
      <p class="fuente">Tabla 4 del reporte, recalculada desde <code>cargas_pca.csv</code>.</p>`;
    llenarSelect(RN.q('#f1-est2'));
  }

  /* ------------------------------------------------ paso 3: varianza */
  const escVar = d3.scaleLinear().domain([40, 65, 90]).range(['#1f2a4a', '#4f63a8', '#b9c6f3']).clamp(true);
  let mapaSel = null, tiraSel = null;
  function dibujarMapa() {
    const cont = RN.q('#f1-mapa');
    if (!cont) return;
    const { w, h } = RN.medir(cont, 320);
    const svg = RN.svg(cont, w, h, 'Mapa de la varianza explicada por c1 en cada estación');
    const g = svg.append('g');
    const m = RN.mapa(g, w, h - 30, 4);
    const ids = F1.estaciones.slice();
    const nod = g.append('g').selectAll('g').data(ids).join('g').attr('class', 'nodo').attr('transform', (id) => { const e = RN.est.get(id); return `translate(${m.px(e.x)},${m.py(e.y)})`; });
    nod.append('circle').attr('r', 7).attr('fill', (id) => escVar(RN.est.get(id).varianza[0] * 100)).attr('stroke', C.azul).attr('stroke-width', 0.9);
    nod.append('circle').attr('class', 'golpe').attr('r', 11);
    nod.on('pointermove', (ev, id) => { const e = RN.est.get(id); RN.tip.show(`<b>${e.nombre}</b>` + RN.fila('Varianza en c1', RN.pct(e.varianza[0])) + RN.fila('c2', RN.pct(e.varianza[1])) + RN.fila('c3', RN.pct(e.varianza[2])), ev); })
      .on('pointerleave', RN.tip.hide).on('click', (ev, id) => seleccionar(id));
    const anillo = g.append('circle').attr('r', 12).attr('fill', 'none').attr('stroke', C.fosforo).attr('stroke-width', 2).attr('pointer-events', 'none');
    // extremos anotados
    const vs = ids.map((id) => RN.est.get(id).varianza[0]);
    const iMin = vs.indexOf(Math.min(...vs)), iMax = vs.indexOf(Math.max(...vs));
    [[iMin, 'mín'], [iMax, 'máx']].forEach(([k, t]) => {
      const e = RN.est.get(ids[k]);
      g.append('text').attr('class', 'anot halo').attr('x', m.px(e.x) + 12).attr('y', m.py(e.y) + (t === 'mín' ? 18 : -12)).text(`${t} · ${e.nombre} ${RN.pct(e.varianza[0])}`);
    });
    // barra de color
    const lg = svg.append('g').attr('transform', `translate(10,${h - 22})`), lw = Math.min(260, w * 0.4);
    const grad = svg.append('defs').append('linearGradient').attr('id', 'f1-grad');
    d3.range(0, 1.01, 0.1).forEach((t) => grad.append('stop').attr('offset', t).attr('stop-color', escVar(40 + 50 * t)));
    lg.append('rect').attr('width', lw).attr('height', 9).attr('fill', 'url(#f1-grad)').attr('rx', 2);
    [40, 50, 60, 70, 80, 90].forEach((v) => lg.append('text').attr('class', 'mono').attr('x', ((v - 40) / 50) * lw).attr('y', 22).attr('text-anchor', 'middle').style('font-size', '11px').text(v));
    lg.append('text').attr('x', lw + 10).attr('y', 9).text('Varianza explicada por c1 (%)');
    mapaSel = (id) => { const e = RN.est.get(id); anillo.attr('cx', m.px(e.x)).attr('cy', m.py(e.y)); };
    mapaSel(sel);
  }
  function dibujarTira() {
    const cont = RN.q('#f1-tira');
    const { w, h } = RN.medir(cont, 240);
    const mg = { t: 26, r: 80, b: 30, l: 52 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const svg = RN.svg(cont, w, h, 'Varianza explicada por las tres primeras componentes en cada estación');
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const x = d3.scaleBand().domain(['c1', 'c2', 'c3']).range([0, iw]).padding(0.25);
    const y = d3.scaleLinear().domain([0, 100]).range([ih, 0]);
    RN.ejes(g, x, y, { w: iw, h: ih, axX: d3.axisBottom(x).tickFormat((c) => 'Componente ' + c.slice(1)).tickSizeOuter(0), yFmt: (v) => v + ' %', yLabel: 'Varianza explicada (%)' });
    const ids = F1.estaciones;
    const jit = (k) => ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1 - 0.5; // jitter determinista
    ['c1', 'c2', 'c3'].forEach((c, k) => {
      const col = g.append('g');
      col.selectAll('circle').data(ids).join('circle').attr('class', 'nodo')
        .attr('cx', (id, q) => x(c) + x.bandwidth() / 2 + jit(q + 1) * x.bandwidth() * 0.7).attr('cy', (id) => y(RN.est.get(id).varianza[k] * 100))
        .attr('r', 3.4).attr('fill', C.azul).attr('opacity', 0.75)
        .on('pointermove', (ev, id) => { RN.tip.show(`<b>${RN.nombre(id)}</b>` + RN.fila(`Varianza en ${c}`, RN.pct(RN.est.get(id).varianza[k])), ev); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(id); })
        .on('pointerleave', () => { RN.tip.hide(); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); }).on('click', (ev, id) => seleccionar(id));
      const m = RN.media(ids.map((id) => RN.est.get(id).varianza[k])) * 100;
      col.append('line').attr('x1', x(c) - 4).attr('x2', x(c) + x.bandwidth() + 4).attr('y1', y(m)).attr('y2', y(m)).attr('stroke', C.fosforo).attr('stroke-width', 3);
      col.append('text').attr('class', 'anot halo').attr('x', x(c) + x.bandwidth() + 8).attr('y', y(m) + 5).text(RN.num(m, 1) + ' %');
    });
    const marcas = g.append('g').attr('pointer-events', 'none');
    tiraSel = (id) => {
      const q = ids.indexOf(id), e = RN.est.get(id);
      marcas.selectAll('*').remove();
      ['c1', 'c2', 'c3'].forEach((c, k) => marcas.append('circle').attr('cx', x(c) + x.bandwidth() / 2 + jit(q + 1) * x.bandwidth() * 0.7)
        .attr('cy', y(e.varianza[k] * 100)).attr('r', 7).attr('fill', 'none').attr('stroke', C.fosforo).attr('stroke-width', 2));
    };
    tiraSel(sel);
  }
  function ficha() {
    const e = RN.est.get(sel), vs = F1.estaciones.map((id) => RN.est.get(id).varianza[0]).sort((a, b) => b - a);
    const pos = vs.indexOf(e.varianza[0]) + 1;
    RN.q('#f1-ficha').innerHTML = `<p class="ceja">Estación elegida</p><h3>${e.nombre}</h3>
      <div class="mini-cifras" style="grid-template-columns:repeat(4,1fr)">
        <div class="a"><b class="num">${RN.pct(e.varianza[0])}</b><span>c1 · lugar ${pos} de ${NE}</span></div>
        <div><b class="num">${RN.pct(e.varianza[1])}</b><span>c2</span></div>
        <div><b class="num">${RN.pct(e.varianza[2])}</b><span>c3</span></div>
        <div><b class="num">${RN.pct(e.varianza[0] + e.varianza[1] + e.varianza[2])}</b><span>acumulado</span></div>
      </div>
      <button class="btn" type="button" id="f1-ver">Ver sus 8 canales en 2023 ↑</button>`;
    RN.q('#f1-ver').addEventListener('click', () => RN.irA('pca', 0));
  }

  /* ------------------------------------------------ selección compartida */
  function llenarSelect(s) {
    if (!s) return;
    const ids = F1.estaciones.slice().sort((a, b) => RN.nombre(a).localeCompare(RN.nombre(b), 'es'));
    s.innerHTML = ids.map((id) => `<option value="${id}" ${id === sel ? 'selected' : ''}>${RN.nombre(id)}</option>`).join('');
    s.onchange = () => seleccionar(s.value);
  }
  function seleccionar(id) {
    if (!RN.est.get(id) || RN.est.get(id).i1 === undefined) return;
    sel = id;
    RN.q('#f1-est').value = id;
    dibujarCanales(); dibujarCargas();
    if (mapaSel) mapaSel(id);
    if (tiraSel) tiraSel(id);
    ficha();
    if (RN.mapaRecorrido) RN.mapaRecorrido.actualizar({ estF1: id }, false);
  }
  RN.f1Seleccionar = seleccionar;

  RN.registrar('pca', {
    init() {
      llenarSelect(RN.q('#f1-est'));
      RN.q('#f1-reducir').addEventListener('click', () => ponerReducido(!reducido));
      ficha(); dibujarCanales(); dibujarCargas(); dibujarMapa(); dibujarTira();
    },
    activar(paso, sub) { if (paso === 'canales') ponerReducido(sub === 1); },
    redibujar() { dibujarCanales(); dibujarCargas(); dibujarMapa(); dibujarTira(); }
  });
})();
