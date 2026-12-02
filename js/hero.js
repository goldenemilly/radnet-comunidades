/* Inicio: portada con retícula radiactiva, destellos de centelleo gamma y pulsos de lluvia decorativos.
   También llena el motivo seccional: las 8 barras R02–R09 (altura = carga media real de cada canal en c1). */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D, C = RN.C;

  // Motivo de espectro gamma (todas las secciones)
  const cargasMedias = RN.meta.canales.map((_, j) => RN.media(D.f1.cargas.map((c) => c[0][j])));
  const maxC = Math.max(...cargasMedias);
  RN.qa('.espectro .barras').forEach((b) => {
    b.innerHTML = cargasMedias.map((v, j) => `<i style="height:${(100 * v) / maxC}%" title="${RN.meta.canales[j]}: carga media en c1 ${RN.num(v, 3)}"></i>`).join('');
  });

  let timer = null;
  function cifras() {
    const fines = {
      0: RN.analizadas.length,
      1: D.base.estaciones.reduce((s, e) => s + e.filas, 0),
      2: new Set(Object.values(D.f4.etiquetas)).size,
      3: D.f5.catalogo.filter((c) => c.marcada_con).length
    };
    RN.qa('#cifras .cifra b').forEach((b, i) => { b.dataset.fin = fines[i]; RN.contarUp(b, fines[i]); });
    RN.q('#h-q').textContent = RN.num(D.f4.modularidad, 3);
  }

  function dibujar() {
    const cont = RN.q('#hero-mapa');
    const { w, h } = RN.medir(cont, 320);
    const svg = RN.svg(cont, w, h, 'Mapa de las 140 estaciones RadNet con destellos decorativos de radiación y lluvia');

    // Retícula radar sutil de fondo
    const cx = w * 0.52, cy = h * 0.48, rMax = Math.min(w, h) * 0.46;
    const ret = svg.append('g').attr('opacity', 0.22).attr('pointer-events', 'none');
    [0.35, 0.68, 1].forEach((f) => {
      ret.append('circle').attr('cx', cx).attr('cy', cy).attr('r', rMax * f)
        .attr('fill', 'none').attr('stroke', C.fosforo).attr('stroke-width', 0.8).attr('stroke-dasharray', '3 5');
    });
    ret.append('line').attr('x1', cx - rMax * 1.08).attr('x2', cx + rMax * 1.08).attr('y1', cy).attr('y2', cy).attr('stroke', C.fosforo).attr('stroke-width', 0.6);
    ret.append('line').attr('x1', cx).attr('x2', cx).attr('y1', cy - rMax * 1.08).attr('y2', cy + rMax * 1.08).attr('stroke', C.fosforo).attr('stroke-width', 0.6);

    const g = svg.append('g');
    const m = RN.mapa(g, w, h, 6);
    const ests = D.base.estaciones;
    const capa = g.append('g').attr('pointer-events', 'none');

    const nodos = g.append('g').selectAll('circle').data(ests).join('circle')
      .attr('cx', (e) => m.px(e.x)).attr('cy', (e) => m.py(e.y))
      .attr('r', (e) => (e.excluida ? 2.6 : 3.5))
      .attr('fill', (e) => (e.excluida ? C.naranja : C.fosforo))
      .attr('opacity', (e) => (e.excluida ? 0.65 : 0.82));

    nodos.on('pointermove', (ev, e) => RN.tip.show(`<b>${RN.nombre(e.id)}</b>` + RN.fila('Cobertura', RN.pct(e.cobertura)), ev))
      .on('pointerleave', RN.tip.hide)
      .on('click', (ev, e) => RN.emit('explorador:abrir', e.id));

    if (timer) clearInterval(timer);
    if (RN.reducido) return;
    let tick = 0;
    timer = setInterval(() => {
      if (document.hidden || !RN.q('#inicio .paso').classList.contains('activo')) return;
      tick++;
      const e = ests[Math.floor(Math.random() * ests.length)];
      const esLluvia = tick % 4 === 0;
      const col = esLluvia ? C.lluvia : (e.excluida ? C.naranja : C.fosforo);
      capa.append('circle').attr('cx', m.px(e.x)).attr('cy', m.py(e.y)).attr('r', 2.2)
        .attr('fill', 'none').attr('stroke', col).attr('stroke-width', esLluvia ? 1.3 : 1.8).attr('opacity', 0.92)
        .transition().duration(1350).ease(d3.easeCubicOut).attr('r', esLluvia ? 22 : 17).attr('opacity', 0).remove();
    }, 130);
  }

  RN.registrar('inicio', {
    init() { cifras(); dibujar(); },
    redibujar: dibujar
  });
})();
