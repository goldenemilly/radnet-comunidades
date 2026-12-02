/* Navegación: índice por hash (#/seccion o #/seccion/paso), barra de progreso, scrollytelling con
   IntersectionObserver (inicializa cada sección al acercarse y activa el paso visible) y modo presentación:
   ← → y RePág/AvPág saltan entre pasos (y sub-pasos), F pantalla completa, N notas del orador, E explorador. */
(function () {
  'use strict';
  const RN = window.RN;
  const secciones = RN.qa('.seccion');
  const pasos = RN.qa('.paso');
  pasos.forEach((p, i) => { p.dataset.i = i; p.dataset.seccion = p.closest('.seccion').dataset.id; p.dataset.sub = p.dataset.sub || '0'; });
  const iniciadas = new Set();
  let actual = pasos[0];

  /* ---------------- riel lateral seccional */
  const ind = RN.q('#indice');
  ind.innerHTML = secciones.map((s) => `<li><a href="#/${s.dataset.id}" data-id="${s.dataset.id}" title="${(s.dataset.fase ? s.dataset.fase + ' · ' : '') + s.dataset.corto}"><b>${s.dataset.fase || '•'}</b><span>${s.dataset.corto}</span></a></li>`).join('');

  /* ---------------- inicialización perezosa de cada sección */
  function iniciar(id) {
    if (iniciadas.has(id)) return;
    iniciadas.add(id);
    const m = RN.secciones[id];
    if (m && m.init) {
      try { m.init(); } catch (e) { console.error('Error al iniciar', id, e); throw e; }
    }
  }
  const ioSec = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) iniciar(e.target.dataset.id); }), { rootMargin: '120% 0px 120% 0px' });
  secciones.forEach((s) => ioSec.observe(s));

  /* ---------------- paso activo (el que cruza la línea a 40 % de la ventana) */
  function activar(p) {
    if (p === actual && p.classList.contains('activo')) return;
    if (actual) actual.classList.remove('activo');
    actual = p; p.classList.add('activo');
    const id = p.dataset.seccion;
    iniciar(id);
    RN.qa('#indice a').forEach((a) => a.setAttribute('aria-current', a.dataset.id === id ? 'true' : 'false'));
    const enSec = pasos.filter((q) => q.dataset.seccion === id), k = enSec.indexOf(p);
    RN.q('#paso-ind').textContent = `${p.closest('.seccion').dataset.corto} · ${k + 1}/${enSec.length}`;
    const h = `#/${id}` + (k > 0 ? `/${k + 1}` : '');
    if (location.hash !== h) history.replaceState(null, '', h);
    const m = RN.secciones[id];
    if (m && m.activar) m.activar(p.dataset.paso, +p.dataset.sub);
    if (RN.mapaRecorrido && RN.mapaRecorrido.esSeccionMapa(id)) {
      RN.mapaRecorrido.irEscena(id, p.dataset.paso, +p.dataset.sub);
    }
    actualizarNotas();
  }
  const ioPaso = new IntersectionObserver((ents) => {
    ents.forEach((e) => { if (e.isIntersecting) activar(e.target); });
  }, { rootMargin: '-40% 0px -59% 0px' });
  pasos.forEach((p) => ioPaso.observe(p));

  /* ---------------- progreso */
  const barra = RN.q('#progreso i');
  function progreso() {
    const max = document.documentElement.scrollHeight - innerHeight;
    barra.style.width = (max > 0 ? (100 * scrollY) / max : 0) + '%';
  }
  addEventListener('scroll', progreso, { passive: true });

  /* ---------------- ir a un paso */
  function ir(p, suave = true) {
    if (!p) return;
    iniciar(p.dataset.seccion);
    if (RN.mapaRecorrido && RN.mapaRecorrido.esSeccionMapa(p.dataset.seccion)) {
      RN.mapaRecorrido.irEscena(p.dataset.seccion, p.dataset.paso, +p.dataset.sub);
    }
    const padTop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--barra')) || 22;
    const y = Math.max(0, p.getBoundingClientRect().top + scrollY - padTop);
    window.scrollTo({ top: y, behavior: suave && !RN.reducido ? 'smooth' : 'auto' });
  }
  RN.irA = function (seccion, k = 0) {
    const enSec = pasos.filter((q) => q.dataset.seccion === seccion);
    ir(enSec[Math.min(k, enSec.length - 1)]);
  };
  function subpaso(p, delta) {
    const n = +(p.dataset.subpasos || 1), s = +p.dataset.sub, nuevo = s + delta;
    if (nuevo < 0 || nuevo >= n) return false;
    p.dataset.sub = nuevo;
    const m = RN.secciones[p.dataset.seccion];
    if (m && m.activar) m.activar(p.dataset.paso, nuevo);
    if (RN.mapaRecorrido && RN.mapaRecorrido.esSeccionMapa(p.dataset.seccion)) {
      RN.mapaRecorrido.irEscena(p.dataset.seccion, p.dataset.paso, nuevo);
    }
    return true;
  }
  RN.subpaso = (p, valor) => { p.dataset.sub = valor; };
  function siguiente() { if (!subpaso(actual, 1)) ir(pasos[+actual.dataset.i + 1]); }
  function anterior() { if (!subpaso(actual, -1)) ir(pasos[+actual.dataset.i - 1]); }

  /* ---------------- hash */
  function desdeHash(suave) {
    const m = location.hash.match(/^#\/([\w-]+)(?:\/(\d+))?/);
    if (!m) return;
    const enSec = pasos.filter((q) => q.dataset.seccion === m[1]);
    if (!enSec.length) return;
    // Inicializa todo lo anterior para que las alturas estén estables antes de saltar
    secciones.slice(0, secciones.findIndex((s) => s.dataset.id === m[1]) + 1).forEach((s) => iniciar(s.dataset.id));
    ir(enSec[Math.min((+m[2] || 1) - 1, enSec.length - 1)], suave);
  }
  addEventListener('hashchange', () => desdeHash(true));
  ind.addEventListener('click', (e) => {
    const a = e.target.closest('a'); if (!a) return;
    e.preventDefault(); history.replaceState(null, '', a.getAttribute('href')); desdeHash(true);
  });

  /* ---------------- notas del orador */
  const notas = RN.q('#notas');
  function actualizarNotas() {
    if (!notas.classList.contains('on') || !actual) return;
    const sec = actual.closest('.seccion'), g = RN.q('.guion', sec);
    notas.innerHTML = `<span class="ceja">Notas del orador · ${sec.dataset.corto}</span>${g ? g.innerHTML : 'Sin notas.'}`;
  }
  function alternarNotas() { notas.classList.toggle('on'); RN.q('#btn-notas').setAttribute('aria-pressed', notas.classList.contains('on')); actualizarNotas(); }
  function pantalla() {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
  }
  RN.q('#btn-notas').addEventListener('click', alternarNotas);
  RN.q('#btn-pantalla').addEventListener('click', pantalla);
  RN.q('#btn-explorador').addEventListener('click', () => RN.emit('explorador:alternar'));

  /* ---------------- teclado */
  addEventListener('keydown', (e) => {
    const t = e.target, escribiendo = t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (e.key === 'Escape') { RN.emit('explorador:cerrar'); notas.classList.remove('on'); RN.q('#btn-notas').setAttribute('aria-pressed', 'false'); return; }
    if (escribiendo || e.altKey || e.ctrlKey || e.metaKey) return;
    switch (e.key) {
      case 'ArrowRight': case 'PageDown': e.preventDefault(); siguiente(); break;
      case 'ArrowLeft': case 'PageUp': e.preventDefault(); anterior(); break;
      case 'Home': e.preventDefault(); ir(pasos[0]); break;
      case 'End': e.preventDefault(); ir(pasos[pasos.length - 1]); break;
      case 'f': case 'F': e.preventDefault(); pantalla(); break;
      case 'n': case 'N': e.preventDefault(); alternarNotas(); break;
      case 'e': case 'E': e.preventDefault(); RN.emit('explorador:alternar'); break;
      default:
    }
  });

  /* ---------------- redimensionar */
  addEventListener('resize', RN.debounce(() => {
    iniciadas.forEach((id) => { const m = RN.secciones[id]; if (m && m.redibujar) m.redibujar(); });
  }, 200));

  /* ---------------- arranque */
  RN.iniciar = iniciar;
  document.fonts && document.fonts.ready.then(() => { progreso(); });
  if (location.hash) requestAnimationFrame(() => desdeHash(false));
  else iniciar(secciones[0].dataset.id);
  progreso();
})();
