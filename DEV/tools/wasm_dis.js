// Disassemble the game's wasm to text (one-time, ~1 min, makes a ~200 MB file).
//   npm i wabt brotli-free: use python for brotli. Usage:
//   python3 tools/wasm_unpack.py            -> writes /tmp/game.wasm from assets/*.wasm.unityweb
//   node --max-old-space-size=8000 tools/wasm_dis.js /tmp/game.wasm /tmp/game.wat
//   python3 tools/wasm_fn.py /tmp/game.wat 20139     -> prints one function
const fs = require('fs');
require('wabt')().then(w => {
  const m = w.readWasm(fs.readFileSync(process.argv[2]), {});
  m.generateNames(); m.applyNames();
  fs.writeFileSync(process.argv[3], m.toText({ foldExprs: false, inlineExport: false }));
  console.log('ok');
});
