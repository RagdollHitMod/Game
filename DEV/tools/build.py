#!/usr/bin/env python3
"""Build the editor and the importer from their source parts.

  python3 DEV/tools/build.py            -> writes ./editor.html and re-embeds DEV/py/*.py into ./index.html

editor.html = DEV/src/editor_core.html + every DEV/src/layers/*.html (sorted by name)
              + every DEV/mods/*.css and *.js (sorted)  + DEV/src/editor_tail.html
So: small changes go in a NEW file DEV/src/layers/NN_name.html or DEV/mods/name.js, not in the big core file.
"""
import sys, glob, os, json, re
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DEV = os.path.join(ROOT, 'DEV')
rd = lambda p: open(p, encoding='utf-8').read()

def build_editor(out=None):
    parts = [rd(os.path.join(DEV, 'src', 'editor_core.html'))]
    for f in sorted(glob.glob(os.path.join(DEV, 'src', 'layers', '*.html'))):
        parts.append(rd(f))
    for f in sorted(glob.glob(os.path.join(DEV, 'mods', '*.css'))):
        parts.append('<style data-mod="%s">\n%s\n</style>\n' % (os.path.basename(f), rd(f)))
    for f in sorted(glob.glob(os.path.join(DEV, 'mods', '*.js'))):
        parts.append('<script data-mod="%s">\ntry{\n%s\n}catch(e){console.warn("mod %s failed",e)}\n</script>\n' % (os.path.basename(f), rd(f), os.path.basename(f)))
    parts.append(rd(os.path.join(DEV, 'src', 'editor_tail.html')))
    out = out or os.path.join(ROOT, 'editor.html')
    open(out, 'w', encoding='utf-8').write(''.join(parts))
    print('wrote', out, os.path.getsize(out), 'bytes')

PYMARK = '<script type="application/json" id="rh-py">'
def embed_py(index=None):
    """Put DEV/py/<name>.py into the rh-py JSON of index.html (key = file name without .py)."""
    index = index or os.path.join(ROOT, 'index.html')
    s = rd(index); a = s.index(PYMARK) + len(PYMARK); b = s.index('</script>', a)
    data = json.loads(s[a:b]); n = 0
    for f in sorted(glob.glob(os.path.join(DEV, 'py', '*.py'))):
        k = os.path.basename(f)[:-3]
        if k not in data: print('  skip (not in index.html):', k); continue
        v = rd(f)
        if data[k] != v: data[k] = v; n += 1; print('  updated', k)
    if not n:
        print('python already up to date in', index); return
    # the page reads this JSON, so it must not contain a literal </script>
    js = json.dumps(data).replace('</', '<\\/')
    open(index, 'w', encoding='utf-8').write(s[:a] + js + s[b:])
    print('embedded', n, 'python file(s) into', index)

def extract_py(index=None):
    """Opposite of embed_py: write the importer's python out as DEV/py/*.py so you can edit it."""
    index = index or os.path.join(ROOT, 'index.html')
    s = rd(index); a = s.index(PYMARK) + len(PYMARK); b = s.index('</script>', a)
    data = json.loads(s[a:b]); os.makedirs(os.path.join(DEV, 'py'), exist_ok=True)
    for k, v in data.items():
        if isinstance(v, str):
            open(os.path.join(DEV, 'py', k + '.py'), 'w', encoding='utf-8').write(v); print('  wrote py/%s.py' % k)

def embed_online():
    """DEV/src/rhonline.js -> index.html + editor publish layer;  DEV/src/online_screen.js -> index.html (between the /*X_BEGIN*/ /*X_END*/ markers)."""
    jobs = [('RHONLINE', 'rhonline.js', ['index.html', 'DEV/src/layers/80_publish.html']), ('OLSCREEN', 'online_screen.js', ['index.html']), ('LSCSS', 'levelselect.css', ['index.html']), ('RHLIMBS', 'rhsync_limbs.js', ['index.html']), ('RHNET', 'rhnet.js', ['index.html']), ('LS2', 'levelselect2.js', ['index.html'])]
    for key, src, files in jobs:
        code = rd(os.path.join(DEV, 'src', src))
        assert '</script' not in code and '</style' not in code
        for f in files:
            path = os.path.join(ROOT, f); s = rd(path)
            a = s.index('/*%s_BEGIN*/' % key) + len('/*%s_BEGIN*/' % key); z = s.index('/*%s_END*/' % key)
            open(path, 'w', encoding='utf-8').write(s[:a] + '\n' + code + s[z:]); print('embedded', src, 'into', f)

if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if cmd in ('all', 'editor', 'online'): embed_online()
    if cmd in ('all', 'editor'): build_editor()
    if cmd in ('all', 'py'): embed_py()
    if cmd == 'extract': extract_py()
