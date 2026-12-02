/* Inicio: pregunta, cifras animadas (calculadas desde los datos) y mapa con destellos decorativos.
   También llena el motivo de separación: las 8 barras R02–R09 (altura = carga media real de cada canal en c1). */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D;

  // Motivo de espectro (todas las secciones)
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
    const { w, h } = RN.medir(cont, 300);
    const svg = RN.svg(cont, w, h, 'Mapa de las 140 estaciones RadNet');
    const g = svg.append('g');
    const m = RN.mapa(g, w, h, 4);
    const ests = D.base.estaciones;
    const capa = g.append('g');
    g.append('g').selectAll('circle').data(ests).join('circle')
      .attr('cx', (e) => m.px(e.x)).attr('cy', (e) => m.py(e.y)).attr('r', 3.2)
      .attr('fill', RN.C.azul).attr('opacity', 0.75);
    if (timer) clearInterval(timer);
    if (RN.reducido) return;
    timer = setInterval(() => {
      if (document.hidden || !RN.q('#inicio .paso').classList.contains('activo')) return;
      const e = ests[Math.floor(Math.random() * ests.length)];
      capa.append('circle').attr('cx', m.px(e.x)).attr('cy', m.py(e.y)).attr('r', 2)
        .attr('fill', 'none').attr('stroke', RN.C.fosforo).attr('stroke-width', 1.5).attr('opacity', 0.9)
        .transition().duration(1100).ease(d3.easeCubicOut).attr('r', 16).attr('opacity', 0).remove();
    }, 140);
  }

  RN.registrar('inicio', {
    init() { cifras(); dibujar(); },
    redibujar: dibujar
  });
})();
