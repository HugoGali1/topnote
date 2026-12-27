/**
 * Arranca la aplicación compilada contra la base de pruebas y habla con ella
 * por HTTP, con un tarro de cookies por "navegador".
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { baseEnv } from './env.mjs';
import { assertLocalTestDatabase } from './guard.mjs';

const { Client: PgClient } = createRequire(import.meta.url)('pg');
const MAIN = fileURLToPath(new URL('../../dist/main.js', import.meta.url));

export const PASSWORD = 'clave-de-prueba-1';
export const uniqueEmail = (tag = 'u') => `${tag}-${randomBytes(6).toString('hex')}@example.com`;

export function databaseUrl() {
  const url = process.env.TOPNOTE_TEST_DB;
  if (!url) throw new Error('Ejecuta las pruebas con `npm test` en server/, no con node --test.');
  return assertLocalTestDatabase(url);
}

function freePort() {
  return new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
}

export async function startApp(env = {}) {
  const url = assertLocalTestDatabase(env.DATABASE_URL ?? databaseUrl());
  const port = await freePort();
  const cwd = mkdtempSync(join(process.env.TOPNOTE_TEST_TMP ?? tmpdir(), 'topnote-app-'));
  const child = spawn(process.execPath, [MAIN], {
    cwd,
    env: {
      ...baseEnv(),
      JWT_SECRET: randomBytes(48).toString('hex'),
      CORS_ORIGINS: 'http://localhost:8000',
      // Opción ya existente del servidor. Aquí permite que cada "navegador" de
      // las pruebas tenga su IP (X-Forwarded-For) sin tocar los límites.
      TRUST_PROXY: 'true',
      ...env,
      DATABASE_URL: url,
      PORT: String(port),
      RUN_MIGRATIONS: 'false', // ya las ha aplicado test/run.mjs
    },
  });
  let logs = '';
  child.stdout.on('data', (d) => { logs += d; });
  child.stderr.on('data', (d) => { logs += d; });

  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const gone = new Promise((ok) => child.once('exit', ok));
      child.kill('SIGKILL');
      await gone;
    }
    rmSync(cwd, { recursive: true, force: true });
  };

  for (let i = 0; !logs.includes('listening on'); i++) {
    if (child.exitCode !== null || i > 200) {
      await stop();
      throw new Error(`El servidor no ha arrancado:\n${logs}`);
    }
    await sleep(50);
  }

  const base = `http://127.0.0.1:${port}/api`;

  /** Enlaces del registro local enviados a `email` con un parámetro dado. */
  const links = (email, param) => logs
    .split('EMAIL (driver=console, no enviado)')
    .filter((block) => block.includes(`Para:    ${email}\n`))
    .map((block) => block.match(new RegExp(`Enlace:\\s+(\\S*[?&]${param}=\\S+)`))?.[1])
    .filter(Boolean);

  return {
    base,
    stop,
    logs: () => logs,
    links,
    /** Último código enviado (`verify_token` o `reset_token`). */
    async code(email, param, expected = 1) {
      for (let i = 0; i < 100 && links(email, param).length < expected; i++) await sleep(20);
      const all = links(email, param);
      assert.equal(all.length, expected, `enlaces ${param} para ${email}`);
      return new URL(all.at(-1)).searchParams.get(param);
    },
    browser: () => new Browser(base),
  };
}

let nextIp = 0;
const newIp = () => `10.${(nextIp >> 16) & 255}.${(nextIp >> 8) & 255}.${++nextIp & 255}`;

export class Browser {
  constructor(base) {
    this.base = base;
    this.jar = new Map(); // nombre -> { value, path, attributes }
    this.ip = newIp();
  }

  cookie(name) {
    return this.jar.get(name)?.value;
  }

  clone() {
    const copy = new Browser(this.base);
    copy.jar = new Map(this.jar);
    return copy;
  }

  /** `csrf`: true usa la cookie, false no manda la cabecera, o un valor dado. */
  async request(method, path, body, { csrf = true, headers = {} } = {}) {
    const url = new URL(this.base + path);
    const send = { 'X-Forwarded-For': this.ip, ...headers };
    const cookies = [...this.jar]
      .filter(([, c]) => url.pathname.startsWith(c.path))
      .map(([name, c]) => `${name}=${c.value}`);
    if (cookies.length) send.Cookie = cookies.join('; ');
    const token = csrf === true ? this.cookie('tn_csrf') : csrf;
    if (token) send['X-CSRF-Token'] = token;
    if (body !== undefined) send['Content-Type'] = 'application/json';

    const res = await fetch(url, {
      method,
      headers: send,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attributes] = line.split(/;\s*/);
      const [name, value] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)];
      const path_ = attributes.find((a) => /^path=/i.test(a))?.slice(5) ?? '/';
      const expires = attributes.find((a) => /^expires=/i.test(a))?.slice(8);
      if (!value || (expires && new Date(expires) <= new Date())) this.jar.delete(name);
      else this.jar.set(name, { value, path: path_, attributes });
    }
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, setCookie: res.headers.getSetCookie() };
  }

  get(path, o) { return this.request('GET', path, undefined, o); }
  post(path, body, o) { return this.request('POST', path, body, o); }
  patch(path, body, o) { return this.request('PATCH', path, body, o); }
  delete(path, body, o) { return this.request('DELETE', path, body, o); }

  /** Registra una cuenta inventada y deja la sesión en este navegador. */
  async signup(extra = {}) {
    const account = { name: 'Persona de Prueba', email: uniqueEmail(), password: PASSWORD, ...extra };
    const res = await this.post('/auth/signup', account);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return { ...account, id: res.body.user.id };
  }

  login(email, password = PASSWORD) {
    return this.post('/auth/login', { email, password });
  }
}

export async function connectDb() {
  const client = new PgClient({ connectionString: databaseUrl() });
  await client.connect();
  return client;
}
