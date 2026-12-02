/* Explorador de estación (global, tecla E): buscador + ficha con comunidad, PageRank, cobertura,
   varianza de c1 y estatus de desvío. Se abre también al hacer clic en una estación de los mapas. */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D, C = RN.C;
  const panel = RN.q('#explorador');
  const todas = Array.from(RN.est.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  let actual = 'AZ_phoenix', activo = -1;
  const sinAcentos = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  panel.innerHTML = `<button class="btn cerrar" type="button" aria-label="Cerrar explorador">Cerrar · Esc</button>
    <p class="ceja">Explorador de estación</p>
    <label class="ctl">Buscar entre las 140 estaciones (ciudad o estado)
      <input type="search" id="exp-buscar" autocomplete="off" placeholder="p. ej. Honolulu, TX, Madison" role="combobox" aria-expanded="false" aria-controls="exp-sug"></label>
    <ul class="sugerencias" id="exp-sug" role="listbox" hidden></ul>
    <div class="ficha" id="exp-ficha"></div>`;
  const inp = RN.q('#exp-buscar'), sug = RN.q('#exp-sug');

  function filtrar() {
    const q = sinAcentos(inp.value.trim());
    const r = q ? todas.filter((e) => sinAcentos(e.nombre + ' ' + e.id).includes(q)).slice(0, 12) : [];
    activo = r.length ? 0 : -1;
    sug.hidden = !r.length; inp.setAttribute('aria-expanded', r.length > 0);
    sug.innerHTML = r.map((e, i) => `<li role="option" data-id="${e.id}" aria-selected="${i === 0}"><span>${e.nombre}</span><span class="etq ${e.excluida ? 'g' : 'a'}">${e.excluida ? 'excluida' : 'com. ' + e.comunidad}</span></li>`).join('');
  }
  inp.addEventListener('input', filtrar);
  inp.addEventListener('keydown', (ev) => {
    const items = RN.qa('li', sug);
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault(); if (!items.length) return;
      activo = (activo + (ev.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((li, i) => li.setAttribute('aria-selected', i === activo));
    } else if (ev.key === 'Enter' && items[activo]) { mostrar(items[activo].dataset.id); }
  });
  sug.addEventListener('click', (ev) => { const li = ev.target.closest('li'); if (li) mostrar(li.dataset.id); });

  function sparkline(e) {
    if (e.i5 === undefined) return '';
    const X = RN.memo('exp-cv', () => RN.decI16(D.f5.cv_con)), NW = D.f5.ventanas.length, u = D.f5.umbral_con;
    const v = d3.range(NW).map((w) => X[e.i5 * NW + w]);
    const W = 420, H = 70, x = d3.scaleLinear().domain([0, NW - 1]).range([0, W]), y = d3.scaleLinear().domain([-0.4, 1]).range([H, 0]);
    const d = d3.line().defined(isFinite).x((p, k) => x(k)).y((p) => y(p))(v);
    const bajo = v.map((p, k) => (isFinite(p) && p < u ? `<circle cx="${x(k).toFixed(1)}" cy="${y(p).toFixed(1)}" r="2" fill="${C.naranja}"/>` : '')).join('');
    return `<p class="nota" style="margin-top:.7rem">Correlación con su comunidad por ventana, sin días de lluvia (2019–2026); línea punteada: umbral P5 = ${RN.num(u, 3)}</p>
      <svg viewBox="-2 -2 ${W + 4} ${H + 4}" width="100%" role="img" aria-label="Correlación por ventana de ${e.nombre}"><line x1="0" x2="${W}" y1="${y(u)}" y2="${y(u)}" stroke="${C.naranja}" stroke-dasharray="4 3"/><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="${C.linea}"/><path d="${d}" fill="none" stroke="${C.azul}" stroke-width="1.4"/>${bajo}</svg>`;
  }

  function mostrar(id) {
    const e = RN.est.get(id); if (!e) return;
    actual = id; sug.hidden = true; inp.value = ''; inp.setAttribute('aria-expanded', 'false');
    let html = `<h3>${e.nombre}</h3><p class="nota">${e.excluida ? '<span class="etq n">excluida del análisis</span>' : '<span class="etq a">analizada</span>'} · ${RN.num(e.lat, 3)}°, ${RN.num(e.lon, 3)}° (centro de la ciudad)</p><dl style="margin-top:.8rem">`;
    html += `<dt>Cobertura</dt><dd>${RN.pct(e.cobertura)} · ${RN.num(e.dias_validos)} de ${RN.num(RN.meta.n_dias)} días</dd>`;
    html += `<dt>Registros horarios</dt><dd>${RN.num(e.filas)} leídos · ${RN.num(e.horas_ventana)} en la ventana</dd>`;
    if (!e.excluida) {
      const P = D.f4.perfil.find((p) => p.comunidad === e.comunidad);
      html += `<dt>Comunidad</dt><dd class="txt"><span class="chip">${RN.chipCom(e.comunidad, 15)} <b class="num">${e.comunidad}</b> · ${P.region}</span></dd>`;
      html += `<dt>PageRank</dt><dd>${RN.num(e.pagerank * 100, 2)} % · lugar #${e.ranking} de ${RN.analizadas.length}</dd>`;
      html += `<dt>Fuerza del nodo</dt><dd>${RN.num(e.fuerza, 3)}</dd>`;
      html += `<dt>Varianza en c1</dt><dd>${RN.pct(e.varianza[0])} (c2 ${RN.pct(e.varianza[1])}, c3 ${RN.pct(e.varianza[2])})</dd>`;
      const c = e.desvio;
      const est = c.categoria === 'Sin desvío' ? 'Sin desvío persistente' : `${c.categoria}${c.tipo ? ' · ' + c.tipo : ''}`;
      html += `<dt>Estatus de desvío</dt><dd class="txt" style="color:${c.categoria === 'Sin desvío' ? C.tinta : c.categoria === 'La lluvia lo explica' ? C.azulBrillo : C.naranjaClaro}">${est}</dd>`;
      html += `<dt>Racha máxima</dt><dd>${c.racha_sin} ventanas con todos los días · ${c.racha_con} sin lluvia</dd>`;
      html += `<dt>Bajo P5 (sin lluvia)</dt><dd>${RN.pct(c.fraccion_con)} de sus ventanas</dd>`;
      html += '</dl>' + sparkline(e);
      html += `<div class="controles" style="margin-top:.9rem"><button class="btn" type="button" data-ir="desvio">Ver su serie en F5</button><button class="btn" type="button" data-ir="pca">Ver sus canales en F1</button></div>`;
    } else {
      html += `<dt>Canales vacíos</dt><dd>${RN.num(e.pct_vacios, 2)} %</dd></dl><p class="nota" style="margin-top:.6rem">Tiene menos del 60 % de días válidos, así que no entra al grafo ni a las comunidades.</p>`;
    }
    RN.q('#exp-ficha').innerHTML = html;
  }
  RN.q('#exp-ficha').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-ir]'); if (!b) return;
    if (b.dataset.ir === 'desvio') { RN.iniciar('desvio'); RN.f5Seleccionar(actual, true); }
    if (b.dataset.ir === 'pca') { RN.iniciar('pca'); RN.f1Seleccionar(actual); RN.irA('pca', 0); }
    cerrar();
  });

  function abrir(id) { if (id) mostrar(id); panel.classList.add('abierto'); panel.setAttribute('aria-hidden', 'false'); RN.q('#btn-explorador').setAttribute('aria-pressed', 'true'); setTimeout(() => inp.focus(), 50); }
  function cerrar() { panel.classList.remove('abierto'); panel.setAttribute('aria-hidden', 'true'); RN.q('#btn-explorador').setAttribute('aria-pressed', 'false'); }
  RN.on('explorador:abrir', abrir);
  RN.on('explorador:cerrar', cerrar);
  RN.on('explorador:alternar', () => (panel.classList.contains('abierto') ? cerrar() : abrir()));
  panel.querySelector('.cerrar').addEventListener('click', cerrar);
  mostrar(actual);
})();
