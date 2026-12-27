#!/usr/bin/env python3
"""Servidor estático de desarrollo para Top Note.

Igual que `python -m http.server` pero envía `Cache-Control: no-store`
en todas las respuestas, para que el navegador nunca sirva una versión
cacheada obsoleta del catálogo o del index.html durante el desarrollo.

Solo escucha en 127.0.0.1. /topnote sirve topnote/index.html sin redirigir,
como en la web publicada.

Uso:  python scripts/serve.py [puerto] [carpeta]   (por defecto 8000 y la actual)
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCacheHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        path, sep, query = self.path.partition('?')
        if path == '/topnote':
            self.path = '/topnote/index.html' + sep + query
        return super().send_head()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    directory = sys.argv[2] if len(sys.argv) > 2 else '.'
    handler = partial(NoCacheHandler, directory=directory)
    httpd = ThreadingHTTPServer(('127.0.0.1', port), handler)
    print(f'Top Note dev server (no-store) en http://localhost:{port}/topnote', flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        httpd.shutdown()


if __name__ == '__main__':
    main()
