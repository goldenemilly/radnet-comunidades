# Presentación interactiva · RadNet comunidades

Historia de datos del proyecto final (Datos Masivos II, UNAM-IIMAS). Funciona sin servidor y sin internet.

## Cómo abrirla

Doble clic en `presentacion/index.html` (Chrome, Firefox o Edge recientes). No requiere servidor: los datos son
archivos `.js` en `data/`, y D3 y las fuentes vienen en `lib/` y `fonts/`.

Teclado (modo presentación, pensado para 1920×1080):

| Tecla | Acción |
|---|---|
| → / AvPág | paso siguiente (incluye subpasos, p. ej. «reducir a c1») |
| ← / RePág | paso anterior |
| Inicio / Fin | primera / última diapositiva |
| F | pantalla completa |
| N | notas del orador |
| E | explorador de estación |
| Esc | cierra explorador y notas |

Cada sección tiene su ruta: `#/inicio`, `#/datos`, `#/pca`, `#/grafo`, `#/pagerank`, `#/comunidades`,
`#/desvio`, `#/cierre` y `#/como-funciona` (apéndice con datos **simulados**). `#/pca/2` abre el segundo paso.

`verificacion.html` recalcula en el navegador las cifras de referencia del reporte y muestra PASS/FAIL por cada una.

## Regenerar los datos

Desde la raíz del repositorio, con el entorno del proyecto:

```bash
.venv/bin/python presentacion/scripts/exportar_datos.py
```

Lee `resultados/` y `datos/auxiliares/`, reutiliza funciones de `src/` (sin modificarlo) para lo que no está guardado
(perfil correlación–distancia, historial del método de potencias, estabilidad de Louvain, correlaciones por ventana
con y sin lluvia) y comprueba que lo recalculado coincide con las tablas guardadas antes de escribir `data/*.js`
(≈ 3.4 MB). Tarda unos segundos.

## Estructura

```
index.html          presentación          verificacion.html   aserciones PASS/FAIL
css/                estilos y @font-face  fonts/              Fraunces, IBM Plex Sans, JetBrains Mono (woff2)
js/                 mapa_recorrido.js (lienzo lateral persistente F0–F5) + secciones + comun.js, nav.js, explorador.js
data/               datos exportados (window.RADNET)
lib/                d3.v7.min.js (7.9.0)
scripts/            exportar_datos.py
.github/workflows/  pages.yml (publicación automática en GitHub Pages en cada push a main)
```
