/* F0 · Datos y calidad: mapa de las 140 estaciones (figura 1), tabla de excluidas (tabla 2) y
   cobertura por estación con umbral deslizable (figura 3), recalculado desde calidad.csv. */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D, C = RN.C;
  const ests = D.base.estaciones;
  const N_DIAS = RN.meta.n_dias;
  let umbral = 60;

  function tipEst(e) {
    return `<b>${RN.nombre(e.id)}</b>` + RN.fila('Cobertura', RN.pct(e.cobertura)) + RN.fila('Días válidos', RN.num(e.dias_validos)) +
      RN.fila('Canales vacíos', RN.num(e.pct_vacios, 2) + ' %') + RN.fila('Estado', e.excluida ? 'Excluida (< 60 %)' : 'Analizada');
  }

  function mapa() {
    const cont = RN.q('#f0-mapa');
    if (!cont) return;
    const { w, h } = RN.medir(cont, 320);
    const svg = RN.svg(cont, w, h, 'Mapa de las 140 estaciones: 127 analizadas en azul y 13 excluidas en naranja');
    const g = svg.append('g');
    const m = RN.mapa(g, w, h - 40, 4);
    const orden = ests.slice().sort((a, b) => a.excluida - b.excluida);
    const cruz = d3.symbol().type(d3.symbolCross).size(150)();
    const nodos = g.append('g').selectAll('g').data(orden).join('g').attr('class', 'nodo')
      .attr('transform', (e) => `translate(${m.px(e.x)},${m.py(e.y)})`);
    nodos.filter((e) => !e.excluida).append('circle').attr('r', 5.4).attr('fill', C.azul).attr('stroke', C.fondo).attr('stroke-width', 1.2);
    nodos.filter((e) => e.excluida).append('path').attr('d', cruz).attr('transform', 'rotate(45)').attr('fill', C.naranja).attr('stroke', C.fondo).attr('stroke-width', 1.2);
    nodos.append('circle').attr('class', 'golpe').attr('r', 10);
    nodos.on('pointermove', (ev, e) => RN.tip.show(tipEst(e), ev)).on('pointerleave', RN.tip.hide)
      .on('click', (ev, e) => RN.emit('explorador:abrir', e.id));
    // Etiquetas directas de las excluidas que se mencionan en el texto
    const sj = ests.find((e) => e.id === 'PR_san_juan');
    g.append('text').attr('class', 'anot-n halo').attr('x', m.px(sj.x) - 12).attr('y', m.py(sj.y) - 12).attr('text-anchor', 'end')
      .text(`San Juan, PR · ${RN.pct(sj.cobertura)}`);
    const n1 = ests.filter((e) => !e.excluida).length, n0 = ests.length - n1;
    const ley = svg.append('g').attr('transform', `translate(8,${h - 16})`);
    ley.append('circle').attr('r', 5.4).attr('fill', C.azul);
    ley.append('text').attr('x', 12).attr('y', 4.5).text(`Estaciones que se analizan (${n1})`);
    ley.append('path').attr('d', cruz).attr('transform', 'translate(250,0) rotate(45)').attr('fill', C.naranja);
    ley.append('text').attr('x', 262).attr('y', 4.5).text(`Excluidas por falta de datos (${n0})`);
  }

  function cifras() {
    const filas = ests.reduce((s, e) => s + e.filas, 0), horas = ests.reduce((s, e) => s + e.horas_ventana, 0);
    const neg = ests.reduce((s, e) => s + e.negativos, 0), n1 = ests.filter((e) => !e.excluida).length;
    RN.q('#f0-cifras').innerHTML = [
      ['', RN.num(ests.length), 'estaciones descargadas'], ['a', RN.num(n1), 'se analizan (≥ 60 % de días válidos)'],
      ['', RN.num(filas), 'registros horarios leídos'], ['', RN.num(horas), 'registros dentro de la ventana'],
      ['', `${RN.meta.ventana_inicio.slice(0, 4)}–${RN.meta.ventana_fin.slice(0, 4)}`, `${RN.meta.ventana_inicio} a ${RN.meta.ventana_fin} · ${RN.num(N_DIAS)} días`],
      ['', RN.num(neg), 'valores negativos en los canales gamma']
    ].map(([c, b, s]) => `<div class="${c}"><b class="num">${b}</b><span>${s}</span></div>`).join('');
    const ex = ests.filter((e) => e.excluida).sort((a, b) => a.cobertura - b.cobertura);
    RN.q('#f0-tabla').innerHTML = `<table class="tabla"><thead><tr><th>Estación</th><th class="n">Días válidos</th><th class="n">Cobertura</th><th class="n">Canales vacíos</th></tr></thead><tbody>` +
      ex.map((e) => `<tr data-id="${e.id}"><td>${RN.nombre(e.id)}</td><td class="n">${RN.num(e.dias_validos)}</td><td class="n">${RN.num(e.cobertura * 100, 1)}&nbsp;%</td><td class="n">${RN.num(e.pct_vacios, 2)}&nbsp;%</td></tr>`).join('') + '</tbody></table>';
    RN.q('#f0-tabla').addEventListener('click', (ev) => { const tr = ev.target.closest('tr[data-id]'); if (tr) RN.emit('explorador:abrir', tr.dataset.id); });
    RN.q('#f0-tabla').addEventListener('pointerover', (ev) => { const tr = ev.target.closest('tr[data-id]'); if (tr && RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(tr.dataset.id); });
    RN.q('#f0-tabla').addEventListener('pointerleave', () => { if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); });
  }

  let cob = null;
  function cobertura() {
    const cont = RN.q('#f0-cobertura');
    const { w, h } = RN.medir(cont, 300);
    const mg = { t: 26, r: 16, b: 34, l: 58 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const svg = RN.svg(cont, w, h, 'Barras de cobertura por estación, ordenadas de mayor a menor');
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const datos = ests.slice().sort((a, b) => b.cobertura - a.cobertura);
    const x = d3.scaleBand().domain(datos.map((e) => e.id)).range([0, iw]).paddingInner(0.18);
    const y = d3.scaleLinear().domain([0, 100]).range([ih, 0]);
    RN.ejes(g, x, y, { w: iw, h: ih, axX: d3.axisBottom(x).tickValues([]).tickSizeOuter(0), yFmt: (v) => v + ' %', yLabel: 'Días con datos válidos (%)', xLabel: 'Estaciones, ordenadas por cobertura', xLabelDy: 24 });
    const barras = g.append('g').selectAll('rect').data(datos).join('rect')
      .attr('x', (e) => x(e.id)).attr('width', x.bandwidth()).attr('y', (e) => y(e.cobertura * 100)).attr('height', (e) => ih - y(e.cobertura * 100)).attr('rx', 1.5);
    g.append('g').selectAll('rect').data(datos).join('rect').attr('class', 'golpe')
      .attr('x', (e) => x(e.id)).attr('width', x.step()).attr('y', 0).attr('height', ih)
      .on('pointermove', (ev, e) => { RN.tip.show(tipEst(e).replace('Excluida (< 60 %)', 'Excluida en el análisis (< 60 %)'), ev); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(e.id); })
      .on('pointerleave', () => { RN.tip.hide(); if (RN.mapaRecorrido) RN.mapaRecorrido.resaltarEstacion(null); })
      .on('click', (ev, e) => RN.emit('explorador:abrir', e.id));
    const linea = g.append('line').attr('x1', 0).attr('x2', iw).attr('stroke', C.fosforo).attr('stroke-width', 1.6).attr('stroke-dasharray', '6 4');
    const fondo = () => g.append('rect').attr('fill', C.fondo).attr('opacity', 0.9).attr('rx', 3).attr('pointer-events', 'none');
    const fEtq = fondo(), etq = g.append('text').attr('class', 'anot').attr('x', 8).attr('pointer-events', 'none');
    const fMin = fondo(), etqMin = g.append('text').attr('class', 'anot-a').attr('text-anchor', 'end').attr('pointer-events', 'none');
    cob = { barras, linea, etq, etqMin, fEtq, fMin, x, y, datos };
    actualizar();
  }

  function actualizar() {
    const t = umbral / 100;
    const kept = ests.filter((e) => e.cobertura >= t), excl = ests.length - kept.length;
    if (cob) {
      cob.barras.attr('fill', (e) => (e.cobertura >= t ? C.azul : C.naranja));
      cob.linea.attr('y1', cob.y(umbral)).attr('y2', cob.y(umbral));
      cob.etq.attr('y', cob.y(umbral) - 8).text(`mínimo ${RN.num(umbral, umbral % 1 ? 1 : 0)} %`);
      const peor = kept.reduce((a, b) => (b.cobertura < a.cobertura ? b : a), kept[0]);
      if (peor) cob.etqMin.attr('x', cob.x(peor.id) - 6).attr('y', cob.y(peor.cobertura * 100) - 14).text(`${RN.nombre(peor.id)} · ${RN.pct(peor.cobertura)}`);
      [[cob.etq, cob.fEtq], [cob.etqMin, cob.fMin]].forEach(([t2, f]) => { const b = t2.node().getBBox(); f.attr('x', b.x - 5).attr('y', b.y - 2).attr('width', b.width + 10).attr('height', b.height + 4); });
    }
    const cobs = kept.map((e) => e.cobertura);
    RN.q('#f0-lectura').innerHTML = [
      ['a', RN.num(kept.length), 'se conservan'], ['n', RN.num(excl), 'se excluyen'],
      ['', kept.length ? `${RN.num(Math.min(...cobs) * 100, 1)}–${RN.num(Math.max(...cobs) * 100, 1)} %` : '—', `rango · mediana ${kept.length ? RN.num(RN.mediana(cobs) * 100, 1) + ' %' : '—'}`],
      ['', '≈ ' + RN.num(Math.round(t * N_DIAS)), `días válidos mínimos (${RN.num(umbral, umbral % 1 ? 1 : 0)} % de ${RN.num(N_DIAS)})`]
    ].map(([c, b, s]) => `<div class="${c}"><b class="num">${b}</b><span>${s}</span></div>`).join('');
  }

  RN.registrar('datos', {
    init() {
      mapa(); cifras(); cobertura();
      const sl = RN.q('#f0-umbral');
      sl.addEventListener('input', () => { umbral = +sl.value; actualizar(); if (RN.mapaRecorrido) RN.mapaRecorrido.actualizar({ umbralF0: umbral }, true); });
      RN.q('#f0-reset').addEventListener('click', () => { umbral = 60; sl.value = 60; actualizar(); if (RN.mapaRecorrido) RN.mapaRecorrido.actualizar({ umbralF0: umbral }, false); });
    },
    redibujar() { mapa(); cobertura(); }
  });
})();
