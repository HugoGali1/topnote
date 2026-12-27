# AGENTS.md

Top Note es un recomendador de perfumes. Este repositorio es su única fuente y
es público. Qué es, estructura y puesta en marcha: `README.md`; backend:
`server/README.md`.

## Dos modos, una fuente

`src/app.jsx` genera los dos; el indicador `__ACCOUNTS__` separa lo de cuentas.

- **Público** (`public/topnote/`, en git): sin cuentas, 5.000 perfumes. Es lo
  que se publica. Ninguna pantalla se duplica por modo.
- **Completo** (`build/full/`, fuera de git): con cuentas y el catálogo entero,
  solo en local.

## Comandos

`npm ci` en la raíz y en `server/`.

- `npm run build`: los dos modos (`build:public`, `build:full`).
- `npm run start:full`: modo completo en http://localhost:8000/topnote.
- `npm run build:catalog`: catálogo público desde el completo.
- `npm test`, `npm run test:server`, `npm run test:all`.

## No se edita a mano

`public/topnote/` (`app.js`, `index.html`, `assets/`, `data/catalog.json`) es
producto: sale de `src/` y del catálogo completo. Se cambia la fuente, se
ejecuta `npm run build` (o `build:catalog`) y se commitea el resultado: el
despliegue no compila.

`main` es producción: lo que llega a `main` se publica en
`hugogaliana.com/topnote`. Cada cambio va antes en una rama con su preview.

## No leer enteros

| Archivo | Cómo consultarlo |
|---|---|
| `src/app.jsx` | localizar con `grep -n` y leer por tramos |
| `public/topnote/app.js` | generado y minificado: no se lee |
| `data/catalog.json`, `public/topnote/data/catalog.json` | con un script (`node -e` o `python3 -c`) o `grep` |

## Reglas

- Código e identificadores en inglés; textos, comentarios y documentación en
  español.
- Ningún secreto en el repositorio. La clave de Gemini solo existe en el
  servidor, nunca en el navegador ni en lo publicado.
- Las pruebas nunca usan una base de datos remota; solo datos inventados.
- Límites de peso de la web pública, vigilados por las pruebas: `app.js`
  153.346 B (38.007 B con gzip) e `index.html` 8.504 B. Sin recursos nuevos de
  terceros. Si no caben, se pregunta.
- Base de datos: se añaden migraciones nuevas; nunca se editan las existentes.
- Commits `tipo(ámbito): descripción`, en español.

## Al terminar

`npm test` en verde. Si tocaste `server/` o las cuentas, `npm run test:all`.
