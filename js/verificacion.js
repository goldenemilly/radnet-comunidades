/* Aserciones de las cifras de referencia. Todo se recalcula desde window.RADNET (data/*.js). */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D, n = RN.num;
  const grupos = [];
  let g = null;
  function grupo(t) { g = { t, filas: [] }; grupos.push(g); }
  function eq(nombre, obtenido, esperado, nota = '') {
    const a = Array.isArray(obtenido) ? obtenido.join(' · ') : String(obtenido), b = Array.isArray(esperado) ? esperado.join(' · ') : String(esperado);
    g.filas.push({ nombre, a, b, ok: a === b, nota });
  }
  const est = D.base.estaciones, an = est.filter((e) => !e.excluida);
  const ests = (ids) => ids.map((id) => RN.nombre(id));

  /* ---------------- F0 */
  grupo('F0 · Datos y calidad');
  eq('Estaciones descargadas', n(est.length), '140');
  eq('Estaciones analizadas', n(an.length), '127');
  eq('Estaciones excluidas', n(est.length - an.length), '13');
  eq('Excluidas = cobertura < 60 %', n(est.filter((e) => e.cobertura < 0.6).length), '13', 'recalculado desde la columna cobertura de calidad.csv');
  eq('Días de la ventana', n(RN.meta.n_dias), '2,982');
  eq('Ventana', `${RN.meta.ventana_inicio} a ${RN.meta.ventana_fin}`, '2018-10-01 a 2026-11-29');
  eq('Umbral en días (60 % de la ventana)', n(Math.round(0.6 * RN.meta.n_dias)), '1,789');
  const cob = an.map((e) => e.cobertura), cmin = an.reduce((a, b) => (b.cobertura < a.cobertura ? b : a));
  eq('Cobertura mínima de las analizadas', `${n(cmin.cobertura * 100, 1)} % (${cmin.ciudad})`, '61.3 % (Navajo Lake)');
  eq('Cobertura máxima', n(Math.max(...cob) * 100, 1) + ' %', '94.7 %');
  eq('Cobertura mediana', n(RN.mediana(cob) * 100, 1) + ' %', '84.1 %');
  eq('Registros horarios leídos', n(est.reduce((s, e) => s + e.filas, 0)), '9,036,987');
  eq('Registros dentro de la ventana', n(est.reduce((s, e) => s + e.horas_ventana, 0)), '8,277,583');
  eq('Valores negativos', n(est.reduce((s, e) => s + e.negativos, 0)), '0');

  /* ---------------- F1 */
  grupo('F1 · PCA');
  const V = D.f1.varianza, mv = [0, 1, 2].map((k) => RN.media(V.map((v) => v[k])) * 100);
  eq('Varianza media c1, c2, c3', mv.map((v) => n(v, 1) + ' %'), ['69.0 %', '20.0 %', '6.3 %']);
  eq('Acumulado c1 + c2 + c3', n(mv[0] + mv[1] + mv[2], 1) + ' %', '95.3 %');
  const c1 = V.map((v, i) => [v[0], D.f1.estaciones[i]]).sort((a, b) => a[0] - b[0]);
  eq('Mínimo de c1', `${n(c1[0][0] * 100, 1)} % (${RN.nombre(c1[0][1])})`, '43.6 % (Miami, FL)');
  eq('Máximo de c1', `${n(c1[c1.length - 1][0] * 100, 1)} % (${RN.nombre(c1[c1.length - 1][1])})`, '92.5 % (Greensboro, NC)');
  const car = RN.meta.canales.map((_, j) => D.f1.cargas.map((c) => c[0][j]));
  eq('Cargas medias de c1 (R02–R09)', car.map((a) => n(RN.media(a), 3)), ['0.312', '0.388', '0.393', '0.402', '0.380', '0.359', '0.234', '0.176']);
  eq('D.e. de las cargas de c1 (tabla 4)', car.map((a) => n(RN.de(a, 1), 3)), ['0.101', '0.082', '0.071', '0.043', '0.069', '0.081', '0.152', '0.140']);

  /* ---------------- F2 */
  grupo('F2 · Grafo');
  const A = D.f2.aristas, N2 = D.f2.nodos.length, ady = D.f2.nodos.map(() => []);
  A.forEach(([a, b]) => { ady[a].push(b); ady[b].push(a); });
  const visto = new Array(N2).fill(false); let comp = 0;
  for (let s = 0; s < N2; s++) { if (visto[s]) continue; comp++; const p = [s]; visto[s] = true; while (p.length) { const u = p.pop(); ady[u].forEach((v) => { if (!visto[v]) { visto[v] = true; p.push(v); } }); } }
  eq('Nodos', n(N2), '127');
  eq('Aristas', n(A.length), '421');
  eq('Grado medio', n((2 * A.length) / N2, 2), '6.63');
  eq('Peso medio', n(RN.media(A.map((a) => a[2])), 3), '0.429');
  eq('Componentes conexas (BFS)', n(comp), '1');
  const pa = D.f2.perfil_distancia.series['Anomalías diarias'];
  eq('Correlación media < 150 km (anomalías)', n(pa[0], 3), '0.542');
  eq('Correlación media > 2,000 km (anomalías)', n(pa[pa.length - 1], 3), '−0.017');
  eq('Contraste espacial (recalculado)', n(pa[0] - pa[pa.length - 1], 3), '0.559');
  eq('Contraste espacial (tabla 5)', n(D.f2.variantes.find((v) => v.variante === 'Anomalías diarias').contraste_espacial, 3), '0.559');
  const k5 = D.f2.sensibilidad_k.find((f) => f.k === 5);
  eq('Tabla 9, k = 5: aristas · comunidades · Q · ARI', [n(k5.aristas), n(k5.comunidades), n(k5.modularidad, 3), n(k5.ARI, 3)], ['421', '7', '0.730', '0.899']);

  /* ---------------- F3 */
  grupo('F3 · PageRank y análisis espectral');
  const T = D.f3.tabla.slice().sort((a, b) => a.ranking - b.ranking), H = D.f3.historial;
  eq('α', n(RN.meta.alfa, 2), '0.85');
  eq('Iteraciones del método de potencias', n(H.length), '91');
  eq('Último cambio < 1e-10 ≤ penúltimo', String(H[H.length - 1] < 1e-10 && H[H.length - 2] >= 1e-10), 'true');
  eq('Brecha espectral 1 − |λ2|', n(D.f3.brecha, 4), '0.0124');
  eq('Cinco mayores |λ|', D.f3.valores_propios.map((v) => n(v, 4)), ['1.0000', '0.9876', '0.9643', '0.9505', '0.9341']);
  eq('1 − |λ2| desde los valores propios', n(1 - D.f3.valores_propios[1], 4), '0.0124');
  eq('Diferencia máxima con networkx', D.f3.dif_networkx.toExponential(2), '1.84e-12');
  const rk = (a) => { const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = []; for (let i = 0; i < o.length;) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; };
  const pr = (a, b) => { const ma = RN.media(a), mb = RN.media(b); let c = 0, va = 0, vb = 0; a.forEach((x, i) => { c += (x - ma) * (b[i] - mb); va += (x - ma) ** 2; vb += (b[i] - mb) ** 2; }); return c / Math.sqrt(va * vb); };
  eq('Spearman PageRank–fuerza (exportado)', n(D.f3.spearman_fuerza, 3), '0.888');
  eq('Spearman PageRank–fuerza (recalculado en el navegador)', n(pr(rk(T.map((t) => t.pagerank)), rk(T.map((t) => t.fuerza))), 3), '0.888');
  eq('Top 5', ests(T.slice(0, 5).map((t) => t.id)), ['Madison, WI', 'San Bernardino County, CA', 'Idaho Falls, ID', 'Toledo, OH', 'Columbia, SC']);
  eq('Bottom 5 (#127 → #123)', T.slice(-5).reverse().map((t) => `#${t.ranking} ${RN.nombre(t.id)}`), ['#127 Yaphank, NY', '#126 Honolulu, HI', '#125 Juneau, AK', '#124 Fairbanks, AK', '#123 Miami, FL']);

  /* ---------------- F4 */
  grupo('F4 · Comunidades');
  const lab = D.f4.etiquetas, tam = d3.range(1, 8).map((c) => Object.values(lab).filter((v) => v === c).length);
  eq('Número de comunidades', n(new Set(Object.values(lab)).size), '7');
  eq('Tamaños', tam.map((t) => n(t)), ['21', '19', '19', '18', '17', '17', '16']);
  eq('Suma de tamaños', n(d3.sum(tam)), '127');
  // Modularidad recalculada en el navegador con las aristas y las etiquetas (pesos a 4 decimales)
  const nodos = D.f2.nodos, k = new Array(N2).fill(0); let m2 = 0;
  A.forEach(([a, b, w]) => { k[a] += w; k[b] += w; m2 += 2 * w; });
  const dentro = {}, tot = {};
  A.forEach(([a, b, w]) => { if (lab[nodos[a]] === lab[nodos[b]]) dentro[lab[nodos[a]]] = (dentro[lab[nodos[a]]] || 0) + 2 * w; });
  nodos.forEach((id, i) => { tot[lab[id]] = (tot[lab[id]] || 0) + k[i]; });
  const Q = Object.keys(tot).reduce((s, c) => s + (dentro[c] || 0) / m2 - (tot[c] / m2) ** 2, 0);
  eq('Modularidad Q (exportada)', n(D.f4.modularidad, 3), '0.730');
  eq('Modularidad Q (recalculada en el navegador)', n(Q, 3), '0.730');
  eq('ARI principal (30 semillas)', n(D.f4.ari_medio, 3), '0.888');
  eq('ARI tabla 11 (γ = 1, 15 semillas)', n(D.f4.sensibilidad_resolucion.find((s) => s.resolucion === 1).ARI, 3), '0.899');
  eq('ARI tabla 5 (anomalías, 20 semillas)', n(D.f2.variantes.find((v) => v.variante === 'Anomalías diarias').estabilidad_ARI, 3), '0.906');
  eq('Coherencia geográfica', n(D.f4.coherencia, 2), '0.50');

  /* ---------------- F5 */
  grupo('F5 · Desvío persistente y lluvia');
  const F5 = D.f5, NW = F5.ventanas.length, NE = F5.estaciones.length;
  eq('Ventanas', `${n(NW)} de ${RN.meta.ventana_dias} días, paso ${RN.meta.paso_dias}`, '192 de 90 días, paso 15');
  const cvS = RN.decI16(F5.cv_sin), cvC = RN.decI16(F5.cv_con);
  eq('rP5 con todos los días (percentil 5 recalculado)', n(RN.cuantil(Array.from(cvS), 5), 3), '0.008');
  eq('rP5 sin lluvia (percentil 5 recalculado)', n(RN.cuantil(Array.from(cvC), 5), 3), '0.016');
  eq('rP5 exportados', [n(F5.umbral_sin, 3), n(F5.umbral_con, 3)], ['0.008', '0.016']);
  function rachas(X, u) {
    return F5.estaciones.map((id, i) => {
      let mejor = 0, run = 0, bajo = 0, val = 0;
      for (let w = 0; w < NW; w++) { const v = X[i * NW + w]; if (isFinite(v)) val++; if (isFinite(v) && v < u) { run++; bajo++; mejor = Math.max(mejor, run); } else run = 0; }
      return { id, mejor, frac: bajo / Math.max(1, val) };
    });
  }
  const rc = rachas(cvC, F5.umbral_con), rs = rachas(cvS, F5.umbral_sin);
  const dc = rc.filter((r) => r.mejor >= RN.meta.racha_min), ds = rs.filter((r) => r.mejor >= RN.meta.racha_min);
  eq('Desvíos persistentes sin lluvia (rachas recalculadas)', n(dc.length), '23');
  eq('Desvíos persistentes con todos los días', n(ds.length), '24');
  eq('Estructurales (> 35 % bajo P5) · episodios', [n(dc.filter((r) => r.frac > 0.35).length), n(dc.filter((r) => r.frac <= 0.35).length)], ['6', '17']);
  eq('Estructurales', ests(dc.filter((r) => r.frac > 0.35).map((r) => r.id)).sort(), ['Anchorage, AK', 'Fairbanks, AK', 'Honolulu, HI', 'Juneau, AK', 'Little Rock, AR', 'Yaphank, NY']);
  const cat = new Map(F5.catalogo.map((c) => [c.id, c]));
  eq('Rachas recalculadas = desviaciones.csv (127 estaciones, ambas variantes)', String(rc.every((r) => r.mejor === cat.get(r.id).racha_con) && rs.every((r) => r.mejor === cat.get(r.id).racha_sin)), 'true');
  const S = new Set(ds.map((r) => r.id)), Cc = new Set(dc.map((r) => r.id));
  const persiste = [...Cc].filter((id) => S.has(id)), explica = [...S].filter((id) => !Cc.has(id)), aparece = [...Cc].filter((id) => !S.has(id));
  eq('Marcadas en alguna variante', n(new Set([...S, ...Cc]).size), '27');
  eq('Persisten · la lluvia lo explica · aparecen sin lluvia · sin desvío', [n(persiste.length), n(explica.length), n(aparece.length), n(NE - new Set([...S, ...Cc]).size)], ['20', '4', '3', '100']);
  eq('La lluvia lo explica', ests(explica).sort(), ['Corpus Christi, TX', 'Corvallis, OR', 'Greensboro, NC', 'Miami, FL']);
  eq('Aparecen al quitar la lluvia', ests(aparece).sort(), ['Hartford, CT', 'Raleigh, NC', 'Virginia Beach, VA']);
  eq('Categorías de desviaciones.csv', ['Persiste sin lluvia', 'La lluvia lo explica', 'Aparece al quitar lluvia', 'Sin desvío'].map((k) => n(F5.catalogo.filter((c) => c.categoria === k).length)), ['20', '4', '3', '100']);
  eq('Días lluviosos por estación (mediana)', n(F5.lluvia_mediana_frac * 100, 0) + ' %', '32 %');

  /* ---------------- Inicio */
  grupo('Inicio · cifras animadas');
  eq('Cuatro cifras', [n(an.length), n(est.reduce((s, e) => s + e.filas, 0)), n(new Set(Object.values(lab)).size), n(F5.catalogo.filter((c) => c.marcada_con).length)], ['127', '9,036,987', '7', '23']);

  /* ---------------- salida */
  const todas = grupos.flatMap((x) => x.filas), malas = todas.filter((f) => !f.ok);
  RN.q('#resumen').innerHTML = `<b style="color:${malas.length ? '#ff6b5a' : '#5ad17a'}">${malas.length ? 'FAIL' : 'PASS'}</b><span>${todas.length - malas.length} de ${todas.length} aserciones correctas</span>`;
  document.title = (malas.length ? 'FAIL' : 'PASS') + ' · ' + document.title;
  RN.q('#salida').innerHTML = grupos.map((x) => `<h2>${x.t}</h2><table class="tabla"><thead><tr><th style="width:4.5rem">Estado</th><th>Cifra</th><th>Obtenido</th><th>Esperado</th></tr></thead><tbody>` +
    x.filas.map((f) => `<tr><td class="${f.ok ? 'PASS' : 'FAIL'}">${f.ok ? 'PASS' : 'FAIL'}</td><td>${f.nombre}${f.nota ? `<br><span class="nota">${f.nota}</span>` : ''}</td><td class="num">${f.a}</td><td class="num">${f.b}</td></tr>`).join('') + '</tbody></table>').join('');
  window.VERIFICACION = { total: todas.length, fallas: malas.map((f) => `${f.nombre}: ${f.a} ≠ ${f.b}`) };
})();
