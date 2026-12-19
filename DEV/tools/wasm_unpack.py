#!/usr/bin/env python3
"""Decompress the ORIGINAL game wasm (needs: pip install brotli --break-system-packages).
Use an unpatched assets/*.wasm.unityweb (the one in the zip is original; importing maps replaces it in the browser, not on disk).
   python3 wasm_unpack.py [out=/tmp/game.wasm]"""
import brotli, glob, os, sys
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
src = glob.glob(root + '/assets/*.wasm.unityweb')[0]
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/game.wasm'
open(out, 'wb').write(brotli.decompress(open(src, 'rb').read())); print('wrote', out)
