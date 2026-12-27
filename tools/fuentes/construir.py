#!/usr/bin/env python3
"""Convierte las hojas de letras (texto.txt, titulo.txt) en fuentes de pixel .woff2.

Uso: python3 tools/fuentes/construir.py [carpeta]   (por defecto, fonts/)
Necesita fontTools y brotli: pip install fonttools brotli
"""
import os, sys, unicodedata
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

U = 100  # unidades de fuente por pixel

def lee(path, alto):
    out = {}
    L = [l.rstrip('\n') for l in open(path, encoding='utf-8')]
    i = 0
    while i < len(L):
        if not L[i].startswith('@'):
            i += 1; continue
        nombres = L[i][1:].split(); i += 1; filas = []
        while i < len(L) and L[i] and not L[i].startswith('@'):
            filas.append(L[i].split()); i += 1
        for k, n in enumerate(nombres):
            g = [f[k] for f in filas]
            w = max(len(x) for x in g)
            for x in g:
                if len(x) != w: raise SystemExit('ancho irregular en %r de %s: %s' % (n, path, g))
            out[n] = g + ['.' * w] * (alto - len(g))
    return out

def contornos(on):
    """traza el borde de un conjunto de pixeles; devuelve poligonos (sentido horario por fuera)"""
    E = {}
    def add(a, b): E.setdefault(a, []).append(b)
    for (x, y) in on:
        if (x, y - 1) not in on: add((x, y), (x + 1, y))
        if (x + 1, y) not in on: add((x + 1, y), (x + 1, y + 1))
        if (x, y + 1) not in on: add((x + 1, y + 1), (x, y + 1))
        if (x - 1, y) not in on: add((x, y + 1), (x, y))
    polys = []
    while E:
        ini = next(iter(E)); p = [ini]; cur = E[ini].pop()
        if not E[ini]: del E[ini]
        prev = ini
        while cur != ini:
            p.append(cur); op = E[cur]
            if len(op) > 1:  # esquina compartida: girar a la derecha para no unir pixeles en diagonal
                dx, dy = cur[0] - prev[0], cur[1] - prev[1]
                der = (cur[0] - dy, cur[1] + dx)
                nx = der if der in op else op[0]
            else: nx = op[0]
            op.remove(nx)
            if not op: del E[cur]
            prev, cur = cur, nx
        q = []
        n = len(p)
        for i in range(n):
            a, b, c = p[i - 1], p[i], p[(i + 1) % n]
            if (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) != 0: q.append(b)
        polys.append(q)
    return polys

MARCAS = {  # filas de arriba a abajo; se colocan sobre la letra dejando 1 pixel libre
    'agudo': ['..##', '.##.'], 'grave': ['##..', '.##.'], 'dieresis': ['##.##'], 'virgulilla': ['.##.##', '##.##.'],
    'circunflejo': ['.##.', '#..#'], 'anillo': ['.##.', '.##.'],
}
COMP = {'agudo': 'áéíóúýÁÉÍÓÚÝ', 'grave': 'àèìòùÀÈÌÒÙ', 'dieresis': 'äëïöüÿÄËÏÖÜ', 'virgulilla': 'ãñõÃÑÕ', 'circunflejo': 'âêîôûÂÊÎÔÛ'}

def compone(G, ch, marca, xh):
    base = unicodedata.normalize('NFD', ch)[0]
    if base == 'i' and 'ı' in G: g = G['ı']
    elif base in G: g = G[base]
    else: return None
    m = MARCAS[marca]; w = max(len(g[0]), len(m[0]))
    gx = (w - len(g[0])) // 2; mx = (w - len(m[0]) + (1 if marca == 'agudo' else 0)) // 2
    mx = max(0, min(mx, w - len(m[0])))
    top = 0
    while set(g[top]) == {'.'}: top += 1
    on = set((x + gx, y) for y, r in enumerate(g) for x, c in enumerate(r) if c == '#')
    for j, r in enumerate(m):
        for x, c in enumerate(r):
            if c == '#': on.add((x + mx, top - 1 - len(m) + j))
    return on, w

def construye(nombre, hoja, salida, cap, alto, aire, espacio, asc, desc, mayus=False):
    G = lee(hoja, alto)
    if '¡' not in G and '!' in G:
        n = cap
        for a, b in (('!', '¡'), ('?', '¿')):
            r = G[a][:n]; G[b] = [x[::-1] for x in r[::-1]] + ['.' * len(r[0])] * (alto - n)
    datos = {}
    for n, g in G.items():
        datos[n] = (set((x, y) for y, r in enumerate(g) for x, c in enumerate(r) if c == '#'), len(g[0]))
    for m, s in COMP.items():
        for ch in s:
            if ch in datos: continue
            r = compone(G, ch, m, None)
            if r: datos[ch] = r
    for a, b in (('ç', 'c'), ('Ç', 'C')):
        if b in datos:
            on, w = datos[b]; on = set(on); on |= {(w // 2, cap), (w // 2 + 1, cap), (w // 2, cap + 1), (w // 2 - 1, cap + 1)}; datos[a] = (on, w)
    if '−' not in datos and '-' in datos: datos['−'] = datos['-']
    for a, b in (('’', "'"), ('‘', "'"), ('“', '"'), ('”', '"')):
        if b in datos: datos[a] = datos[b]
    orden = ['.notdef', 'space']; cmap = {32: 'space', 160: 'space'}; gl = {}; adv = {}
    pen = TTGlyphPen(None); gl['.notdef'] = pen.glyph(); gl['space'] = TTGlyphPen(None).glyph()
    adv['.notdef'] = (espacio * U, 0); adv['space'] = (espacio * U, 0)
    for ch, (on, w) in sorted(datos.items()):
        if len(ch) != 1: raise SystemExit('nombre raro ' + ch)
        nom = 'u%04X' % ord(ch); pen = TTGlyphPen(None)
        for q in contornos(on):
            P = [(x * U, (cap - y) * U) for x, y in q]
            pen.moveTo(P[0]); [pen.lineTo(p) for p in P[1:]]; pen.closePath()
        orden.append(nom); gl[nom] = pen.glyph(); cmap[ord(ch)] = nom
        adv[nom] = ((w + aire) * U, min([x for x, y in on]) * U if on else 0)
    if mayus:
        for cp, nom in list(cmap.items()):
            lo = chr(cp).lower()
            if len(lo) == 1 and ord(lo) not in cmap: cmap[ord(lo)] = nom
    em = (asc + desc) * U
    fb = FontBuilder(em, isTTF=True); fb.setupGlyphOrder(orden); fb.setupCharacterMap(cmap); fb.setupGlyf(gl)
    fb.setupHorizontalMetrics(adv); fb.setupHorizontalHeader(ascent=asc * U, descent=-desc * U, lineGap=0)
    fb.setupNameTable(dict(familyName=nombre, styleName='Regular', uniqueFontIdentifier=nombre + ' 1', fullName=nombre, psName=nombre.replace(' ', ''), version='Version 1.0'))
    fb.setupOS2(version=4, sTypoAscender=asc * U, sTypoDescender=-desc * U, sTypoLineGap=0, usWinAscent=asc * U, usWinDescent=desc * U, sxHeight=6 * U, sCapHeight=cap * U, fsSelection=0x40 | 0x80)
    fb.setupPost(isFixedPitch=0); fb.font.flavor = 'woff2'; fb.save(salida)
    print(salida, os.path.getsize(salida), 'bytes', len(orden), 'glifos')

if __name__ == '__main__':
    aqui = os.path.dirname(os.path.abspath(__file__)); des = sys.argv[1] if len(sys.argv) > 1 else os.path.join(aqui, '..', '..', 'fonts')
    construye('Arena Texto', os.path.join(aqui, 'texto.txt'), os.path.join(des, 'arena-texto-1.woff2'), cap=8, alto=10, aire=1, espacio=4, asc=9, desc=3)
    construye('Arena Titulo', os.path.join(aqui, 'titulo.txt'), os.path.join(des, 'arena-titulo-1.woff2'), cap=10, alto=12, aire=1, espacio=5, asc=11, desc=3, mayus=True)
