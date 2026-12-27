/**
 * RF-56: las pruebas solo tocan bases de datos locales y con nombre de pruebas.
 * Se llama antes de conectar o migrar, venga la dirección de donde venga.
 */
import { createRequire } from 'node:module';

const { parse } = createRequire(import.meta.url)('pg-connection-string');

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const TEST_NAME = /^topnote_test(_[a-z0-9_]+)?$/;

export function assertLocalTestDatabase(url) {
  // El mensaje no repite la dirección: puede llevar la contraseña.
  const refuse = (why) => {
    throw new Error(`Las pruebas se niegan a usar esa base de datos: ${why}.`);
  };

  if (typeof url !== 'string' || !/^postgres(ql)?:\/\//.test(url)) refuse('no es una dirección postgres://');

  let parsed;
  let seen;
  try {
    parsed = new URL(url);
    seen = parse(url); // lo que de verdad va a usar el controlador `pg`
  } catch {
    refuse('la dirección no se entiende (¿varios hosts?)');
  }

  // El único parámetro admitido es ?host= con la carpeta de un socket, y solo
  // cuando la dirección no lleva otro host: cualquier otro puede redirigir.
  const params = [...parsed.searchParams.keys()];
  const socket = params.length === 1 && params[0] === 'host'
    && parsed.hostname === '' && parsed.searchParams.get('host').startsWith('/');
  if (params.length && !socket) refuse('lleva parámetros que pueden cambiar el destino');
  if (!socket && !LOCAL_HOSTS.has(parsed.hostname)) refuse('el host no es local');
  if (socket ? !seen.host?.startsWith('/') : !LOCAL_HOSTS.has(seen.host)) refuse('el host no es local');
  if (!TEST_NAME.test(seen.database ?? '')) refuse('el nombre de la base no es topnote_test o topnote_test_*');
  return url;
}
