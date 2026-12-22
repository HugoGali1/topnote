# Top Note

**Top Note** es un recomendador de perfumes: un catálogo de unos 44.600
(fusionado desde **Parfumo** y **Fragrantica**) y un **perfumista IA** basado
en Google Gemini.

Le describes lo que buscas con tus palabras («algo amaderado y cálido para el
invierno, parecido a Baccarat Rouge»), la app preselecciona candidatos del
catálogo, se los pasa al modelo y te devuelve unas pocas recomendaciones
razonadas, con sus notas y por qué encajan.

## Demo pública

Puedes probarlo sin instalar nada en
<https://hugogaliana.com/topnote>. La historia del proyecto está en
<https://hugogaliana.com/proyectos/top-note>.

La demo no es exactamente este repositorio:

| | Demo pública | Este repositorio |
|---|---|---|
| Catálogo | 5.000 perfumes | unos 44.600 |
| Cuentas | no hay; favoritos e historial se guardan en tu navegador | registro e inicio de sesión con backend propio |
| Gemini | función serverless en Vercel, con la clave en el servidor | backend NestJS, con la clave en `server/.env` |

En las dos, Gemini elige entre 80 candidatos.

## Características

- **Búsqueda en lenguaje natural**: describes el aroma o la ocasión y el modelo
  interpreta la intención.
- **Catálogo de unos 44.600 perfumes** de Parfumo y Fragrantica, incluida
  perfumería árabe (Lattafa, Ajmal, Maison Alhambra…), con las notas traducidas al español (queda alguna en inglés),
  familia, género, temporada y valoración.
- **Perfumista IA (Gemini)**: reordena los candidatos y explica cada
  recomendación. El modelo por defecto es `gemini-2.5-flash-lite`.
- **Filtros** por familia olfativa, género y temporada.
- **Imágenes** de los perfumes cuando las hay y, si no, un frasco dibujado.
- **Scroll infinito** e interfaz animada (React y Framer Motion), sin paso de
  build.
- **Cuentas**: favoritos e historial en el servidor, verificación de email y
  restablecimiento de contraseña.

## Stack

| Capa | Tecnología |
|------|------------|
| Frontend | React (vía CDN, sin build), Framer Motion, Three.js |
| IA | Google Gemini |
| Backend | NestJS, Postgres (Supabase) con migraciones |
| Sesión | cookies httpOnly, JWT con refresh rotatorio, protección CSRF |
| Datos | Python, datasets de Kaggle (Parfumo y Fragrantica) |

El detalle del backend (endpoints, sesión, límites de peticiones, migraciones y
email) está en [`server/README.md`](server/README.md).

## Estructura

```
.
├── index.html           # la aplicación (React por CDN, sin build)
├── data/
│   ├── catalog.json     # catálogo ya procesado
│   └── parfumo_data.csv # dataset de Parfumo (se descarga aparte, no se incluye)
├── assets/              # logo
├── server/              # backend NestJS
├── scripts/
│   ├── ingest_parfumo.py               # CSV de Parfumo -> catalog.json
│   ├── add_perfumes_from_dataset.py    # añade perfumes del dataset de Fragrantica
│   ├── fix_gender.py                   # corrige el género con Fragrantica
│   ├── dedupe_cross_source.py          # fusiona duplicados entre las dos fuentes
│   ├── fetch_images.py                 # imágenes desde Parfumo
│   ├── fetch_images_by_brand.py        # imágenes de Fragrantica, por marca
│   ├── fetch_images_fragrantica.py     # imágenes de Fragrantica, vía buscadores
│   ├── match_fragrantica_dataset.py    # imágenes cruzando con el dataset, sin scraping
│   ├── recover_missing_images.py       # segunda pasada para los que no tienen
│   ├── translations.py                 # tablas EN -> ES y heurísticas
│   ├── notes_es.py                     # traducción de notas de Fragrantica
│   └── serve.py                        # servidor estático sin caché
├── start.ps1            # arranca backend y frontend (PowerShell)
├── App.jsx              # versión anterior de la app, con 32 perfumes
├── Top Note.html        # maqueta estática de la interfaz
└── demo.html            # prueba de la animación de llenado del frasco
```

## Puesta en marcha

El catálogo ya viene en el repositorio, así que no hace falta generarlo. Para
ver el catálogo basta con servir el frontend; **para buscar con el perfumista IA
hace falta el backend**.

Necesitas Node.js, Python, una base de datos Postgres (por ejemplo en
[Supabase](https://supabase.com)) y una clave de Gemini, que se consigue en
<https://aistudio.google.com/apikey>.

### 1. Backend

```powershell
cd server
copy .env.example .env
npm install
```

En `server/.env`:

- Rellena `DATABASE_URL`, `JWT_SECRET` y `GEMINI_API_KEY`.
- Cambia `PORT` a `3001`, que es donde lo busca el frontend (el ejemplo trae
  `3000`).
- Deja en `CORS_ORIGINS` la dirección del frontend
  (`http://localhost:8000`, ya viene así).

```powershell
npm run start:dev
```

La clave de Gemini solo la usa el servidor. `server/.env` está ignorado por git.

### 2. Frontend

`index.html` tiene que servirse por HTTP para poder cargar
`data/catalog.json` (no funciona abriéndolo con `file://`). Desde la raíz:

```powershell
python -m http.server 8000
# o, sin caché del navegador:
python scripts/serve.py 8000
```

Abre <http://localhost:8000>.

En Windows, una vez configurado el backend, `./start.ps1` arranca las dos cosas
y abre el navegador.

## Preparar el catálogo (opcional)

Solo si quieres rehacerlo. **Ojo:** `ingest_parfumo.py` sobrescribe
`data/catalog.json` con perfumes solo de Parfumo, y estos pasos no garantizan
obtener el mismo catálogo que hay publicado. Guarda una copia antes.

### Parfumo

Dataset:
<https://www.kaggle.com/datasets/olgagmiufana1/parfumo-fragrance-dataset>
(requiere cuenta de Kaggle). El CSV va en `data/parfumo_data.csv`.

> Con la CLI de Kaggle:
> ```powershell
> kaggle datasets download -d olgagmiufana1/parfumo-fragrance-dataset -p data --unzip
> ```

```powershell
python scripts/ingest_parfumo.py
```

Opciones:

- `--min-votes 20` (por defecto): descarta perfumes con menos de N
  valoraciones, salvo que traigan perfumistas y notas de salida y de fondo.
  Subir para más calidad y menos volumen.
- `--limit 5000`: corta tras N perfumes (útil para iterar rápido).
- `--input PATH` / `--output PATH`: rutas alternativas.

El `catalog.json` del repositorio está marcado con `min_votes: 0`, es decir,
no se generó con el valor por defecto.

### Fragrantica

Dataset:
<https://www.kaggle.com/datasets/olgagmiufana1/fragrantica-com-fragrance-dataset>
(licencia CC BY-NC-SA). El CSV va en `data/fragrantica_dataset.csv` y no se
incluye en el repositorio.

```powershell
python scripts/add_perfumes_from_dataset.py --dry-run
python scripts/add_perfumes_from_dataset.py --write
python scripts/fix_gender.py --write
python scripts/dedupe_cross_source.py --write
```

Los tres scripts aceptan `--dry-run` para ver el resultado sin escribir.

### Imágenes

`ingest_parfumo.py` no añade imágenes. `fetch_images.py` las saca de Parfumo
(`og:image`):

```powershell
# Los 3000 primeros sin imagen, por calidad (≈50 min a 1 petición/s)
python scripts/fetch_images.py --limit 3000

# Todo lo que falte (varias horas)
python scripts/fetch_images.py
```

- Solo librería estándar de Python (sin `pip install`).
- Es **resumible**: al relanzarlo salta lo que ya tiene imagen.
- Guarda el progreso cada 100 perfumes.
- Sé respetuoso: no bajes `--delay` por debajo de 0.5 s.

Para dejarlo corriendo en otra máquina, copia `scripts/fetch_images.py` y
`data/catalog.json`, ejecuta `python fetch_images.py --catalog catalog.json` y
trae de vuelta el `catalog.json` actualizado.

## Flujo de búsqueda

1. **Preselección en el navegador** (`index.html`):
   - aplica los filtros (familia, género, temporada);
   - puntúa por coincidencias de la consulta con notas y acordes, y por
     calidad (valoración y número de votos);
   - se queda con un máximo de 80 candidatos.
2. **Backend**: recibe la consulta y los candidatos (`/api/recommendations/rank`)
   y se los pasa a Gemini.
3. **Gemini** elige, puntúa y razona hasta 8 recomendaciones.

Sin la preselección, mandar unos 44.600 perfumes en cada búsqueda no sería
viable.

## Schema del catálogo

```jsonc
{
  "id": "pf_…",
  "nombre": "Baccarat Rouge 540",
  "casa": "Maison Francis Kurkdjian",
  "año": 2014,
  "concentracion": "Eau de Parfum",
  "notas": {
    "salida":  ["azafrán", "jazmín"],
    "corazon": ["amaranto"],
    "fondo":   ["ámbar gris", "cedro"]
  },
  "familia":   "amaderada",
  "acordes":   ["amber", "sweet", "woody"],  // primeros 5 acordes de la fuente (Parfumo o Fragrantica), en minúsculas
  "temporada": ["otoño", "invierno", "primavera"],
  "genero":    "unisex",
  "perfumistas": ["Francis Kurkdjian"],
  "rating":    9.0,
  "rating_count": 12345,
  "url":       "https://www.parfumo.com/…",
  "similares_a": ["pf_…", "pf_…", "pf_…"]
}
```

## Licencia

- Código: licencia MIT (ver [`LICENSE`](LICENSE)). No cubre los datos.
- Datos: `data/catalog.json` se genera a partir de dos datasets de Kaggle
  publicados por olgagmiufana1, que no se incluyen en el repositorio y hay
  que descargar aparte:
  - [Parfumo Fragrance Dataset](https://www.kaggle.com/datasets/olgagmiufana1/parfumo-fragrance-dataset):
    consulta su licencia en Kaggle.
  - [Fragrantica.com Fragrance Dataset](https://www.kaggle.com/datasets/olgagmiufana1/fragrantica-com-fragrance-dataset),
    con licencia CC BY-NC-SA.
- Por la parte de Fragrantica, el catálogo incluido se distribuye con la
  misma licencia, CC BY-NC-SA: solo para uso no comercial, citando la fuente
  y compartiendo igual. Este proyecto es personal y educativo.
