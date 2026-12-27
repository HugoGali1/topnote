# Top Note

Recomendador de perfumes: describes lo que buscas con tus palabras («algo
amaderado y cálido para el invierno»), la aplicación preselecciona 80
candidatos de su catálogo y **Google Gemini** elige hasta 8 y explica por qué
encajan. Tiene además catálogo con filtros, favoritos e historial.

Pruébalo en <https://hugogaliana.com/topnote>; la historia del proyecto está en
<https://hugogaliana.com/proyectos/top-note>.

## Dos modos, un repositorio

La web pública y el modo completo salen de la misma fuente, `src/`.

| | Web pública | Modo completo (hoy solo en local) |
|---|---|---|
| Catálogo | 5.000 perfumes, los más votados | 44.652 perfumes |
| Cuentas | no hay; favoritos e historial en tu navegador | registro, sesión, verificación y recuperación de contraseña |
| Gemini | función serverless (`api/`), clave en el servidor | backend NestJS, clave en `server/.env` |
| Se genera en | `public/topnote/` (en git) | `build/full/` (fuera de git) |

## Estructura

```
src/            fuente de la aplicación (app.jsx, index.html, logo)
public/topnote/ web pública generada y su catálogo; no se edita a mano
api/            función de recomendaciones de la web pública
server/         backend de las cuentas (NestJS y PostgreSQL)
data/           catálogo completo
scripts/        compilación, servidor local y preparación del catálogo
tests/          pruebas de la aplicación y de la función
assets/         logo
start.ps1       arranque del modo completo en Windows
```

React, Three.js y Framer Motion se cargan por CDN; el JSX se compila antes con
`npm run build`.

## Puesta en marcha

Requisitos:

- Node.js 22.18 o superior de la serie 22, o 24.11 o superior.
- Python 3.
- PostgreSQL 17 (en macOS, `brew install postgresql@17`; en Windows, el
  instalador de <https://www.postgresql.org/download/windows/>). Solo para el
  modo completo y las pruebas del backend.
- Una clave de [Gemini](https://aistudio.google.com/apikey), solo para buscar
  en el modo completo: todo lo demás funciona sin ella.

```sh
git clone https://github.com/HugoGali1/topnote.git
cd topnote
npm ci
```

### Ver la web pública en local

En macOS (en Windows, `python` en lugar de `python3`):

```sh
npm run build:public
python3 scripts/serve.py 8000 public
```

Abre <http://localhost:8000/topnote>. La búsqueda necesita la función de `api/`,
que este servidor estático no ejecuta; el resto funciona.

### Modo completo

En una terminal, el backend:

```sh
cd server
npm ci
npm run db:local
cp .env.example .env    # en Windows: copy .env.example .env
npm run start:dev
```

Antes del último paso, ajusta `JWT_SECRET` y, si quieres buscar,
`GEMINI_API_KEY` en `server/.env`. Cómo generarlos, los correos (en local los
enlaces salen en el registro) y el resto de opciones, en
[`server/README.md`](server/README.md).

En otra terminal, desde la raíz:

```sh
npm run start:full      # macOS
```

```powershell
npm run build:full      # Windows
python scripts/serve.py 8000 build/full
```

Si tenías abierta la web pública del apartado anterior, párala antes: usan el
mismo puerto.

Abre <http://localhost:8000/topnote> (con `localhost`; desde `127.0.0.1` la
sesión no se mantiene). En Windows, con el backend ya preparado, `./start.ps1`
arranca las dos partes.

## Comandos

| Comando (desde la raíz) | Qué hace |
|---|---|
| `npm run build` | compila los dos modos (`build:public` y `build:full`, uno solo) |
| `npm run start:full` | compila y sirve el modo completo (usa `python3`) |
| `npm run build:catalog` | rehace el catálogo público desde el completo (usa `python3`) |
| `npm test` | pruebas de la aplicación y de la función |
| `npm run test:server` | pruebas del backend, contra un Postgres temporal |
| `npm run test:all` | las dos |

Las pruebas no envían correo ni llaman a Gemini. Las del backend necesitan
`npm ci` en `server/`. Si cambias `src/`, ejecuta `npm run build` y sube
también `public/topnote/`: las pruebas fallan si no corresponde a su fuente.

## Preparar el catálogo (opcional)

El catálogo ya viene en el repositorio. Para rehacerlo, **guarda antes una
copia**: `ingest_parfumo.py` sobrescribe `data/catalog.json` con perfumes solo
de Parfumo, y estos pasos no garantizan obtener el mismo catálogo. El de ahora
está marcado con `min_votes: 0`, no con el valor por defecto.

Los dos datasets de Kaggle (enlazados en «Licencia», requieren cuenta) se
descargan a `data/parfumo_data.csv` y `data/fragrantica_dataset.csv`, que no se
incluyen en el repositorio.

```sh
python3 scripts/ingest_parfumo.py
python3 scripts/add_perfumes_from_dataset.py --write
python3 scripts/fix_gender.py --write
python3 scripts/dedupe_cross_source.py --write
npm run build:catalog
```

- `ingest_parfumo.py` admite `--min-votes N` (20 por defecto), `--limit N`,
  `--input` y `--output`. No añade imágenes.
- Los tres scripts siguientes aceptan `--dry-run` para probar sin escribir.
- `fetch_images.py` saca las imágenes de Parfumo (`--limit 3000` son unos
  50 minutos a una petición por segundo). Se puede interrumpir y relanzar; no
  bajes `--delay` de 0,5 s. Hay otros scripts de imágenes en `scripts/`.
- Si cambia el catálogo público, hay que actualizar la huella que vigila
  `tests/catalog.test.mjs`.

Cada perfume lleva `id`, `nombre`, `casa`, `año`, `concentracion`, `notas`
(`salida`, `corazon`, `fondo`), `familia`, `acordes`, `temporada`, `genero`,
`perfumistas`, `rating`, `rating_count`, `url`, `similares_a` y, si la tiene,
`imagen`.

## Licencia

- Código: licencia MIT (ver [`LICENSE`](LICENSE)). No cubre los datos.
- Datos: `data/catalog.json` (y su recorte en
  `public/topnote/data/catalog.json`) se genera a partir de dos datasets de
  Kaggle publicados por olgagmiufana1, que no se incluyen en el repositorio y
  hay que descargar aparte:
  - [Parfumo Fragrance Dataset](https://www.kaggle.com/datasets/olgagmiufana1/parfumo-fragrance-dataset):
    consulta su licencia en Kaggle.
  - [Fragrantica.com Fragrance Dataset](https://www.kaggle.com/datasets/olgagmiufana1/fragrantica-com-fragrance-dataset),
    con licencia CC BY-NC-SA.
- Por la parte de Fragrantica, el catálogo incluido se distribuye con la
  misma licencia, CC BY-NC-SA: solo para uso no comercial, citando la fuente
  y compartiendo igual. Este proyecto es personal y educativo.
