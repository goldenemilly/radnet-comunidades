/* Mapa lateral persistente (inspirado en MapaLienzo.jsx + escenas.jsx de energia_datosmasivos/web):
   Un único lienzo Canvas 2D de alta densidad acompaña las fases F0–F5 con estética de observatorio
   gamma (☢ retícula + pulsos de centelleo) y lavado atmosférico por lluvia (🌧 trazos de precipitación en F5).
   Al cambiar de pestaña, de slide o de control, las 140 estaciones interpolan suavemente posición (x, y),
   radio, color RGB, opacidad, forma/marca y capas (contorno, 421 aristas k-NN y cortina de lluvia). */
(function () {
  'use strict';
  const RN = window.RN, D = RN.D, C = RN.C;
  const ests = D.base.estaciones; // 140 estaciones
  const N = ests.length;
  const idxEst = new Map(ests.map((e, i) => [e.id, i]));
  const M = D.base.mapa;
  const [X0, X1] = M.xlim, [Y0, Y1] = M.ylim;
  const trazosEstados = M.estados.map((s) => new Path2D(s.d));

  // Índices del grafo F2 (127 estaciones analizadas) mapeados al arreglo global de 140 estaciones
  const F1 = D.f1, F2 = D.f2, F3 = D.f3, F4 = D.f4, F5 = D.f5;
  const gToEst = F2.nodos.map((id) => idxEst.get(id));
  const estToG = new Map(F2.nodos.map((id, gi) => [idxEst.get(id), gi]));
  const aristas = F2.aristas.map(([a, b, w]) => [gToEst[a], gToEst[b], w]);
  const wMin = d3.min(aristas, (a) => a[2]), wMax = d3.max(aristas, (a) => a[2]);
  const ady = Array.from({ length: N }, () => []);
  aristas.forEach(([u, v, w], k) => { ady[u].push([v, w, k]); ady[v].push([u, w, k]); });

  // Métricas precalculadas para escenas
  const T3 = F3.tabla.slice().sort((a, b) => a.ranking - b.ranking);
  const TOP5 = new Set(T3.slice(0, 5).map((t) => t.id));
  const BOT5 = new Set(T3.slice(-5).map((t) => t.id));
  const prMax = d3.max(T3, (t) => t.pagerank);
  const rPR = d3.scaleSqrt().domain([0, prMax]).range([0, 14.5]);

  // 4 estaciones con mayor discrepancia entre ranking de PageRank y fuerza (paso F3 fuerza)
  function rangos(a) {
    const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = new Array(a.length);
    for (let i = 0; i < o.length;) {
      let j = i;
      while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++;
      const m = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[o[k][1]] = m;
      i = j + 1;
    }
    return r;
  }
  const rf3 = rangos(T3.map((t) => t.fuerza)), rp3 = rangos(T3.map((t) => t.pagerank));
  const DIF4 = new Set(
    T3.map((t, i) => [Math.abs(rf3[i] - rp3[i]), t.id]).sort((a, b) => b[0] - a[0]).slice(0, 4).map((d) => d[1])
  );

  // Extremos de varianza en c1 (F1) con rampa radioluminiscente esmeralda → lima gamma
  const varsC1 = F1.estaciones.map((id) => RN.est.get(id).varianza[0]);
  const idVarMin = F1.estaciones[varsC1.indexOf(Math.min(...varsC1))];
  const idVarMax = F1.estaciones[varsC1.indexOf(Math.max(...varsC1))];
  const escVar = d3.scaleLinear().domain([40, 66, 92]).range(['#13382e', '#2ec484', '#a8ff3e']).clamp(true);

  // Catálogo F5 y estaciones explicadas por lluvia
  const catF5 = new Map(F5.catalogo.map((c) => [c.id, c]));
  const idsLluviaExplica = F5.catalogo.filter((c) => c.categoria === 'La lluvia lo explica').map((c) => idxEst.get(c.id));
  const regionCom = (c) => (F4.perfil.find((p) => p.comunidad === c) || {}).region || '';

  // Gotas deterministas para la capa atmosférica de lluvia en F5
  const GOTAS = Array.from({ length: 85 }, (_, k) => ({
    u: ((k * 0.6180339887) % 1),
    v: ((k * 0.3819660113 + 0.17) % 1),
    vel: 0.32 + (k % 7) * 0.06,
    largo: 9 + (k % 5) * 3
  }));

  // Posiciones del grafo de fuerzas (modo Red en F4): 7 constelaciones modulares puras sin mapa geográfico
  let posGrafo = null;
  function obtenerPosGrafo() {
    if (posGrafo) return posGrafo;
    const cxW = (X0 + X1) / 2, cyW = (Y0 + Y1) / 2;
    const rx = (X1 - X0) * 0.31, ry = (Y1 - Y0) * 0.30;
    // Ordenar los 7 atractores por ángulo medio para minimizar cruces entre comunidades vecinas
    const comAng = d3.range(1, 8).map((c) => {
      const ms = F2.nodos.map((id) => RN.est.get(id)).filter((e) => e.comunidad === c);
      const mx = RN.media(ms.map((e) => e.x)) - cxW, my = RN.media(ms.map((e) => e.y)) - cyW;
      return { c, ang: Math.atan2(my, mx) };
    }).sort((a, b) => a.ang - b.ang);
    const centroCom = new Map();
    comAng.forEach((o, k) => {
      const th = -Math.PI * 0.85 + (k / 7) * Math.PI * 2;
      centroCom.set(o.c, [cxW + rx * Math.cos(th), cyW + ry * Math.sin(th)]);
    });

    const nodosSim = F2.nodos.map((id, gi) => {
      const e = RN.est.get(id), [tx, ty] = centroCom.get(e.comunidad);
      const jit = ((gi * 0.6180339) % 1) * Math.PI * 2;
      return { id, c: e.comunidad, x: tx + Math.cos(jit) * 0.04, y: ty + Math.sin(jit) * 0.04, tx, ty };
    });
    const linksSim = F2.aristas.map(([source, target, w]) => {
      const misma = nodosSim[source].c === nodosSim[target].c;
      return { source, target, w, misma };
    });
    const sim = d3.forceSimulation(nodosSim)
      .force('link', d3.forceLink(linksSim)
        .distance((l) => (l.misma ? 0.048 : 0.19) * (1.15 - 0.35 * ((l.w - wMin) / (wMax - wMin + 1e-6))))
        .strength((l) => (l.misma ? 0.68 : 0.09)))
      .force('charge', d3.forceManyBody().strength(-0.0014))
      .force('clusterX', d3.forceX((d) => d.tx).strength(0.28))
      .force('clusterY', d3.forceY((d) => d.ty).strength(0.28))
      .force('collide', d3.forceCollide(0.023))
      .stop();
    for (let i = 0; i < 300; i++) sim.tick();

    const xs = nodosSim.map((d) => d.x), ys = nodosSim.map((d) => d.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const padX = 0.09, padY = 0.09;
    const gx = new Float32Array(N), gy = new Float32Array(N);
    ests.forEach((e, i) => { gx[i] = e.x; gy[i] = e.y; });
    nodosSim.forEach((d, gi) => {
      const i = gToEst[gi];
      gx[i] = X0 + padX + ((d.x - minX) / (maxX - minX || 1)) * (X1 - X0 - 2 * padX);
      gy[i] = Y0 + padY + ((d.y - minY) / (maxY - minY || 1)) * (Y1 - Y0 - 2 * padY);
    });
    // Centroides de etiqueta por comunidad en el espacio del grafo
    const etiquetasRed = d3.range(1, 8).map((c) => {
      const idxs = F2.nodos.map((id) => idxEst.get(id)).filter((i) => RN.est.get(ests[i].id).comunidad === c);
      return {
        c,
        x: RN.media(idxs.map((i) => gx[i])),
        y: Math.max(...idxs.map((i) => gy[i])) + 0.032,
        texto: `C${c} · ${regionCom(c).split(' y ')[0]}`
      };
    });
    posGrafo = { gx, gy, etiquetasRed };
    return posGrafo;
  }

  const cacheRGB = new Map();
  function rgb(hex) {
    if (cacheRGB.has(hex)) return cacheRGB.get(hex);
    const c = d3.rgb(hex);
    const arr = [c.r, c.g, c.b];
    cacheRGB.set(hex, arr);
    return arr;
  }

  // Estado reactivo compartido con las secciones F0–F5
  const params = {
    seccion: 'datos',
    paso: 'mapa',
    sub: 0,
    modoRed: false,
    umbralF0: 60,
    estF1: 'AZ_phoenix',
    reducidoF1: false,
    ordenF3: 'pr-desc',
    comsF4: new Set([1, 2, 3, 4, 5, 6, 7]),
    varianteF5: 'con',    // 'con' = sin días de lluvia, 'sin' = todos los días (con lluvia)
    estF5: 'SD_rapid_city',
    catF5: null,
    focoNodo: -1,
    focoPar: null
  };

  function estadoBase(usarRed = false) {
    const pg = usarRed ? obtenerPosGrafo() : null;
    const x = new Float32Array(N), y = new Float32Array(N);
    const r = new Float32Array(N), a = new Float32Array(N);
    const color = new Float32Array(3 * N);
    const anillo = new Float32Array(N), anilloColor = new Float32Array(3 * N);
    const cruz = new Float32Array(N), forma = new Int8Array(N);
    const cAz = rgb(C.azul), cNa = rgb(C.naranja);
    for (let i = 0; i < N; i++) {
      const e = ests[i];
      x[i] = usarRed ? pg.gx[i] : e.x;
      y[i] = usarRed ? pg.gy[i] : e.y;
      r[i] = e.excluida ? 0 : 5.2;
      a[i] = e.excluida ? 0 : 0.9;
      color[3 * i] = cAz[0]; color[3 * i + 1] = cAz[1]; color[3 * i + 2] = cAz[2];
      anillo[i] = 0;
      anilloColor[3 * i] = cNa[0]; anilloColor[3 * i + 1] = cNa[1]; anilloColor[3 * i + 2] = cNa[2];
      cruz[i] = 0;
      forma[i] = 0;
    }
    return {
      x, y, r, a, color, anillo, anilloColor, cruz, forma,
      capas: { contorno: usarRed ? 0 : 1, aristas: 0, aristasIntra: 0, lluvia: 0, etqRed: usarRed ? 1 : 0 },
      emisoresPulso: [],
      anotaciones: [],
      etiqueta: '',
      leyendaHTML: '',
      estSeleccionada: -1
    };
  }

  function pintar(e, i, col) {
    e.color[3 * i] = col[0]; e.color[3 * i + 1] = col[1]; e.color[3 * i + 2] = col[2];
  }
  function pintarAnillo(e, i, col, fuerza = 1) {
    e.anillo[i] = fuerza;
    e.anilloColor[3 * i] = col[0]; e.anilloColor[3 * i + 1] = col[1]; e.anilloColor[3 * i + 2] = col[2];
  }

  function construirEscena() {
    const s = params.seccion, p = params.paso;
    const cAz = rgb(C.azul), cAzBr = rgb(C.azulBrillo), cNa = rgb(C.naranja), cNaCl = rgb(C.naranjaClaro),
          cRad = rgb(C.fosforo), cLl = rgb(C.lluvia), cGr = rgb('#385249');

    /* ============================================================ F0 · DATOS */
    if (s === 'datos') {
      const e = estadoBase(false);
      const t = p === 'cobertura' ? params.umbralF0 / 100 : 0.6;
      let nCon = 0, peor = null;
      ests.forEach((st, i) => {
        const ok = p === 'cobertura' ? st.cobertura >= t : !st.excluida;
        if (ok) {
          nCon++;
          e.r[i] = p === 'cobertura' ? 3.6 + 3.4 * st.cobertura : 5.2;
          e.a[i] = 0.92;
          pintar(e, i, cRad);
          e.cruz[i] = 0;
          if (!peor || st.cobertura < peor.cobertura) peor = st;
        } else {
          e.r[i] = 5.5;
          e.a[i] = 0.95;
          pintar(e, i, cNa);
          e.cruz[i] = 1;
        }
      });
      e.emisoresPulso = ests.map((st, i) => (!st.excluida ? i : -1)).filter((i) => i >= 0);
      if (p === 'cobertura') {
        if (peor) {
          const ip = idxEst.get(peor.id);
          pintarAnillo(e, ip, cAz, 1);
          e.anotaciones.push({ i: ip, texto: `mín. · ${RN.nombre(peor.id)} (${RN.pct(peor.cobertura)})`, color: C.azulBrillo, dx: 10, dy: -10 });
        }
        e.etiqueta = `☢ F0 · Umbral ≥ ${RN.num(params.umbralF0, params.umbralF0 % 1 ? 1 : 0)} % → ${nCon} activos, ${N - nCon} excluidos`;
      } else {
        const sj = idxEst.get('PR_san_juan');
        if (sj !== undefined) e.anotaciones.push({ i: sj, texto: `San Juan, PR · ${RN.pct(ests[sj].cobertura)}`, color: C.naranjaClaro, dx: -10, dy: -10, anchor: 'end' });
        e.etiqueta = `☢ F0 · Monitores gamma · ${nCon} analizados y ${N - nCon} sin cobertura suficiente`;
      }
      e.leyendaHTML = `<span class="lm-it"><i class="lm-dot" style="background:${C.fosforo}"></i>Monitores activos (${nCon})</span>` +
        `<span class="lm-it"><i class="lm-x" style="color:${C.naranja}">×</i>Excluidos (${N - nCon})</span>`;
      return e;
    }

    /* ============================================================ F1 · PCA */
    if (s === 'pca') {
      const e = estadoBase(false);
      const mostrarVar = p !== 'canales' || params.reducidoF1 || params.sub === 1;
      ests.forEach((st, i) => {
        if (st.excluida) return;
        const full = RN.est.get(st.id);
        const v1 = full.varianza[0] * 100;
        if (mostrarVar) {
          pintar(e, i, rgb(escVar(v1)));
          e.r[i] = 3.8 + 4.5 * ((v1 - 40) / 52);
          e.a[i] = 0.94;
        } else {
          pintar(e, i, cAz);
          e.r[i] = 4.9;
          e.a[i] = 0.85;
        }
      });
      const iSel = idxEst.get(params.estF1);
      if (iSel !== undefined) {
        e.estSeleccionada = iSel;
        e.emisoresPulso = [iSel];
        pintarAnillo(e, iSel, cRad, 1);
        const stSel = RN.est.get(params.estF1);
        e.anotaciones.push({ i: iSel, texto: `☢ ${stSel.nombre} · c1 ${RN.pct(stSel.varianza[0])}`, color: C.fosforo, dx: 11, dy: -10 });
      }
      if (p === 'varianza') {
        const iMin = idxEst.get(idVarMin), iMax = idxEst.get(idVarMax);
        e.emisoresPulso = [iMax, iSel].filter((x) => x !== undefined);
        if (iMin !== iSel) e.anotaciones.push({ i: iMin, texto: `mín · ${RN.nombre(idVarMin)} ${RN.pct(RN.est.get(idVarMin).varianza[0])}`, color: C.naranjaClaro, dx: -10, dy: 14, anchor: 'end' });
        if (iMax !== iSel) e.anotaciones.push({ i: iMax, texto: `máx · ${RN.nombre(idVarMax)} ${RN.pct(RN.est.get(idVarMax).varianza[0])}`, color: C.fosforo, dx: 10, dy: -10 });
      }
      e.etiqueta = mostrarVar
        ? `γ F1 · Varianza explicada por c1 (media 69.0 %) · clic para cambiar monitor`
        : `γ F1 · 8 canales de energía gamma (R02–R09) · clic para inspeccionar estación`;
      e.leyendaHTML = mostrarVar
        ? `<span class="lm-grad"><span>40 %</span><i style="background:linear-gradient(90deg,#13382e,#2ec484,#a8ff3e)"></i><span>92 % var. c1</span></span>`
        : `<span class="lm-it"><i class="lm-dot" style="background:${C.azul}"></i>8 canales γ</span><span class="lm-it"><i class="lm-ring" style="border-color:${C.fosforo}"></i>Monitor seleccionado</span>`;
      return e;
    }

    /* ============================================================ F2 · GRAFO */
    if (s === 'grafo') {
      const e = estadoBase(false);
      if (p === 'variantes') {
        e.capas.aristas = 0.18;
        ests.forEach((st, i) => {
          if (st.excluida) return;
          e.r[i] = 4.8;
          e.a[i] = 0.88;
          pintar(e, i, cRad);
        });
        e.etiqueta = '◈ F2 · Anomalías diarias de radiación: contraste espacial = 0.559';
        e.leyendaHTML = `<span class="lm-it"><i class="lm-dot" style="background:${C.fosforo}"></i>127 series de anomalías γ</span>`;
      } else if (p === 'red') {
        e.capas.aristas = 0.58;
        ests.forEach((st, i) => {
          if (st.excluida) return;
          const deg = ady[i].length;
          e.r[i] = 3.8 + Math.min(3.6, deg * 0.32);
          e.a[i] = 0.94;
          pintar(e, i, cAz);
        });
        e.etiqueta = '◈ F2 · Grafo k-NN sobre el mapa · 127 nodos y 421 vínculos';
        e.leyendaHTML = `<span class="lm-it"><i class="lm-dot" style="background:${C.azul}"></i>Monitor (grado medio 6.63)</span>` +
          `<span class="lm-it"><i class="lm-line"></i>Correlación r &gt; 0 (k = 5)</span>`;
      } else {
        e.capas.aristas = 0.44;
        ests.forEach((st, i) => {
          if (st.excluida) return;
          const deg = ady[i].length;
          const puente = deg <= 5 && (st.estado === 'AK' || st.estado === 'HI' || st.id === 'NY_yaphank');
          e.r[i] = puente ? 6.2 : 4.6;
          e.a[i] = 0.9;
          pintar(e, i, puente ? cRad : cAz);
          if (puente) pintarAnillo(e, i, cRad, 0.85);
        });
        e.etiqueta = '◈ F2 · Con k = 5 la red completa queda en 1 sola componente conexa';
        e.leyendaHTML = `<span class="lm-it"><i class="lm-dot" style="background:${C.azul}"></i>Red conexa (k = 5)</span>` +
          `<span class="lm-it"><i class="lm-dot" style="background:${C.fosforo}"></i>Monitores remotos enlazados</span>`;
      }
      return e;
    }

    /* ============================================================ F3 · PAGERANK */
    if (s === 'pagerank') {
      const e = estadoBase(false);
      e.capas.aristas = p === 'espectral' ? 0.44 : 0.28;
      e.capas.aristasIntra = p === 'espectral' ? 0.68 : 0;
      e.emisoresPulso = [...TOP5].map((id) => idxEst.get(id));
      ests.forEach((st, i) => {
        if (st.excluida) return;
        const full = RN.est.get(st.id);
        e.r[i] = Math.max(3.2, rPR(full.pagerank));
        e.a[i] = 0.9;
        if (p === 'fuerza') {
          const esDif = DIF4.has(st.id);
          pintar(e, i, esDif ? cNa : cAz);
          if (esDif) {
            e.r[i] = Math.max(6.8, e.r[i]);
            pintarAnillo(e, i, cNaCl, 1);
            e.anotaciones.push({ i, texto: full.nombre, color: C.naranjaClaro, dx: 9, dy: -8 });
          }
        } else if (p === 'ranking' && params.ordenF3 === 'comunidad') {
          pintar(e, i, rgb(RN.colorCom(full.comunidad)));
        } else if (p === 'espectral') {
          pintar(e, i, rgb(RN.colorCom(full.comunidad)));
          e.a[i] = 0.84;
        } else {
          if (TOP5.has(st.id)) {
            pintar(e, i, cRad);
            pintarAnillo(e, i, cRad, 0.8);
          } else if (BOT5.has(st.id)) {
            pintar(e, i, cAz);
            pintarAnillo(e, i, cNa, 1);
          } else {
            pintar(e, i, p === 'ranking' ? cGr : cAz);
          }
        }
      });
      if (p === 'mapa') {
        const desp = { NY_yaphank: [10, 15, 'start'], OH_toledo: [10, -10, 'start'], WI_madison: [-10, -10, 'end'], FL_miami: [-10, 6, 'end'], SC_columbia: [10, 8, 'start'] };
        [...TOP5, ...BOT5].forEach((id) => {
          const i = idxEst.get(id), full = RN.est.get(id);
          const [dx, dy, anchor] = desp[id] || [10, -8, 'start'];
          e.anotaciones.push({ i, texto: `#${full.ranking} ${full.ciudad}`, color: BOT5.has(id) ? C.naranjaClaro : C.fosforo, dx, dy, anchor });
        });
      }
      e.etiqueta = p === 'fuerza'
        ? '◎ F3 · PageRank vs fuerza (ρ = 0.888) · en naranja, mayor discrepancia'
        : p === 'espectral'
        ? '◎ F3 · Brecha espectral 1 − |λ₂| = 0.0124 · retención regional del caminante'
        : '◎ F3 · Centralidad PageRank (α = 0.85) · área proporcional a relevancia';
      e.leyendaHTML = p === 'fuerza'
        ? `<span class="lm-it"><i class="lm-dot" style="background:${C.azul}"></i>Acuerdo PR–fuerza</span><span class="lm-it"><i class="lm-dot" style="background:${C.naranja}"></i>4 mayores diferencias</span>`
        : `<span class="lm-it"><i class="lm-dot" style="background:${C.fosforo}"></i>Top 5 centrales</span><span class="lm-it"><i class="lm-ring" style="border-color:${C.naranja}"></i>Bottom 5 periféricas</span>`;
      return e;
    }

    /* ============================================================ F4 · COMUNIDADES (Slide 1: Red pura → Slide 2+: Mapa) */
    if (s === 'comunidades') {
      const usarRed = p === 'red';
      const e = estadoBase(usarRed);
      e.capas.aristas = usarRed ? 0.68 : 0.3;
      e.capas.aristasIntra = usarRed ? 0.85 : 0.78;
      const solo36 = p === 'series';
      ests.forEach((st, i) => {
        if (st.excluida) return;
        const full = RN.est.get(st.id), c = full.comunidad;
        const activa = solo36 ? (c === 3 || c === 6) : params.comsF4.has(c);
        pintar(e, i, rgb(RN.colorCom(c)));
        e.forma[i] = c;
        e.r[i] = activa ? (solo36 ? 6.4 : (usarRed ? 6.1 : 5.8)) : 3.4;
        e.a[i] = activa ? 0.96 : 0.12;
      });
      e.etiqueta = solo36
        ? '☢ F4 · Comunidades 3 (Noreste) y 6 (Grandes Lagos): pulso gamma sincronizado'
        : usarRed
        ? '◈ F4 · En la red pura: 7 constelaciones de similitud (Q = 0.730, sin coordenadas)'
        : `☢ F4 · De vuelta al mapa: 7 regiones climáticas continuas (Q = ${RN.num(F4.modularidad, 3)})`;
      e.leyendaHTML = d3.range(1, 8).map((c) => `<span class="lm-it" style="opacity:${(solo36 ? (c === 3 || c === 6) : params.comsF4.has(c)) ? 1 : 0.35}"><i class="lm-dot" style="background:${RN.colorCom(c)}"></i>C${c}</span>`).join('');
      return e;
    }

    /* ============================================================ F5 · DESVÍO Y LLUVIA */
    if (s === 'desvio') {
      const e = estadoBase(false);
      e.capas.aristas = 0.16;
      e.capas.aristasIntra = 0.42;
      // Lluvia visible cuando se incluyen los días lluviosos ('sin' filtro) o en el paso de comparación con lluvia
      e.capas.lluvia = (p === 'heatmap' && params.varianteF5 === 'sin') || p === 'lluvia' || (p === 'categorias' && params.catF5 === 'La lluvia lo explica') ? 1 : 0;

      const mk = params.varianteF5 === 'con' ? F5.marcas_con : F5.marcas_sin;
      const nDesv = Object.values(mk).filter((m) => m.desviada).length;
      const emisores = [];

      ests.forEach((st, i) => {
        if (st.excluida) return;
        const c = catF5.get(st.id), m = mk[st.id];
        if (p === 'heatmap') {
          if (m.desviada) {
            const estruc = m.tipo === 'estructural';
            pintar(e, i, estruc ? cNa : cNaCl);
            e.r[i] = 5.2 + Math.min(5.4, m.racha * 0.16);
            e.a[i] = 0.96;
            if (estruc) {
              pintarAnillo(e, i, cNa, 1);
              emisores.push(i);
            }
          } else {
            pintar(e, i, cAz);
            e.r[i] = 4.0;
            e.a[i] = 0.42;
          }
        } else {
          const fil = p === 'categorias' ? params.catF5 : null;
          const coincide = fil ? c.categoria === fil : c.categoria !== 'Sin desvío';
          if (c.categoria === 'Persiste sin lluvia') pintar(e, i, cNa);
          else if (c.categoria === 'La lluvia lo explica') pintar(e, i, cLl);
          else if (c.categoria === 'Aparece al quitar lluvia') pintar(e, i, cRad);
          else pintar(e, i, cAz);

          e.r[i] = c.categoria === 'Sin desvío' ? (coincide ? 4.6 : 3.5) : (coincide ? 6.6 : 3.8);
          e.a[i] = coincide ? 0.96 : 0.15;
          if (coincide && c.tipo === 'estructural') {
            pintarAnillo(e, i, cNa, 0.95);
            emisores.push(i);
          }
        }
      });
      e.emisoresPulso = emisores;

      const iSel = idxEst.get(params.estF5);
      if (iSel !== undefined && p === 'heatmap') {
        e.estSeleccionada = iSel;
        pintarAnillo(e, iSel, cRad, 1);
        const full = RN.est.get(params.estF5);
        e.anotaciones.push({ i: iSel, texto: `☢ ${full.nombre} · racha ${mk[params.estF5].racha}`, color: C.fosforo, dx: 10, dy: -10 });
      }
      if (p === 'lluvia') {
        F5.catalogo.filter((c) => c.categoria === 'La lluvia lo explica' || c.categoria === 'Aparece al quitar lluvia').forEach((c) => {
          const i = idxEst.get(c.id);
          e.anotaciones.push({
            i,
            texto: (c.categoria === 'La lluvia lo explica' ? '🌧 ' : '☢ ') + RN.est.get(c.id).ciudad,
            color: c.categoria === 'La lluvia lo explica' ? C.lluvia : C.fosforo,
            dx: 8, dy: -7
          });
        });
      }
      e.etiqueta = p === 'heatmap'
        ? `${params.varianteF5 === 'con' ? '☀ Sin lluvia' : '🌧 Con lluvia'} · ${nDesv} desvíos persistentes · clic para ver serie`
        : p === 'lluvia'
        ? '🌧 F5 · Lavado atmosférico de radón: solo 4 de 27 desvíos se deben a la lluvia'
        : `☢ F5 · Catálogo: ${params.catF5 || '27 estaciones marcadas en alguna variante'}`;
      e.leyendaHTML = p === 'heatmap'
        ? `<span class="lm-it"><i class="lm-dot" style="background:${C.naranja}"></i>☢ Desvío (${nDesv})</span>` +
          `<span class="lm-it"><i class="lm-dot" style="background:${C.azul};opacity:.6"></i>En sincronía</span>` +
          (e.capas.lluvia > 0.5 ? `<span class="lm-it" style="color:${C.lluvia}">🌧 Días lluviosos incluidos</span>` : `<span class="lm-it" style="color:${C.fosforo}">☀ Lluvia filtrada</span>`)
        : `<span class="lm-it"><i class="lm-dot" style="background:${C.naranja}"></i>☢ Persiste (20)</span>` +
          `<span class="lm-it"><i class="lm-dot" style="background:${C.lluvia}"></i>🌧 Lluvia explica (4)</span>` +
          `<span class="lm-it"><i class="lm-dot" style="background:${C.fosforo}"></i>⚡ Aparece s/lluvia (3)</span>`;
      return e;
    }

    return estadoBase(false);
  }

  /* ============================================================== MOTOR DE ANIMACIÓN Y AMBIENTE */
  const DURACION = 1050;
  const suavizar = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  let canvas = null, etqEl = null, leyEl = null;
  let estado = null, origen = null, destino = null;
  let inicio = 0, raf = 0, rafAmb = 0, enVista = true;
  let pulsos = []; // ondas ambientales { i, t0, color }
  let ultPulso = 0, tAmb = 0;
  let geom = { w: 600, h: 480, dpr: 1, k: 1, ox: 0, oy: 0 };

  function clonarEstado(src) {
    return {
      x: Float32Array.from(src.x),
      y: Float32Array.from(src.y),
      r: Float32Array.from(src.r),
      a: Float32Array.from(src.a),
      color: Float32Array.from(src.color),
      anillo: Float32Array.from(src.anillo),
      anilloColor: Float32Array.from(src.anilloColor),
      cruz: Float32Array.from(src.cruz),
      forma: Int8Array.from(src.forma),
      capas: { ...src.capas }
    };
  }

  const px = (x) => geom.ox + (x - X0) * geom.k;
  const py = (y) => geom.oy + (Y1 - y) * geom.k;

  function trazarSimbolo(ctx, tipo, cx, cy, r) {
    ctx.beginPath();
    if (tipo <= 1) {
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
    } else if (tipo === 2) {
      const s = r * 0.88;
      ctx.rect(cx - s, cy - s, 2 * s, 2 * s);
    } else if (tipo === 3) {
      const s = r * 1.12;
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.92, cy + s * 0.75);
      ctx.lineTo(cx - s * 0.92, cy + s * 0.75);
      ctx.closePath();
    } else if (tipo === 4) {
      const s = r * 1.15;
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s, cy);
      ctx.lineTo(cx, cy + s);
      ctx.lineTo(cx - s, cy);
      ctx.closePath();
    } else if (tipo === 5) {
      const s = r * 1.12;
      ctx.moveTo(cx, cy + s);
      ctx.lineTo(cx + s * 0.92, cy - s * 0.75);
      ctx.lineTo(cx - s * 0.92, cy - s * 0.75);
      ctx.closePath();
    } else if (tipo === 6) {
      const s = r * 1.05, t = r * 0.38;
      ctx.moveTo(cx - t, cy - s); ctx.lineTo(cx + t, cy - s); ctx.lineTo(cx + t, cy - t);
      ctx.lineTo(cx + s, cy - t); ctx.lineTo(cx + s, cy + t); ctx.lineTo(cx + t, cy + t);
      ctx.lineTo(cx + t, cy + s); ctx.lineTo(cx - t, cy + s); ctx.lineTo(cx - t, cy + t);
      ctx.lineTo(cx - s, cy + t); ctx.lineTo(cx - s, cy - t); ctx.lineTo(cx - t, cy - t);
      ctx.closePath();
    } else {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      const s = r * 1.05, t = r * 0.38;
      ctx.moveTo(-t, -s); ctx.lineTo(t, -s); ctx.lineTo(t, -t);
      ctx.lineTo(s, -t); ctx.lineTo(s, t); ctx.lineTo(t, t);
      ctx.lineTo(t, s); ctx.lineTo(-t, s); ctx.lineTo(-t, t);
      ctx.lineTo(-s, t); ctx.lineTo(-s, -t); ctx.lineTo(-t, -t);
      ctx.closePath();
      ctx.restore();
    }
  }

  function dibujar() {
    if (!canvas || !estado) return;
    const ctx = canvas.getContext('2d');
    const { w, h, dpr, k, ox, oy } = geom;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 0. Retícula Geiger / radar de fondo
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rcx = w * 0.5, rcy = h * 0.5, rMax = Math.min(w, h) * 0.45;
    ctx.strokeStyle = 'rgba(168, 255, 62, 0.065)';
    ctx.lineWidth = 0.8;
    ctx.setLineDash([3, 6]);
    [0.36, 0.7, 1.0].forEach((f) => {
      ctx.beginPath();
      ctx.arc(rcx, rcy, rMax * f, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    // Esquinas de mira del monitor
    ctx.strokeStyle = 'rgba(168, 255, 62, 0.22)';
    ctx.lineWidth = 1.2;
    const mL = 12, mP = 10;
    [[mP, mP, 1, 1], [w - mP, mP, -1, 1], [mP, h - mP, 1, -1], [w - mP, h - mP, -1, -1]].forEach(([x0, y0, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(x0, y0 + sy * mL); ctx.lineTo(x0, y0); ctx.lineTo(x0 + sx * mL, y0);
      ctx.stroke();
    });
    ctx.restore();

    // 1. Contorno de estados
    if (estado.capas.contorno > 0.01) {
      ctx.save();
      ctx.setTransform(dpr * k, 0, 0, -dpr * k, dpr * (ox - X0 * k), dpr * (oy + Y1 * k));
      ctx.globalAlpha = estado.capas.contorno;
      ctx.fillStyle = '#0c1914';
      ctx.strokeStyle = '#204033';
      ctx.lineWidth = 0.85 / k;
      for (let i = 0; i < trazosEstados.length; i++) {
        ctx.fill(trazosEstados[i]);
        ctx.stroke(trazosEstados[i]);
      }
      ctx.restore();
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const foco = params.focoNodo;
    const vecinosFoco = foco >= 0 && ady[foco].length ? new Set(ady[foco].map((v) => v[0])) : null;

    // 2. Aristas del grafo k-NN (421 vínculos)
    if (estado.capas.aristas > 0.01) {
      const opBase = estado.capas.aristas;
      const intra = estado.capas.aristasIntra;
      for (let m = 0; m < aristas.length; m++) {
        const [u, v, wt] = aristas[m];
        const au = estado.a[u], av = estado.a[v];
        if (au < 0.04 || av < 0.04) continue;
        const esFoco = foco >= 0 && (u === foco || v === foco);
        const mismaCom = RN.est.get(ests[u].id).comunidad === RN.est.get(ests[v].id).comunidad;
        let alpha = opBase * Math.min(au, av);
        if (intra > 0.05 && !mismaCom) alpha *= 1 - 0.72 * intra;
        if (foco >= 0 && vecinosFoco) alpha = esFoco ? 0.95 : alpha * 0.14;
        if (alpha < 0.015) continue;

        ctx.globalAlpha = alpha;
        if (esFoco) {
          ctx.strokeStyle = C.fosforo;
          ctx.lineWidth = 1.5 + 1.8 * ((wt - wMin) / (wMax - wMin));
        } else if (intra > 0.35 && mismaCom) {
          ctx.strokeStyle = RN.colorCom(RN.est.get(ests[u].id).comunidad);
          ctx.lineWidth = 0.7 + 1.2 * ((wt - wMin) / (wMax - wMin));
        } else {
          ctx.strokeStyle = '#476d5f';
          ctx.lineWidth = 0.55 + 1.3 * ((wt - wMin) / (wMax - wMin));
        }
        ctx.beginPath();
        ctx.moveTo(px(estado.x[u]), py(estado.y[u]));
        ctx.lineTo(px(estado.x[v]), py(estado.y[v]));
        ctx.stroke();
      }
    }

    // Par resaltado desde la matriz F4
    if (params.focoPar) {
      const [u, v] = params.focoPar;
      if (u !== undefined && v !== undefined && u !== v) {
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = C.fosforo;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(px(estado.x[u]), py(estado.y[u]));
        ctx.lineTo(px(estado.x[v]), py(estado.y[v]));
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 2b. Ondas ambientales de centelleo gamma (☢) y salpicaduras de lluvia
    if (pulsos.length) {
      for (let q = pulsos.length - 1; q >= 0; q--) {
        const pl = pulsos[q];
        const age = (tAmb - pl.t0) / pl.dur;
        if (age >= 1) { pulsos.splice(q, 1); continue; }
        if (estado.a[pl.i] < 0.15) continue;
        const cx = px(estado.x[pl.i]), cy = py(estado.y[pl.i]);
        ctx.globalAlpha = (1 - age) * 0.65;
        ctx.strokeStyle = pl.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, estado.r[pl.i] + 2 + age * 18, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 3. Nodos (140 estaciones)
    const ordenIdx = d3.range(N).sort((i, j) => estado.r[i] - estado.r[j]);
    for (let q = 0; q < N; q++) {
      const i = ordenIdx[q];
      let alpha = estado.a[i];
      const rad = estado.r[i];
      if (alpha < 0.015 || rad < 0.2) continue;
      if (foco >= 0 && vecinosFoco && i !== foco && !vecinosFoco.has(i)) alpha *= 0.28;

      const cx = px(estado.x[i]), cy = py(estado.y[i]);
      const col = `rgb(${estado.color[3 * i] | 0},${estado.color[3 * i + 1] | 0},${estado.color[3 * i + 2] | 0})`;

      if (estado.cruz[i] > 0.5) {
        const s = rad * 0.95;
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = C.fondo;
        ctx.lineWidth = 3.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy + s);
        ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s);
        ctx.stroke();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.1;
        ctx.stroke();
      } else {
        const tipo = destino ? destino.forma[i] : 0;
        ctx.globalAlpha = alpha;
        trazarSimbolo(ctx, tipo, cx, cy, rad);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = C.fondo;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      if (estado.anillo[i] > 0.05) {
        ctx.globalAlpha = Math.min(1, estado.anillo[i]);
        ctx.strokeStyle = `rgb(${estado.anilloColor[3 * i] | 0},${estado.anilloColor[3 * i + 1] | 0},${estado.anilloColor[3 * i + 2] | 0})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx, cy, rad + 3.8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 3b. Cortina atmosférica de lluvia (F5 cuando la lluvia está presente)
    if (estado.capas.lluvia > 0.02) {
      const opLl = estado.capas.lluvia;
      ctx.save();
      ctx.strokeStyle = C.lluvia;
      ctx.lineWidth = 1.15;
      ctx.lineCap = 'round';
      const seg = tAmb * 0.001;
      for (let g = 0; g < GOTAS.length; g++) {
        const gt = GOTAS[g];
        const prog = (gt.v + seg * gt.vel) % 1;
        const gx = ((gt.u - prog * 0.14 + 1) % 1) * w;
        const gy = prog * h;
        ctx.globalAlpha = opLl * 0.26 * Math.sin(prog * Math.PI);
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx - gt.largo * 0.28, gy + gt.largo);
        ctx.stroke();
      }
      // Ondas de impacto de lluvia sobre las 4 estaciones donde la lluvia explica el desvío
      idsLluviaExplica.forEach((idx, k) => {
        if (idx === undefined || estado.a[idx] < 0.08) return;
        const prog = ((seg * 0.75) + k * 0.25) % 1;
        const cx = px(estado.x[idx]), cy = py(estado.y[idx]);
        ctx.globalAlpha = opLl * (1 - prog) * 0.75;
        ctx.strokeStyle = C.lluvia;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 2, 4 + prog * 15, 2 + prog * 7, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.restore();
    }

    // Anillo extra para el nodo bajo el cursor o par de la matriz
    const resaltar = [];
    if (foco >= 0) resaltar.push(foco);
    if (params.focoPar) resaltar.push(...params.focoPar);
    resaltar.forEach((i) => {
      if (i === undefined || i < 0 || estado.a[i] < 0.02) return;
      const cx = px(estado.x[i]), cy = py(estado.y[i]);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = C.fosforo;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(5, estado.r[i]) + 5, 0, Math.PI * 2);
      ctx.stroke();
    });

    // 4. Anotaciones directas en el lienzo
    const anots = destino ? destino.anotaciones.slice() : [];
    if (foco >= 0 && estado.a[foco] > 0.05) {
      anots.push({ i: foco, texto: RN.nombre(ests[foco].id), color: C.fosforo, dx: 10, dy: -10 });
      if (params.seccion === 'grafo' && vecinosFoco) {
        ady[foco].slice(0, 5).forEach(([v]) => anots.push({ i: v, texto: ests[v].ciudad, color: C.tinta2, dx: 8, dy: -6 }));
      }
    }
    ctx.globalAlpha = 1;
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.lineJoin = 'round';
    anots.forEach((an) => {
      if (an.i === undefined || estado.a[an.i] < 0.05) return;
      let tx = px(estado.x[an.i]) + (an.dx || 9);
      let ty = py(estado.y[an.i]) + (an.dy || -8);
      ctx.textAlign = an.anchor || 'start';
      const mw = ctx.measureText(an.texto).width;
      if (ctx.textAlign === 'start' && tx + mw > w - 8) { ctx.textAlign = 'end'; tx = px(estado.x[an.i]) - 9; }
      if (ctx.textAlign === 'end' && tx - mw < 8) { ctx.textAlign = 'start'; tx = px(estado.x[an.i]) + 9; }
      ty = Math.max(18, Math.min(h - 10, ty));
      ctx.strokeStyle = C.fondo;
      ctx.lineWidth = 4;
      ctx.strokeText(an.texto, tx, ty);
      ctx.fillStyle = an.color || C.tinta;
      ctx.fillText(an.texto, tx, ty);
    });

    // 4b. Etiquetas de constelación cuando se está en vista de Red pura (F4 slide 1)
    if ((estado.capas.etqRed || 0) > 0.04 && posGrafo && posGrafo.etiquetasRed) {
      ctx.save();
      ctx.globalAlpha = estado.capas.etqRed;
      ctx.font = '600 11.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      posGrafo.etiquetasRed.forEach((er) => {
        if (!params.comsF4.has(er.c)) return;
        const tx = px(er.x), ty = Math.max(16, Math.min(h - 12, py(er.y)));
        ctx.strokeStyle = C.fondo;
        ctx.lineWidth = 4;
        ctx.strokeText(er.texto, tx, ty);
        ctx.fillStyle = RN.colorCom(er.c);
        ctx.fillText(er.texto, tx, ty);
      });
      ctx.restore();
    }
  }

  function interpolarPaso(ahora) {
    const t = RN.reducido ? 1 : Math.min(1, Math.max(0, (ahora - inicio) / DURACION));
    const u = suavizar(t);
    for (const k of ['x', 'y', 'r', 'a', 'color', 'anillo', 'anilloColor', 'cruz']) {
      const ao = origen[k], ad = destino[k], ae = estado[k];
      for (let i = 0; i < ae.length; i++) ae[i] = ao[i] + (ad[i] - ao[i]) * u;
    }
    for (const k of Object.keys(estado.capas)) {
      estado.capas[k] = origen.capas[k] + ((destino.capas[k] ?? 0) - origen.capas[k]) * u;
    }
    return t < 1;
  }

  function bucle(ahora) {
    tAmb = ahora;
    let enTransicion = false;
    if (raf && origen && destino) {
      enTransicion = interpolarPaso(ahora);
      if (!enTransicion) raf = 0;
    }

    // Emitir centelleo gamma ocasional sobre emisores activos
    if (!RN.reducido && enVista && !document.hidden && destino && ahora - ultPulso > 420) {
      ultPulso = ahora;
      const pool = destino.emisoresPulso && destino.emisoresPulso.length
        ? destino.emisoresPulso
        : gToEst;
      const elegido = pool[Math.floor(Math.random() * pool.length)];
      if (elegido !== undefined && estado.a[elegido] > 0.25) {
        const colPulso = params.seccion === 'desvio' ? C.naranja : C.fosforo;
        pulsos.push({ i: elegido, t0: ahora, dur: 1450, color: colPulso });
        if (pulsos.length > 10) pulsos.shift();
      }
    }

    dibujar();
    const necesitaAmbiente = !RN.reducido && enVista && !document.hidden && (estado.capas.lluvia > 0.02 || pulsos.length > 0 || (destino && destino.emisoresPulso));
    if (enTransicion || necesitaAmbiente) {
      rafAmb = requestAnimationFrame(bucle);
    } else {
      rafAmb = 0;
    }
  }

  function asegurarBucle() {
    if (!rafAmb && !RN.reducido) {
      rafAmb = requestAnimationFrame(bucle);
    }
  }

  function actualizarHUD(esc) {
    if (etqEl) etqEl.textContent = esc.etiqueta;
    if (leyEl) leyEl.innerHTML = esc.leyendaHTML;
  }

  function transicionar(instantaneo = false) {
    const nuevo = construirEscena();
    actualizarHUD(nuevo);
    if (!estado) {
      estado = clonarEstado(nuevo);
      destino = nuevo;
      dibujar();
      asegurarBucle();
      return;
    }
    if (instantaneo || RN.reducido) {
      raf = 0;
      estado = clonarEstado(nuevo);
      destino = nuevo;
      dibujar();
      asegurarBucle();
      return;
    }
    origen = clonarEstado(estado);
    destino = nuevo;
    inicio = performance.now();
    raf = 1;
    asegurarBucle();
  }

  function redimensionar() {
    if (!canvas) return;
    const caja = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(280, Math.floor(caja.width));
    const h = Math.max(240, Math.floor(caja.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const padX = 18, padTop = 22, padBot = 24;
    const k = Math.min((w - 2 * padX) / (X1 - X0), (h - padTop - padBot) / (Y1 - Y0));
    const ox = padX + ((w - 2 * padX) - k * (X1 - X0)) / 2;
    const oy = padTop + ((h - padTop - padBot) - k * (Y1 - Y0)) / 2;
    geom = { w, h, dpr, k, ox, oy };
    dibujar();
  }

  /* ============================================================== INTERACCIÓN EN EL LIENZO */
  function nodoMasCercano(ev) {
    if (!canvas || !estado) return -1;
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
    let mejor = -1, minD2 = 18 * 18;
    for (let i = 0; i < N; i++) {
      if (estado.a[i] < 0.08 || estado.r[i] < 0.5) continue;
      const dx = px(estado.x[i]) - mx, dy = py(estado.y[i]) - my;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD2) { minD2 = d2; mejor = i; }
    }
    return mejor;
  }

  function tooltipNodo(i) {
    const st = ests[i], full = RN.est.get(st.id), s = params.seccion;
    let html = `<b>☢ ${full.nombre}</b>`;
    if (s === 'datos' || st.excluida) {
      html += RN.fila('Cobertura', RN.pct(st.cobertura)) +
        RN.fila('Días válidos', `${RN.num(st.dias_validos)} / ${RN.num(RN.meta.n_dias)}`) +
        RN.fila('Estado', st.excluida ? 'Excluida (< 60 %)' : 'Analizada');
      return html;
    }
    if (s === 'pca') {
      html += RN.fila('Varianza en c1', RN.pct(full.varianza[0])) +
        RN.fila('c2 · c3', `${RN.pct(full.varianza[1])} · ${RN.pct(full.varianza[2])}`) +
        `<div class="t-fila"><span style="color:var(--rad)">Clic para ver sus canales γ</span><span></span></div>`;
      return html;
    }
    if (s === 'grafo') {
      const vecs = ady[i];
      const suma = d3.sum(vecs, (v) => v[1]);
      html += RN.fila('Vecinas en el grafo', vecs.length) +
        RN.fila('Fuerza (suma r)', RN.num(suma, 3)) +
        RN.fila('Comunidad', `${full.comunidad} · ${regionCom(full.comunidad)}`);
      return html;
    }
    if (s === 'pagerank') {
      html += RN.fila('PageRank', `${RN.num(full.pagerank * 100, 2)} % (#${full.ranking})`) +
        RN.fila('Fuerza del nodo', RN.num(full.fuerza, 3)) +
        RN.fila('Comunidad', `${full.comunidad} · ${regionCom(full.comunidad)}`);
      return html;
    }
    if (s === 'comunidades') {
      html += RN.fila('Comunidad', `${full.comunidad} · ${regionCom(full.comunidad)}`) +
        RN.fila('PageRank', `#${full.ranking} (${RN.num(full.pagerank * 100, 2)} %)`) +
        RN.fila('Varianza c1', RN.pct(full.varianza[0]));
      return html;
    }
    if (s === 'desvio') {
      const c = catF5.get(st.id), mk = (params.varianteF5 === 'con' ? F5.marcas_con : F5.marcas_sin)[st.id];
      html += RN.fila('Comunidad', `${full.comunidad} · ${regionCom(full.comunidad)}`) +
        RN.fila('Categoría', c.categoria) +
        RN.fila('🌧 Racha (todos / s/lluvia)', `${c.racha_sin} / ${c.racha_con} vent.`) +
        RN.fila('Bajo P5 sin lluvia', RN.pct(c.fraccion_con)) +
        (mk ? `<div class="t-fila"><span style="color:var(--rad)">Clic para inspeccionar serie</span><span></span></div>` : '');
      return html;
    }
    return html;
  }

  function montar() {
    canvas = RN.q('#mapa-lienzo');
    if (!canvas) return;
    etqEl = RN.q('#mapa-etiqueta');
    leyEl = RN.q('#mapa-leyenda');

    canvas.addEventListener('pointermove', (ev) => {
      const i = nodoMasCercano(ev);
      if (i !== params.focoNodo) {
        params.focoNodo = i;
        canvas.style.cursor = i >= 0 ? 'pointer' : 'default';
        dibujar();
        if (params.seccion === 'grafo' && RN.f2Foco) {
          RN.f2Foco(i >= 0 && estToG.has(i) ? estToG.get(i) : -1);
        }
      }
      if (i >= 0) RN.tip.show(tooltipNodo(i), ev);
      else RN.tip.hide();
    });

    canvas.addEventListener('pointerleave', () => {
      if (params.focoNodo !== -1) {
        params.focoNodo = -1;
        dibujar();
        if (params.seccion === 'grafo' && RN.f2Foco) RN.f2Foco(-1);
      }
      RN.tip.hide();
    });

    canvas.addEventListener('click', (ev) => {
      const i = nodoMasCercano(ev);
      if (i < 0) return;
      const id = ests[i].id;
      if (params.seccion === 'pca' && !ests[i].excluida && RN.f1Seleccionar) {
        RN.f1Seleccionar(id);
        return;
      }
      if (params.seccion === 'desvio' && !ests[i].excluida && RN.f5Seleccionar) {
        RN.f5Seleccionar(id, false);
        return;
      }
      RN.emit('explorador:abrir', id);
    });

    const recEl = RN.q('#recorrido');
    if (window.IntersectionObserver && recEl) {
      const io = new IntersectionObserver((ents) => {
        enVista = ents.some((e) => e.isIntersecting);
        if (enVista) asegurarBucle();
      }, { rootMargin: '100px' });
      io.observe(recEl);
    }

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => redimensionar());
      ro.observe(canvas.parentElement);
    } else {
      addEventListener('resize', RN.debounce(redimensionar, 150));
    }
    redimensionar();
    transicionar(true);
  }

  const SECCIONES_MAPA = new Set(['datos', 'pca', 'grafo', 'pagerank', 'comunidades', 'desvio']);

  RN.mapaRecorrido = {
    esSeccionMapa: (id) => SECCIONES_MAPA.has(id),
    irEscena(seccion, paso, sub = 0) {
      if (!SECCIONES_MAPA.has(seccion)) return;
      const cambio = params.seccion !== seccion || params.paso !== paso || params.sub !== sub;
      if (params.seccion !== seccion && seccion !== 'grafo' && seccion !== 'comunidades') params.modoRed = false;
      params.seccion = seccion;
      params.paso = paso;
      params.sub = sub;
      if (cambio) transicionar(false);
    },
    actualizar(cambios, instantaneo = false) {
      Object.assign(params, cambios);
      transicionar(instantaneo);
    },
    resaltarEstacion(id) {
      const i = id ? (idxEst.has(id) ? idxEst.get(id) : -1) : -1;
      if (params.focoNodo !== i || params.focoPar !== null) {
        params.focoNodo = i;
        params.focoPar = null;
        dibujar();
      }
    },
    resaltarPar(idA, idB) {
      const a = idxEst.get(idA), b = idxEst.get(idB);
      params.focoPar = a !== undefined && b !== undefined ? [a, b] : null;
      dibujar();
    },
    redibujar: redimensionar
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
