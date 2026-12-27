/**
 * Entorno de los procesos que arrancan las pruebas: explícito, sin heredar nada
 * de la terminal ni de un server/.env (los procesos arrancan en una carpeta
 * vacía, así que no hay .env que leer).
 */
export function baseEnv() {
  return { PATH: process.env.PATH ?? '', TZ: 'UTC' };
}
