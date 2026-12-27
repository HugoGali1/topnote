#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Top Note · Generar el catálogo público (5.000 perfumes)
=======================================================

El catálogo completo (data/catalog.json) no se publica: la web solo sirve
un recorte con los perfumes más votados.

Selección: más votos (rating_count) primero y, en empate, mejor rating.
El resto de empates conserva el orden del catálogo (ordenación estable),
así que dos ejecuciones dan exactamente el mismo archivo.

Se hace en Python porque así se generó el catálogo publicado: otro
lenguaje podría escribir los números de otra forma (8.0 como 8).

Uso:
    python3 scripts/build_public_catalog.py
    python3 scripts/build_public_catalog.py --output /ruta/catalog.json
"""
from __future__ import annotations
import argparse, json, sys
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'data' / 'catalog.json'
OUTPUT = ROOT / 'public' / 'topnote' / 'data' / 'catalog.json'

LIMIT = 5000
TRIMMED_FOR = 'demo pública en hugogaliana.com/topnote'


def rank_key(perfume: dict) -> tuple:
    # Sin votos o sin nota cuenta como 0; en negativo para ordenar de mayor a menor.
    return (-(perfume.get('rating_count') or 0), -(perfume.get('rating') or 0))


def build_public_catalog(catalog: dict) -> dict:
    perfumes = sorted(catalog['perfumes'], key=rank_key)[:LIMIT]
    # El orden de las claves forma parte del resultado: no cambiarlo.
    return {
        'version': catalog['version'],
        'generated_from': catalog['generated_from'],
        'count': len(perfumes),
        'min_votes': catalog['min_votes'],
        'perfumes': perfumes,
        'trimmed_for': TRIMMED_FOR,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description='Genera el catálogo público.')
    parser.add_argument('--output', type=Path, default=OUTPUT,
                        help='destino (por defecto public/topnote/data/catalog.json)')
    args = parser.parse_args()

    catalog = json.loads(SOURCE.read_text(encoding='utf-8'))
    public = build_public_catalog(catalog)
    text = json.dumps(public, ensure_ascii=False, separators=(',', ':'))

    args.output.parent.mkdir(parents=True, exist_ok=True)
    tmp = args.output.with_name(args.output.name + '.tmp')
    # En bytes para que Windows no toque nada al escribir.
    tmp.write_bytes(text.encode('utf-8'))
    tmp.replace(args.output)
    print(f"{public['count']} perfumes -> {args.output}")


if __name__ == '__main__':
    main()
