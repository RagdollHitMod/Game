#!/usr/bin/env python3
"""Print wasm functions from the .wat made by wasm_dis.js, or find callers.
   python3 wasm_fn.py game.wat 20139 [6091 ...]     print those functions
   python3 wasm_fn.py game.wat --callers 6091       which functions call 6091
   python3 wasm_fn.py game.wat --grep 'i32.store offset=92' 19900 20500   functions in a range containing text"""
import re, sys, bisect
t = open(sys.argv[1]).read()
starts = [m.start() for m in re.finditer(r'\n  \(func ', t)]
names = [int(re.match(r'\n  \(func \$f(\d+)', t[i:i + 40]).group(1)) for i in starts]
pos = {n: i for i, n in enumerate(names)}
def fn(n):
    i = pos[n]; return t[starts[i]:(starts[i + 1] if i + 1 < len(starts) else len(t))]
a = sys.argv[2:]
if a and a[0] == '--callers':
    for n in a[1:]:
        print(n, 'called from', sorted({names[bisect.bisect_right(starts, m.start()) - 1] for m in re.finditer(r'call \$f%s\n' % n, t)}))
elif a and a[0] == '--grep':
    lo, hi = int(a[2]), int(a[3])
    for n in range(lo, hi):
        if n in pos and a[1] in fn(n): print(n, len(fn(n)))
else:
    for n in a: print(fn(int(n)))
