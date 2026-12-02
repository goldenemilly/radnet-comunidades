/* F2 · Del tiempo a la red: comparación de variantes (tabla 5), correlación contra distancia (figura 7),
   grafo k-NN sobre el mapa (figura 8) y sensibilidad a k (tabla 9, figura 17b). */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D, C = RN.C, F2 = D.f2;
  const ESTILO = { 'Serie tal cual': [C.gris, 2, 'circle'], 'Sin ciclo anual': [C.azul, 2.4, 'circle'], 'Anomalías diarias': [C.fosforo, 3.6, 'circle'] };

  function tablaVariantes() {
    const cols = [['variante', 'Variante'], ['corr_cerca (<150 km)', 'r̄ < 150 km'], ['corr_lejos (>2000 km)', 'r̄ > 2,000 km'], ['contraste_espacial', 'Contraste'],
      ['comunidades', 'Com.'], ['modularidad', 'Mod. Q'], ['estabilidad_ARI', 'ARI'], ['coherencia_geografica', 'Coh. geog.']];
    RN.q('#f2-variantes').innerHTML = `<table class="tabla"><thead><tr>${cols.map(([k, t], i) => `<th class="${i ? 'n' : ''}">${t}</th>`).join('')}</tr></thead><tbody>` +
      F2.variantes.map((f) => `<tr class="${f.variante === 'Anomalías diarias' ? 'realce' : ''}">${cols.map(([k], i) => {
        if (!i) return `<td>${f[k]}</td>`;
        const d = k === 'comunidades' ? 0 : 3, cl = f.variante === 'Anomalías diarias' && k === 'contraste_espacial' ? 'n realce' : 'n';
        return `<td class="${cl}">${RN.num(f[k], d)}</td>`;
      }).join('')}</tr>`).join('') + '</tbody></table>';
  }

  function distancia() {
    const cont = RN.q('#f2-distancia');
    const { w, h } = RN.medir(cont, 250);
    const mg = { t: 30, r: w < 620 ? 122 : 145, b: 48, l: 54 }, iw = w - mg.l - mg.r, ih = h - mg.t - mg.b;
    const svg = RN.svg(cont, w, h, 'Correlación media contra distancia para tres variantes de la serie');
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const bins = F2.perfil_distancia.bins, S = F2.perfil_distancia.series;
    const x = d3.scalePoint().domain(bins).range([0, iw]).padding(0.3);
    const todos = Object.values(S).flat();
    const y = d3.scaleLinear().domain([Math.min(-0.05, d3.min(todos)), Math.max(0.6, d3.max(todos))]).nice().range([ih, 0]);
    RN.ejes(g, x, y, { w: iw, h: ih, axX: d3.axisBottom(x).tickFormat((b) => b.replace('> ', '> ')).tickSizeOuter(0), yFmt: RN.fx(1), yLabel: 'Correlación media', xLabel: 'Distancia entre estaciones (km)' });
    g.append('line').attr('x1', 0).attr('x2', iw).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', C.tinta3);
    Object.entries(S).forEach(([nom, vals]) => {
      const [col, lw] = ESTILO[nom];
      g.append('path').attr('d', d3.line().x((d, i) => x(bins[i])).y((d) => y(d))(vals)).attr('fill', 'none').attr('stroke', col).attr('stroke-width', lw);
      g.append('g').selectAll('circle').data(vals).join('circle').attr('cx', (d, i) => x(bins[i])).attr('cy', (d) => y(d)).attr('r', nom === 'Anomalías diarias' ? 6 : 4.5)
        .attr('fill', col).attr('stroke', C.fondo).attr('stroke-width', 1.5)
        .on('pointermove', (ev, d) => { const i = vals.indexOf(d); RN.tip.show(`<b>${nom}</b>` + RN.fila(bins[i] + ' km', RN.num(d, 3)), ev); }).on('pointerleave', RN.tip.hide);
      g.append('text').attr('class', 'halo').attr('x', iw + 10).attr('y', y(vals[vals.length - 1]) + 4).attr('fill', col).style('font-size', '13px').style('font-weight', nom === 'Anomalías diarias' ? 600 : 400).text(nom);
    });
    // separa etiquetas finales si chocan
    const t = g.selectAll('text.halo').nodes().filter((n) => +n.getAttribute('x') === iw + 10).sort((a, b) => a.getAttribute('y') - b.getAttribute('y'));
    for (let i = 1; i < t.length; i++) { const a = +t[i - 1].getAttribute('y'), b = +t[i].getAttribute('y'); if (b - a < 16) t[i].setAttribute('y', a + 16); }
    const an = S['Anomalías diarias'];
    g.append('text').attr('class', 'anot halo').attr('x', x(bins[0]) + 10).attr('y', y(an[0]) - 10).text(`${RN.num(an[0], 3)} a < 150 km`);
    g.append('text').attr('class', 'anot halo').attr('x', x(bins[bins.length - 1])).attr('y', y(an[an.length - 1]) + 24).attr('text-anchor', 'middle').text(RN.num(an[an.length - 1], 3));
    const yc = (y(an[0]) + y(an[an.length - 1])) / 2;
    g.append('text').attr('class', 'anot halo').attr('x', x(bins[2])).attr('y', yc - 30).style('font-size', '14px').style('fill', C.fosforo)
      .text(`contraste espacial = ${RN.num(an[0] - an[an.length - 1], 3)}`);
  }

  /* ------------------------------------------------ grafo sobre el mapa */
  function cifrasGrafo() {
    const n = F2.nodos.length, A = F2.aristas, ady = F2.nodos.map(() => []);
    A.forEach(([a, b]) => { ady[a].push(b); ady[b].push(a); });
    const visto = new Array(n).fill(false); let comp = 0;
    for (let s = 0; s < n; s++) { if (visto[s]) continue; comp++; const pila = [s]; visto[s] = true; while (pila.length) { const u = pila.pop(); ady[u].forEach((v) => { if (!visto[v]) { visto[v] = true; pila.push(v); } }); } }
    return { n, m: A.length, grado: (2 * A.length) / n, peso: RN.media(A.map((a) => a[2])), comp, ady };
  }
  function red() {
    const nodos = F2.nodos.map((id) => RN.est.get(id)), A = F2.aristas;
    const ws = A.map((a) => a[2]), wmin = d3.min(ws), wmax = d3.max(ws);
    const st = cifrasGrafo();
    function vecinos(i) {
      const el = RN.q('#f2-vecinos');
      if (!el) return;
      if (i < 0 || !nodos[i]) {
        el.innerHTML = `<p class="nota" style="margin-top:.6rem">Pasa el cursor sobre cualquier estación en el mapa lateral para ver sus vecinas y correlaciones. El grado medio (${RN.num(st.grado, 2)}) supera 5 porque una arista existe si cualquiera de las dos estaciones elige a la otra.</p>`;
        return;
      }
      const filas = A.filter((a) => a[0] === i || a[1] === i).map((a) => [a[0] === i ? a[1] : a[0], a[2]]).sort((p, q) => q[1] - p[1]);
      el.innerHTML = `<h3 style="margin-top:.6rem">${nodos[i].nombre}</h3><p class="nota">${filas.length} vecinas · fuerza ${RN.num(d3.sum(filas, (f) => f[1]), 3)}</p>
        <table class="tabla"><thead><tr><th>Vecina</th><th class="n">Correlación (peso)</th></tr></thead><tbody>${filas.map(([k, wt]) => `<tr data-id="${nodos[k].id}"><td>${nodos[k].nombre}</td><td class="n">${RN.num(wt, 3)}</td></tr>`).join('')}</tbody></table>`;
    }
    RN.f2Foco = vecinos;
    const elVec = RN.q('#f2-vecinos');
    if (elVec && !elVec.__listener) {
      elVec.__listener = true;
      elVec.addEventListener('click', (ev) => { const tr = ev.target.closest('tr[data-id]'); if (tr) RN.emit('explorador:abrir', tr.dataset.id); });
    }
    RN.q('#f2-cifras').innerHTML = [['', RN.num(st.n), 'nodos (estaciones)'], ['', RN.num(st.m), 'aristas (k = 5, no dirigido)'], ['', RN.num(st.grado, 2), 'grado medio'],
      ['', RN.num(st.peso, 3), 'peso medio de arista'], ['a', RN.num(st.comp), st.comp === 1 ? 'componente conexa' : 'componentes'], ['', `${RN.num(wmin, 2)}–${RN.num(wmax, 2)}`, 'rango de pesos']]
      .map(([c, b, s]) => `<div class="${c}"><b class="num">${b}</b><span>${s}</span></div>`).join('');
    vecinos(-1);
  }

  /* ------------------------------------------------ sensibilidad a k */
  function sensK() {
    const cont = RN.q('#f2-sens');
    const { w, h } = RN.medir(cont, 300);
    const svg = RN.svg(cont, w, h, 'Sensibilidad de la red al número de vecinos k');
    const S = F2.sensibilidad_k, K = RN.meta.k_vecinos;
    const gap = w < 760 ? 34 : 58, wa = (w - gap) * 0.56, wb = w - gap - wa;
    const mg = { t: 40, r: 20, b: 48, l: 56 };
    // izquierda: modularidad y ARI
    const iw = wa - mg.l - mg.r, ih = h - mg.t - mg.b;
    const g = svg.append('g').attr('transform', `translate(${mg.l},${mg.t})`);
    const x = d3.scaleLinear().domain([2, 12]).range([0, iw]);
    const y = d3.scaleLinear().domain([0.6, 1]).range([ih, 0]);
    RN.ejes(g, x, y, { w: iw, h: ih, xTicks: 11, xFmt: RN.fx(0), yFmt: RN.fx(2), xLabel: 'Vecinos por estación (k)', yLabel: 'Modularidad Q y estabilidad ARI (0–1)' });
    g.append('line').attr('x1', x(K)).attr('x2', x(K)).attr('y1', 0).attr('y2', ih).attr('stroke', C.tinta3).attr('stroke-dasharray', '5 4');
    [['modularidad', C.azul, 'Modularidad Q', d3.symbolCircle], ['ARI', C.fosforo, 'Estabilidad (ARI)', d3.symbolSquare]].forEach(([k, col, nom, sim]) => {
      g.append('path').attr('d', d3.line().x((f) => x(f.k)).y((f) => y(f[k]))(S)).attr('fill', 'none').attr('stroke', col).attr('stroke-width', 2.2);
      g.append('g').selectAll('path').data(S).join('path').attr('d', d3.symbol().type(sim).size(60)).attr('transform', (f) => `translate(${x(f.k)},${y(f[k])})`)
        .attr('fill', col).attr('stroke', C.fondo)
        .on('pointermove', (ev, f) => RN.tip.show(`<b>k = ${f.k}</b>` + RN.fila('Aristas', RN.num(f.aristas)) + RN.fila('Componentes', f.componentes) + RN.fila('Comunidades', f.comunidades) + RN.fila('Modularidad', RN.num(f.modularidad, 3)) + RN.fila('ARI', RN.num(f.ARI, 3)), ev))
        .on('pointerleave', RN.tip.hide);
      const ult = S[S.length - 1];
      g.append('text').attr('x', iw + 4).attr('y', y(ult[k]) + (k === 'ARI' ? 24 : 18)).attr('text-anchor', 'end').attr('fill', col).style('font-size', '13px').text(nom);
    });
    const f5 = S.find((f) => f.k === K);
    g.append('text').attr('class', 'anot halo').attr('x', x(K) + 8).attr('y', 14).style('fill', C.fosforo).text(`k = ${K}: mejor compromiso`);
    g.append('text').attr('class', 'anot halo').attr('x', x(K) + 8).attr('y', 32).text(`Q = ${RN.num(f5.modularidad, 3)} · ARI = ${RN.num(f5.ARI, 3)}`);
    // derecha: número de comunidades
    const g2 = svg.append('g').attr('transform', `translate(${wa + gap + 40},${mg.t})`), iw2 = wb - 40 - mg.r;
    const x2 = d3.scaleBand().domain(S.map((f) => f.k)).range([0, iw2]).padding(0.25);
    const y2 = d3.scaleLinear().domain([0, d3.max(S, (f) => f.comunidades) + 1]).range([ih, 0]);
    RN.ejes(g2, x2, y2, { w: iw2, h: ih, axX: d3.axisBottom(x2).tickSizeOuter(0), yFmt: RN.fx(0), yTicks: 6, xLabel: 'Vecinos por estación (k)', yLabel: 'Número de comunidades' });
    g2.append('g').selectAll('rect').data(S).join('rect').attr('x', (f) => x2(f.k)).attr('width', x2.bandwidth()).attr('y', (f) => y2(f.comunidades)).attr('height', (f) => ih - y2(f.comunidades))
      .attr('rx', 2).attr('fill', (f) => (f.k === K ? C.fosforo : C.azulFuerte)).attr('stroke', (f) => (f.k === K ? 'none' : C.azul))
      .on('pointermove', (ev, f) => RN.tip.show(`<b>k = ${f.k}</b>` + RN.fila('Comunidades', f.comunidades) + RN.fila('Componentes conexas', f.componentes) + RN.fila('Aristas', RN.num(f.aristas)), ev))
      .on('pointerleave', RN.tip.hide);
    g2.selectAll('text.v').data(S).join('text').attr('class', 'mono').attr('x', (f) => x2(f.k) + x2.bandwidth() / 2).attr('y', (f) => y2(f.comunidades) - 6).attr('text-anchor', 'middle').style('font-size', '12px').text((f) => f.comunidades);
    const k2 = S.find((f) => f.k === 2);
    g2.append('text').attr('class', 'anot-n halo').attr('x', x2(2)).attr('y', y2(k2.comunidades) - 26).text(`k = 2: ${k2.componentes} componentes, red desconectada`);
  }

  RN.registrar('grafo', {
    init() { tablaVariantes(); distancia(); red(); sensK(); },
    redibujar() { distancia(); red(); sensK(); }
  });
})();
