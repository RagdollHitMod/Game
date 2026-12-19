#!/usr/bin/env python3
"""Make ONE self-contained html file (game + assets + editor inside).
   python3 DEV/tools/make_single.py [output.html]     (default: ../RagdollHit_single.html next to the project folder)
Run build.py first if you changed anything under DEV/."""
import base64, gzip, glob, os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(ROOT), 'RagdollHit_single.html')
s = open(ROOT + '/index.html', encoding='utf-8').read()
tags = ''.join('<script type="text/plain" data-rhfile="%s">%s</script>\n' % (os.path.basename(p), base64.b64encode(open(p, 'rb').read()).decode())
               for p in sorted(glob.glob(ROOT + '/assets/*')))
tags += '<script type="text/plain" id="rh-editor">%s</script>\n' % base64.b64encode(gzip.compress(open(ROOT + '/editor.html', 'rb').read(), 9, mtime=0)).decode()
a = '<script>window.__B64={};</script>'
assert s.count(a) == 1, 'index.html changed: marker not found'; s = s.replace(a, a + '\n' + tags)
o = "urls[name] = orig[name] = 'assets/' + name;"
n = """var el = document.querySelector('script[data-rhfile="' + name + '"]'), bin = atob(el.textContent), u8 = new Uint8Array(bin.length);
    for (var q = 0; q < bin.length; q++) u8[q] = bin.charCodeAt(q);
    urls[name] = orig[name] = URL.createObjectURL(new Blob([u8], { type: /js$/.test(name) ? 'text/javascript' : 'application/octet-stream' }));
    el.remove();"""
assert s.count(o) == 1, 'index.html changed: asset loader line not found'; s = s.replace(o, n)
open(out, 'w', encoding='utf-8').write(s); print('wrote', out, os.path.getsize(out) // 1024, 'KB')
