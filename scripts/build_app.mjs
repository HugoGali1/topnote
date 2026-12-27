/**
 * Compila src/app.jsx y src/index.html en los dos modos de Top Note:
 *
 *   public    public/topnote/      sin cuentas; es lo que se publica y se commitea.
 *                                  El catálogo (data/) no se toca.
 *   full      build/full/topnote/  con cuentas y el catálogo completo; solo local,
 *                                  fuera de git.
 *
 * Uso: node scripts/build_app.mjs [public|full]   (sin argumento, los dos)
 */
import { transformSync } from '@babel/core';
import { minify } from 'terser';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'src', 'app.jsx');

export const MODES = {
  public: {
    accounts: false,
    catalog: join(root, 'public', 'topnote', 'data', 'catalog.json'),
    outDir: join(root, 'public', 'topnote'),
  },
  full: {
    accounts: true,
    catalog: join(root, 'data', 'catalog.json'),
    outDir: join(root, 'build', 'full', 'topnote'),
  },
};

/* Sustituye los dos indicadores de compilación por sus valores. */
const constants = (values) => ({ types: t }) => ({
  visitor: {
    ReferencedIdentifier(path) {
      if (Object.hasOwn(values, path.node.name)) {
        path.replaceWith(t.valueToNode(values[path.node.name]));
      }
    },
  },
});

async function compile(values) {
  /* runtime clásico: la página expone React como global (UMD), no hay imports */
  const { code } = transformSync(readFileSync(SRC, 'utf8'), {
    filename: SRC,
    presets: [['@babel/preset-react', { runtime: 'classic' }]],
    plugins: [constants(values)],
    compact: false,
    babelrc: false,
    configFile: false,
  });

  /* Primera pasada: solo quita lo que el modo deja sin uso (en el público, todo
     lo de cuentas). No mueve ni fusiona funciones: un componente de React
     metido dentro de otro cambiaría de identidad en cada render. */
  const { code: pruned } = await minify(code, {
    ecma: 2020,
    compress: {
      defaults: false,
      booleans: true,
      conditionals: true,
      dead_code: true,
      evaluate: true,
      side_effects: true,
      toplevel: true,
      unused: true,
    },
    mangle: false,
    format: { comments: false },
  });

  const { code: minified } = await minify(pruned, {
    ecma: 2020,
    compress: { passes: 2 },
    mangle: true,
    format: { comments: false },
  });
  return minified;
}

export async function build(mode, outDir = MODES[mode].outDir) {
  const { accounts, catalog } = MODES[mode];
  const js = await compile({
    __ACCOUNTS__: accounts,
    __CATALOG_BYTES__: statSync(catalog).size,
  });
  const version = createHash('sha256').update(js).digest('hex').slice(0, 8);

  let html = readFileSync(join(root, 'src', 'index.html'), 'utf8')
    .replace('__APP_VERSION__', version);
  /* Las rutas /_vercel/* solo existen en Vercel. */
  html = accounts
    ? html.replace(/<!-- solo-publico -->[\s\S]*?<!-- \/solo-publico -->\n/, '')
    : html.replace(/<!-- \/?solo-publico -->\n/g, '');

  mkdirSync(join(outDir, 'assets'), { recursive: true });
  writeFileSync(join(outDir, 'app.js'), js);
  writeFileSync(join(outDir, 'index.html'), html);
  copyFileSync(join(root, 'src', 'assets', 'logo.png'), join(outDir, 'assets', 'logo.png'));
  if (accounts) {
    mkdirSync(join(outDir, 'data'), { recursive: true });
    copyFileSync(catalog, join(outDir, 'data', 'catalog.json'));
  }
  return { js, html, version };
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) {
  const modes = process.argv[2] ? [process.argv[2]] : Object.keys(MODES);
  for (const mode of modes) {
    if (!MODES[mode]) throw new Error(`Modo desconocido: ${mode} (public o full)`);
    const { js, version } = await build(mode);
    console.log(`${mode.padEnd(6)} app.js ${Buffer.byteLength(js)} B  v=${version}`);
  }
}
