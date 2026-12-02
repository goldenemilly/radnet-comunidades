"""Exporta los resultados del proyecto a presentacion/data/*.js para la presentación web.

Uso (desde la raíz del repositorio):
    .venv/bin/python presentacion/scripts/exportar_datos.py

Qué hace:
* Lee las tablas y datos de resultados/ y datos/auxiliares/ (no modifica nada fuera de presentacion/).
* Lo que no está guardado en resultados/ se recalcula llamando a las mismas funciones de src/ que usan
  los notebooks (correlación por distancia de las 3 variantes, historial de PageRank, valores propios,
  estabilidad de Louvain, correlaciones por ventana con y sin lluvia, mediana leave-one-out).
* Antes de escribir, comprueba que lo recalculado coincide con las tablas guardadas (si no, se detiene).
* Cada archivo .js asigna un objeto a window.RADNET para que la página funcione con file:// (sin fetch).

Codificación compacta: las matrices grandes van como base64 de enteros de 16 bits little-endian
(valor × escala, con -32768 o 65535 como "sin dato"). La escala va junto a cada matriz.
"""
import base64
import json
import sys

sys.dont_write_bytecode = True   # no escribir __pycache__ dentro de src/
from pathlib import Path

import networkx as nx
import numpy as np
import pandas as pd
from scipy.stats import spearmanr

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ))

from src import comunidades, config as C, desviacion, grafo, precipitacion, viz, vinculos  # noqa: E402
from src.precipitacion import ESTADOS  # noqa: E402

SALIDA = Path(__file__).resolve().parents[1] / "data"
SALIDA.mkdir(exist_ok=True)

NAN16 = -32768


# ----------------------------------------------------------------------------- utilidades
def r(x, d=4):
    """Redondea floats (y deja None en lugar de NaN)."""
    if x is None:
        return None
    if isinstance(x, (np.floating, float)):
        return None if not np.isfinite(x) else round(float(x), d)
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, (np.bool_,)):
        return bool(x)
    return x


def i16(arr, escala):
    """Arreglo float -> base64 de int16 LE (valor*escala redondeado; NaN -> -32768)."""
    a = np.asarray(arr, dtype=float)
    q = np.where(np.isfinite(a), np.round(a * escala), NAN16)
    if np.nanmax(np.abs(q[q != NAN16])) > 32767:
        raise ValueError("valor fuera de rango para int16")
    return {"b64": base64.b64encode(q.astype("<i2").tobytes()).decode(), "escala": escala, "forma": list(a.shape)}


def u16(arr, escala):
    """Arreglo float no negativo -> base64 de uint16 LE (NaN -> 65535)."""
    a = np.asarray(arr, dtype=float)
    q = np.where(np.isfinite(a), np.round(a * escala), 65535)
    if q[q != 65535].max() >= 65535:
        raise ValueError("valor fuera de rango para uint16")
    return {"b64": base64.b64encode(q.astype("<u2").tobytes()).decode(), "escala": escala, "forma": list(a.shape)}


def bits(mat):
    """Matriz booleana (filas × columnas) -> base64 de bits empaquetados por fila (np.packbits, big-endian)."""
    m = np.asarray(mat, dtype=bool)
    return {"b64": base64.b64encode(np.packbits(m, axis=1).tobytes()).decode(), "forma": list(m.shape),
            "bytes_por_fila": int(np.ceil(m.shape[1] / 8))}


def escribir(nombre, clave, obj):
    texto = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    ruta = SALIDA / f"{nombre}.js"
    ruta.write_text(f"/* Generado por presentacion/scripts/exportar_datos.py. No editar a mano. */\n"
                    f"window.RADNET=window.RADNET||{{}};window.RADNET[{json.dumps(clave)}]={texto};\n", encoding="utf-8")
    print(f"  {ruta.relative_to(RAIZ)}  {ruta.stat().st_size / 1024:,.0f} KB")


def comprobar(cond, msg):
    if not cond:
        raise SystemExit(f"ERROR de consistencia: {msg}")
    print(f"  ok  {msg}")


def dias_desde(fechas, origen):
    return [int((pd.Timestamp(f) - origen).days) for f in fechas]


# ----------------------------------------------------------------------------- lectura
print("Leyendo resultados/ ...")
calidad = pd.read_csv(C.RES_TAB / "calidad.csv")
coords = pd.read_csv(C.AUX / "coordenadas.csv")
varianza = pd.read_csv(C.RES_TAB / "varianza_pca.csv")
cargas = pd.read_csv(C.RES_TAB / "cargas_pca.csv")
comparacion = pd.read_csv(C.RES_TAB / "comparacion_variantes_serie.csv")
sens_k = pd.read_csv(C.RES_TAB / "sensibilidad_k.csv")
pr_tab = pd.read_csv(C.RES_TAB / "pagerank.csv")
sens_alfa = pd.read_csv(C.RES_TAB / "sensibilidad_alfa.csv")
com = pd.read_csv(C.RES_TAB / "comunidades.csv")
perfil = pd.read_csv(C.RES_TAB / "perfil_comunidades.csv")
sens_res = pd.read_csv(C.RES_TAB / "sensibilidad_resolucion.csv")
desv = pd.read_csv(C.RES_TAB / "desviaciones.csv")
aristas = pd.read_csv(C.RES_DATOS / "aristas.csv")
Cor = pd.read_csv(C.RES_DATOS / "correlaciones.csv", index_col=0)
S1 = pd.read_parquet(C.RES_DATOS / "series_c1.parquet")
A = pd.read_parquet(C.RES_DATOS / "series_grafo.parquet")
diario = pd.read_parquet(C.RES_DATOS / "diario.parquet")
G = nx.read_graphml(C.RES_DATOS / "grafo.graphml")

ORIGEN = pd.Timestamp(C.VENTANA_INICIO)
N_DIAS = (pd.Timestamp(C.VENTANA_FIN) - ORIGEN).days + 1

# ----------------------------------------------------------------------------- base: estaciones y mapa
print("Mapa y estaciones ...")
mapa = viz.MapaUSA()
nombre_a_abrev = {v: k for k, v in ESTADOS.items()}
geo = json.load(open(C.AUX / "us-states.json"))["features"]
estados = []
for f in geo:                                           # misma lógica que viz.MapaUSA.dibujar
    est = nombre_a_abrev.get(f["properties"]["name"], "")
    partes = []
    for a in viz._anillos(f):
        if est == "AK":
            a = a[a[:, 0] < -129]
            if len(a) < 3:
                continue
        x, y = mapa.xy(a[:, 0], a[:, 1], est)
        partes.append("M" + "L".join(f"{xx:.4f},{yy:.4f}" for xx, yy in zip(x, y)) + "Z")
    estados.append({"estado": est, "d": "".join(partes)})

q = calidad.merge(coords, on="estacion", how="left")
comprobar(q["lat"].notna().all() and len(q) == 140, "140 estaciones con coordenadas")
estaciones = []
for _, e in q.iterrows():
    x, y = mapa.xy(e["lon"], e["lat"], e["estado"])
    estaciones.append({
        "id": e["estacion"], "ciudad": e["ciudad"], "estado": e["estado"],
        "lat": r(e["lat"], 4), "lon": r(e["lon"], 4), "x": r(float(x), 4), "y": r(float(y), 4),
        "filas": int(e["filas_leidas"]), "horas_ventana": int(e["horas_en_ventana"]),
        "pct_vacios": r(e["pct_canales_vacios"], 2), "negativos": int(e["valores_negativos"]),
        "dias_validos": int(e["dias_validos"]), "cobertura": r(e["cobertura"], 4),
        "excluida": bool(e["excluida"]),
    })

escribir("base", "base", {
    "meta": {
        "ventana_inicio": C.VENTANA_INICIO, "ventana_fin": C.VENTANA_FIN, "n_dias": N_DIAS,
        "min_horas_dia": C.MIN_HORAS_DIA, "min_cobertura": C.MIN_COBERTURA, "k_vecinos": C.K_VECINOS,
        "alfa": C.ALFA, "tol": C.TOL, "resolucion": C.RESOLUCION, "n_semillas": C.N_SEMILLAS, "semilla": C.SEMILLA,
        "ventana_dias": C.VENTANA_DIAS, "paso_dias": C.PASO_DIAS, "percentil": C.PERCENTIL_UMBRAL,
        "racha_min": C.RACHA_MIN, "lluvia_mm": C.LLUVIA_MM, "min_dias_ventana": C.MIN_DIAS_VENTANA,
        "canales": C.CANALES,
    },
    "mapa": {"estados": estados, "xlim": [-0.01, 1.01], "ylim": [-0.30, 0.66]},
    "estaciones": estaciones,
})

# ----------------------------------------------------------------------------- F1: PCA
print("F1 PCA ...")
nodos127 = sorted(varianza["estacion"])
ca = cargas.pivot_table(index=["estacion", "componente"], columns="canal", values="carga")[C.CANALES]
d23 = diario[(diario["fecha"] >= "2023-01-01") & (diario["fecha"] <= "2023-12-31")]
dias23 = pd.date_range("2023-01-01", "2023-12-31")
canales23 = np.full((len(nodos127), len(dias23), 8), np.nan)
c1_23 = np.full((len(nodos127), len(dias23)), np.nan)
for i, e in enumerate(nodos127):
    g = d23[d23["estacion"] == e].set_index("fecha")[C.CANALES].reindex(dias23)
    canales23[i] = g.values
    c1_23[i] = S1[e].reindex(dias23).values
comprobar(np.allclose(np.nan_to_num(canales23 * 2) % 1, 0), "los conteos diarios son múltiplos de 0.5 (mediana de enteros): se guardan sin pérdida")
escribir("f1_pca", "f1", {
    "estaciones": nodos127,
    "varianza": [[r(varianza.set_index("estacion").loc[e, c], 4) for c in ("c1", "c2", "c3")] for e in nodos127],
    "cargas": [[[r(ca.loc[(e, c)].iloc[j], 4) for j in range(8)] for c in ("c1", "c2", "c3")] for e in nodos127],
    "dias_2023": "2023-01-01",
    "canales_2023": u16(canales23, 2),        # CPM × 2 (estación × día × canal)
    "c1_2023": i16(c1_23, 1000),              # score de c1 (estación × día)
})

# ----------------------------------------------------------------------------- F2: grafo
print("F2 grafo (recalcula correlación por distancia de las 3 variantes; tarda un poco) ...")
Dist = grafo.matriz_distancias(coords, S1.columns)
variantes = {"Serie tal cual": S1, "Sin ciclo anual": grafo.quitar_ciclo_anual(S1), "Anomalías diarias": grafo.anomalias_diarias(S1)}
perfiles = {}
for nombre, X in variantes.items():
    Cv = Cor if nombre == "Anomalías diarias" else grafo.correlaciones(X)
    perfiles[nombre] = grafo.correlacion_por_distancia(Cv, Dist)
cmp_ = comparacion.set_index("variante")
for nombre, p in perfiles.items():
    comprobar(abs(round(p.iloc[0], 3) - cmp_.loc[nombre, "corr_cerca (<150 km)"]) < 1e-9
              and abs(round(p.iloc[-1], 3) - cmp_.loc[nombre, "corr_lejos (>2000 km)"]) < 1e-9,
              f"perfil por distancia de '{nombre}' coincide con comparacion_variantes_serie.csv")
nodos_g = list(G.nodes)
idx = {n: i for i, n in enumerate(nodos_g)}
res_g = grafo.resumen_grafo(G)
escribir("f2_grafo", "f2", {
    "variantes": [{k: r(v, 3) for k, v in fila.items()} for fila in comparacion.to_dict("records")],
    "perfil_distancia": {"bins": list(perfiles["Anomalías diarias"].index),
                         "series": {k: [r(v, 4) for v in p.values] for k, p in perfiles.items()}},
    "nodos": nodos_g,
    "aristas": [[idx[a], idx[b], r(w, 4)] for a, b, w in aristas[["origen", "destino", "peso"]].itertuples(index=False)],
    "resumen": {k: r(v, 4) for k, v in res_g.items() if k != "tamano_componentes"},
    "sensibilidad_k": [{k: r(v, 3) for k, v in fila.items()} for fila in sens_k.to_dict("records")],
})

# ----------------------------------------------------------------------------- F3: PageRank
print("F3 PageRank ...")
W, nodos_w = vinculos.matriz_adyacencia(G)
rr, hist = vinculos.pagerank_potencias(W)
brecha, vals = vinculos.brecha_espectral(W)
dif = vinculos.validar_con_networkx(G, rr, nodos_w)
t_pr, _ = vinculos.tabla_pagerank(G)
rho = vinculos.spearman_con_fuerza(t_pr)
m = t_pr.merge(pr_tab, on="estacion", suffixes=("", "_csv"))
comprobar(np.allclose(m["pagerank"], m["pagerank_csv"], atol=1e-12) and (m["ranking"] == m["ranking_csv"]).all(),
          "PageRank recalculado = pagerank.csv")
escribir("f3_pagerank", "f3", {
    "tabla": [{"id": e, "pagerank": r(p, 6), "fuerza": r(f, 4), "ranking": int(k)}
              for e, p, f, k in pr_tab[["estacion", "pagerank", "fuerza", "ranking"]].itertuples(index=False)],
    "historial": [float(f"{h:.4e}") for h in hist],
    "valores_propios": [r(v, 4) for v in vals],
    "brecha": r(brecha, 4),
    "dif_networkx": float(f"{dif:.3e}"),
    "spearman_fuerza": r(rho, 4),
    "sensibilidad_alfa": [{"alfa": r(a, 2), "spearman": r(s, 4)} for a, s in sens_alfa.itertuples(index=False)],
})

# ----------------------------------------------------------------------------- F4: comunidades
print("F4 Louvain (30 semillas) ...")
corridas, nodos_l = comunidades.louvain_semillas(G)
lab, Q = comunidades.mejor_particion(corridas, nodos_l)
ari_medio, ari_min = comunidades.estabilidad(corridas)
coh = comunidades.coherencia_geografica(lab, coords)
lab_csv = com.set_index("estacion")["comunidad_id"]
from sklearn.metrics import adjusted_rand_score  # noqa: E402
comprobar(adjusted_rand_score(lab.loc[lab_csv.index], lab_csv) == 1.0 and (lab.loc[lab_csv.index] == lab_csv).all(),
          "la partición recalculada es idéntica a comunidades.csv")
lab_g = lab.loc[nodos_g]                                   # mismo orden que la figura F05_matriz_correlacion
orden_mat = list(lab_g.sort_values(kind="stable").index)
Mcor = Cor.loc[orden_mat, orden_mat].values.copy()
np.fill_diagonal(Mcor, np.nan)
intra = {c: Cor.loc[lab[lab == c].index, lab[lab == c].index].values[np.triu_indices((lab == c).sum(), 1)].mean()
         for c in sorted(lab.unique())}
elegidas = sorted(intra, key=intra.get, reverse=True)[:2]
comprobar(sorted(c + 1 for c in elegidas) == [3, 6], "las dos comunidades del ejemplo (mayor correlación interna) son la 3 y la 6")
ventana = slice("2023-03-01", "2023-05-15")
ejemplo = []
for c in sorted(elegidas):
    miembros = list(lab[lab == c].index)
    X = A[miembros].loc[ventana]
    ejemplo.append({"comunidad": int(c + 1), "fechas": [d.strftime("%Y-%m-%d") for d in X.index],
                    "miembros": miembros, "series": [[r(v, 3) for v in X[mm].values] for mm in miembros],
                    "mediana": [r(v, 3) for v in X.median(axis=1).values]})
REGIONES = {  # nombres de región de resultados/RESUMEN.md y la tabla 7 del reporte
    1: "Sureste (+ AK y HI por vínculos débiles)", 2: "Suroeste y California", 3: "Noreste",
    4: "Valle de Ohio y centro-este", 5: "Texas y planicies del sur", 6: "Medio oeste y Grandes Lagos",
    7: "Noroeste y Montañas Rocosas"}
escribir("f4_comunidades", "f4", {
    "etiquetas": {e: int(c + 1) for e, c in lab_csv.items()},
    "modularidad": r(Q, 4), "ari_medio": r(ari_medio, 4), "ari_min": r(ari_min, 4),
    "coherencia": r(coh, 4), "n_corridas": len(corridas),
    "perfil": [{**{k: r(v, 3) for k, v in fila.items()}, "region": REGIONES[int(fila["comunidad"])]}
               for fila in perfil.to_dict("records")],
    "sensibilidad_resolucion": [{k: r(v, 3) for k, v in fila.items()} for fila in sens_res.to_dict("records")],
    "matriz": {"orden": orden_mat, "valores": i16(Mcor, 10000)},
    "intra": {int(c + 1): r(v, 4) for c, v in intra.items()},
    "ejemplo": ejemplo,
})

# ----------------------------------------------------------------------------- F5: desviación
print("F5 desviación (recalcula correlaciones por ventana con y sin lluvia) ...")
lab5 = com.set_index("estacion")["comunidad_id"]
lluvia = precipitacion.dias_lluviosos().reindex(A.index)
M = desviacion.mediana_comunidad(A, lab5)
Cv_sin = desviacion.correlaciones_ventana(A, M)
Cv_con = desviacion.correlaciones_ventana(A, M, lluvia=lluvia)
t_sin, u_sin = desviacion.marcar_desviaciones(Cv_sin)
t_con, u_con = desviacion.marcar_desviaciones(Cv_con)
dd = desv.set_index("estacion")
a_, b_ = t_sin.set_index("estacion"), t_con.set_index("estacion")
comprobar((a_.loc[dd.index, "racha_max"] == dd["racha_sin_control"]).all()
          and (b_.loc[dd.index, "racha_max"] == dd["racha_con_control"]).all()
          and (a_.loc[dd.index, "desviada"] == dd["marcada_sin_control"]).all()
          and (b_.loc[dd.index, "desviada"] == dd["marcada_con_control"]).all()
          and np.allclose(b_.loc[dd.index, "fraccion_bajo"], dd["fraccion_bajo_con_control"], atol=1e-4),
          "rachas, marcas y fracciones recalculadas = desviaciones.csv")
comprobar(len(Cv_sin) == 192 and round(u_sin, 3) == 0.008 and round(u_con, 3) == 0.016, "192 ventanas, umbrales 0.008 y 0.016")
est5 = list(A.columns)
orden_heat = list(lab5.sort_values(kind="stable").index)   # mismo orden que F06_heatmap_ventanas


def tabla_marcas(t, Cv):
    t = t.set_index("estacion")
    pos = {d: i for i, d in enumerate(Cv.index)}
    out = {}
    for e in est5:
        f = t.loc[e]
        ini = pos.get(f["racha_inicio"]) if isinstance(f.get("racha_inicio"), pd.Timestamp) else None
        out[e] = {"racha": int(f["racha_max"]), "bajo": int(f["ventanas_bajo_umbral"]), "validas": int(f["ventanas_validas"]),
                  "desviada": bool(f["desviada"]), "fraccion": r(f["fraccion_bajo"], 4), "tipo": f["tipo"],
                  "racha_ini": ini, "racha_fin": None if ini is None else ini + int(f["racha_max"]) - 1}
    return out


catalogo = []
for e, f in dd.iterrows():
    catalogo.append({"id": e, "categoria": f["categoria"] if isinstance(f["categoria"], str) else "Sin desvío",
                     "racha_sin": int(f["racha_sin_control"]), "racha_con": int(f["racha_con_control"]),
                     "marcada_sin": bool(f["marcada_sin_control"]), "marcada_con": bool(f["marcada_con_control"]),
                     "fraccion_con": r(f["fraccion_bajo_con_control"], 4),
                     "tipo": f["tipo_con_control"] if isinstance(f["tipo_con_control"], str) else "",
                     "racha_inicio": f["racha_inicio"] if isinstance(f["racha_inicio"], str) else None,
                     "racha_fin": f["racha_fin"] if isinstance(f["racha_fin"], str) else None,
                     "comunidad": int(f["comunidad"]), "pagerank": r(f["pagerank"], 4), "ranking": int(f["ranking"])})
# orden de la figura 13 (notebook 06): mismas dos llamadas a sort_values, incluido el desempate no estable de pandas
_marc = dd[dd["categoria"].fillna("") != ""].sort_values(["categoria", "racha_con_control"], ascending=[True, False])
orden_pesas = list(_marc.sort_values("racha_sin_control", ascending=True).index)[::-1]   # de arriba hacia abajo
lluvia_mat = lluvia.reindex(columns=est5).fillna(False).astype(bool).T.values
escribir("f5_desvio", "f5", {
    "estaciones": est5,
    "orden_heatmap": orden_heat,
    "orden_pesas": orden_pesas,
    "dias": dias_desde(A.index, ORIGEN),          # días desde VENTANA_INICIO de cada fila de la serie
    "origen": C.VENTANA_INICIO,
    "serie": i16(A.T.values, 1000),               # anomalías diarias de c1 (estación × día)
    "mediana": i16(M.T.values, 1000),             # mediana leave-one-out de su comunidad (estación × día)
    "lluvia": bits(lluvia_mat),                   # día con precipitación >= 1 mm (estación × día)
    "lluvia_mediana_frac": r(float(lluvia.mean().median()), 4),
    "ventanas": dias_desde(Cv_sin.index, ORIGEN), # día central de cada ventana
    "cv_sin": i16(Cv_sin[est5].T.values, 10000),  # todos los días (estación × ventana)
    "cv_con": i16(Cv_con[est5].T.values, 10000),  # sin días lluviosos
    "umbral_sin": float(u_sin), "umbral_con": float(u_con),
    "marcas_sin": tabla_marcas(t_sin, Cv_sin), "marcas_con": tabla_marcas(t_con, Cv_con),
    "catalogo": catalogo,
})

total = sum(p.stat().st_size for p in SALIDA.glob("*.js"))
print(f"Listo. data/ ocupa {total / 1024 / 1024:.2f} MB")
