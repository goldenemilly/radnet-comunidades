/* Cierre: respuesta a las dos partes de la pregunta (cifras desde los datos) y vinculación con el temario (tabla 1). */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D;

  function respuestas() {
    const P = D.f4.perfil, cat = D.f5.catalogo;
    const n = (k) => cat.filter((c) => c.categoria === k);
    const marc = cat.filter((c) => c.marcada_con), est = marc.filter((c) => c.tipo === 'estructural'), epi = marc.filter((c) => c.tipo === 'episodio');
    const lista = (a) => a.map((c) => RN.nombre(c.id)).join(', ');
    RN.q('#cierre-respuestas').innerHTML = `
      <div class="respuesta">
        <p class="ceja">Parte 1 · Comunidades</p>
        <h3>${P.length} comunidades regionales y estables</h3>
        <p>Las ${RN.analizadas.length} estaciones forman ${P.length} comunidades (Q = ${RN.num(D.f4.modularidad, 3)}, ARI = ${RN.num(D.f4.ari_medio, 3)} en ${D.f4.n_corridas} semillas) que siguen la geografía y el clima sin recibir coordenadas:</p>
        <ul>${P.map((p) => `<li><span class="chip">${RN.chipCom(p.comunidad, 14)} <b class="num" style="color:var(--tinta)">${p.comunidad}</b></span> ${p.region} · ${p.estaciones} estaciones</li>`).join('')}</ul>
        <p>Las más centrales (PageRank): ${D.f3.tabla.slice(0, 5).map((t) => RN.nombre(t.id)).join(', ')}.</p>
      </div>
      <div class="respuesta n">
        <p class="ceja" style="color:var(--naranja-claro)">Parte 2 · Desvíos sin lluvia</p>
        <h3>${marc.length} estaciones se desvían de forma persistente</h3>
        <p>Con control de lluvia, ${marc.length} estaciones quedan ≥ ${RN.meta.racha_min} ventanas seguidas (≈ 165 días) bajo r<sub>P5</sub> = ${RN.num(D.f5.umbral_con, 3)}:</p>
        <ul>
          <li><b>${est.length} estructurales</b> (&gt; 35 % de ventanas bajo P5): ${lista(est)}.</li>
          <li><b>${epi.length} episodios</b> acotados, por ejemplo ${lista(epi.sort((a, b) => b.racha_con - a.racha_con).slice(0, 4))}.</li>
          <li><b>La lluvia explica poco:</b> de ${cat.filter((c) => c.categoria !== 'Sin desvío').length} estaciones marcadas en alguna variante, ${n('Persiste sin lluvia').length} persisten; ${n('La lluvia lo explica').length} se explican por la lluvia (${lista(n('La lluvia lo explica'))}) y ${n('Aparece al quitar lluvia').length} aparecen solo al quitarla (${lista(n('Aparece al quitar lluvia'))}).</li>
          <li>Las estructurales ocupan los lugares ${est.map((c) => '#' + c.ranking).sort().join(', ')} de ${RN.analizadas.length} en PageRank: <b>las periféricas son las que se desvían</b>.</li>
        </ul>
      </div>`;
  }

  // Tabla 1 del reporte (texto)
  const TEMARIO = [
    ['Unidad 1. Reducción de la dimensionalidad'],
    ['1.1 Valores y vectores propios por el método de potencias', 'Aplicado (F3)', 'Iteración de potencias sobre la matriz de Google para PageRank (91 iteraciones, tol = 10⁻¹⁰).', 'src/vinculos.py'],
    ['1.2 Descomposición en valores singulares', 'Aplicado (F1)', 'Factorización exacta Z = UΣVᵀ de la matriz diaria estandarizada (días × 8 canales) por estación.', 'src/reduccion.py'],
    ['1.3 Análisis de componentes principales', 'Aplicado (F1)', 'Extracción de c1 (69.0 % de varianza media) y filtrado del ruido de los canales altos (R08–R09).', 'src/reduccion.py'],
    ['1.4 Non-negative matrix factorization', 'Evaluado y descartado', 'No centra los datos (absorbe el nivel medio y el ruido alto) y depende de la semilla.', 'Sección 2.1'],
    ['1.5 t-SNE', 'No aplicado', 'Proyección no lineal estocástica para visualizar en 2D; no produce series correlacionables.', '—'],
    ['Unidad 3. Análisis de vínculos'],
    ['3.1 Asignación de relevancia (PageRank)', 'Aplicado (F3)', 'Centralidad global con α = 0.85 para identificar estaciones representativas y periféricas.', 'src/vinculos.py'],
    ['3.2 HITS', 'No aplicado', 'Exige asimetría dirigida hub–autoridad; la red de correlación es simétrica y no dirigida.', '—'],
    ['3.3 Algoritmos de pesado de vínculos', 'Aplicado (F2–F3)', 'Peso de arista = correlación positiva W = máx(0, r) y normalización estocástica por filas.', 'src/grafo.py, src/vinculos.py'],
    ['3.4 Análisis espectral y caminatas aleatorias', 'Aplicado (F3→F4)', 'Distribución estacionaria de la caminata y brecha espectral 1 − |λ2| = 0.0124.', 'src/vinculos.py'],
    ['Unidad 5. Análisis de grafos de redes sociales'],
    ['5.1 Redes sociales como grafos', 'Aplicado (F2)', '127 estaciones como grafo ponderado G = (V, E, W) mediante k-NN (k = 5, simetrizado).', 'src/grafo.py'],
    ['5.2 Agrupamiento en grafos', 'Aplicado (F4)', 'Partición que maximiza la modularidad ponderada de Newman–Girvan (Q = 0.730).', 'src/comunidades.py'],
    ['5.3 Descubrimiento de comunidades', 'Aplicado (F4)', 'Louvain multinivel (30 semillas, γ = 1.0), estabilidad con ARI (0.888).', 'src/comunidades.py'],
    ['5.4 Comunidades traslapadas', 'No aplicado', 'F5 necesita una única comunidad de referencia por estación para la mediana leave-one-out.', 'Trabajo futuro'],
    ['5.5 Similitud entre nodos', 'Aplicado (F2 y F5)', 'Correlación de Pearson sobre anomalías diarias (global en F2; móvil en 192 ventanas de 90 días en F5).', 'src/grafo.py, src/desviacion.py']
  ];
  function temario() {
    RN.q('#cierre-temario').innerHTML = `<table class="tabla"><thead><tr><th>Tema oficial del temario</th><th>Estado / fase</th><th>Rol en el proyecto o motivo de descarte</th><th>Módulo</th></tr></thead><tbody>` +
      TEMARIO.map((f) => (f.length === 1 ? `<tr><td colspan="4" style="color:var(--azul-brillo);font-weight:600;padding-top:.7rem">${f[0]}</td></tr>`
        : `<tr><td style="color:var(--tinta)">${f[0]}</td><td><span class="etq ${f[1].startsWith('Aplicado') ? 'a' : 'g'}">${f[1]}</span></td><td>${f[2]}</td><td class="mono" style="font-size:.72rem">${f[3]}</td></tr>`)).join('') +
      '</tbody></table><p class="fuente" style="margin-top:.5rem">Tabla 1 del reporte. Las unidades 2 (elementos frecuentes) y 4 (sistemas de recomendación) quedan fuera por responder a paradigmas distintos.</p>';
  }

  RN.registrar('cierre', { init() { respuestas(); temario(); } });
})();
