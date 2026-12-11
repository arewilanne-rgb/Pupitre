#!/usr/bin/env python3
"""Generate NDK-like stub shared libraries (libc.so, libm.so, libdl.so) for aarch64 from bionic map files.

Only symbols visible to NDK apps on arm64 at the given minimum API level are exported, with their
version node (LIBC, LIBC_N, ...), so that linking with -z defs proves every libc symbol exists on that API.
"""
import os, re, subprocess, sys, pathlib

API = int(sys.argv[1]) if len(sys.argv) > 1 else 24
ROOT = pathlib.Path(os.environ.get('PUPITRE_TC', pathlib.Path.home() / 'pupitre-tc'))
OUT = ROOT / 'sys' / 'stubs'
OUT.mkdir(parents=True, exist_ok=True)
CODENAMES = {'G': 9, 'I': 14, 'J': 16, 'K': 19, 'L': 21, 'M': 23, 'N': 24, 'O': 26, 'P': 28, 'Q': 29, 'R': 30,
             'S': 31, 'T': 33, 'U': 34, 'V': 35, 'Baklava': 36, 'B': 36}
EXCLUDE = {'apex', 'systemapi', 'platform-only', 'future', 'llndk-deprecated'}


def level(v):
    v = v.strip()
    if v.isdigit():
        return int(v)
    return CODENAMES.get(v, 10_000)


def tags_ok(tags, inherited_intro):
    words = tags.split()
    intro = inherited_intro
    arches = {'arm', 'arm64', 'x86', 'x86_64', 'riscv64'}
    archs = [w for w in words if w in arches]
    if archs and 'arm64' not in archs:
        return False, False
    for w in words:
        if w in EXCLUDE:
            return False, False
        m = re.fullmatch(r'introduced(?:-arm64)?=(\S+)', w)
        if m:
            if w.startswith('introduced-') and not w.startswith('introduced-arm64'):
                continue
            intro = level(m.group(1))
        if w.startswith('introduced-arm64='):
            intro = level(w.split('=', 1)[1])
    if 'llndk' in words and not any(w.startswith('introduced') for w in words) and inherited_intro is None:
        # llndk-only symbols without an NDK introduction are not part of the NDK
        pass
    return (intro is None or intro <= API), ('var' in words)


def parse(path):
    text = pathlib.Path(path).read_text()
    nodes = []
    cur = None
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        m = re.match(r'^([A-Z0-9_]+)\s*\{\s*(?:#(.*))?$', line)
        if m:
            tags = m.group(2) or ''
            ok, _ = tags_ok(tags, None)
            intro = None
            mi = re.search(r'introduced(?:-arm64)?=(\S+)', tags)
            if mi:
                intro = level(mi.group(1))
            cur = {'name': m.group(1), 'ok': ok and not any(t in tags.split() for t in EXCLUDE) and m.group(1) not in ('LIBC_PRIVATE', 'LIBC_PLATFORM', 'LIBC_DEPRECATED'), 'intro': intro, 'syms': [], 'parent': None, 'global': True}
            nodes.append(cur)
            continue
        m = re.match(r'^\}\s*([A-Z0-9_]+)?\s*;', line)
        if m and cur:
            cur['parent'] = m.group(1)
            cur = None
            continue
        if cur is None:
            continue
        if line.startswith('global:'):
            cur['global'] = True
            continue
        if line.startswith('local:'):
            cur['global'] = False
            continue
        if line.startswith('#'):
            continue
        m = re.match(r'^([A-Za-z0-9_$.]+)\s*;\s*(?:#(.*))?$', line)
        if m and cur['global']:
            ok, var = tags_ok(m.group(2) or '', cur['intro'])
            if ok and cur['ok']:
                cur['syms'].append((m.group(1), var))
    return nodes


def build(name, maps, extra_needed=()):
    nodes = []
    for p in maps:
        nodes += parse(p)
    src, vs = [], []
    seen = set()
    for n in nodes:
        if not n['ok']:
            continue
        body = []
        for s, var in n['syms']:
            if s in seen:
                continue
            seen.add(s)
            src.append(f'{"char" if var else "void"} {s}{"[8];" if var else "(void){}"}')
            body.append(f'    {s};')
        vs.append(f'{n["name"]} {{\n  global:\n' + '\n'.join(body) + '\n}' + (f' {n["parent"]};' if n['parent'] else ';'))
    c = OUT / f'{name}.c'
    c.write_text('#pragma clang diagnostic ignored "-Weverything"\n' + '\n'.join(src) + '\n')
    v = OUT / f'{name}.map'
    v.write_text('\n'.join(vs) + '\n')
    subprocess.run(['clang', '--target=aarch64-linux-android%d' % API, '-fPIC', '-shared', '-nostdlib', '-fuse-ld=lld',
                    '-Wno-everything', '-fno-builtin', f'-Wl,--version-script={v}', f'-Wl,-soname,{name}.so',
                    '-Wl,--undefined-version', '-o', str(OUT / f'{name}.so'), str(c)], check=True)
    print(name, len(seen), 'symbols')


B = ROOT / 'bionic'
build('libc', [B / 'libc/libc.map.txt'])
build('libm', [B / 'libm/libm.map.txt'])
build('libdl', [B / 'libdl/libdl.map.txt'])


