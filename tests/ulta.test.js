// node tests/ulta.test.js
const assert = require("assert"), U = require("../docs/core.js");
global.window = {}; global.Ulta = U; require("../docs/example.js");
const L = ["Joy", "Sadness", "Anger", "Fear"], pack = d => ({ texts: d.rows.map(r => r[0]), Y: L.map(l => d.rows.map(r => +(r[1] === l))) });
const a = pack(window.example.trusted()), b = pack(window.example.checked());
let r = U.audit(a, b, L); assert.equal(r.kind, "swap"); assert.deepEqual([r.swaps[0].i, r.swaps[0].j], [1, 2]);
r = U.audit(a, { texts: b.texts, Y: [0, 2, 1, 3].map(k => b.Y[k]) }, L); assert.equal(r.kind, "ok");
r = U.audit(a, { texts: b.texts, Y: [2, 0, 1, 3].map(k => b.Y[k]) }, L); assert.equal(r.kind, "swap"); assert.deepEqual([r.swaps[0].i, r.swaps[0].j], [0, 1]);
r = U.audit(a, { texts: b.texts, Y: [1, 0, 2, 3].map(k => b.Y[k]) }, L); assert.equal(r.kind, "mixed");
const mix = U.random(1), junk = b.texts.map(() => Math.floor(mix() * 4));
r = U.audit(a, { texts: b.texts, Y: L.map((_, k) => junk.map(j => +(j === k))) }, L); assert.notEqual(r.kind, "swap"); assert.notEqual(r.kind, "ok");
assert.throws(() => U.audit(a, a, L), /both files/);
const c = U.parseCSV('\uFEFFtext;label\r\n"a ""b"";\nc";joy\r\nd;\r\n'); assert.deepEqual(c, { header: ["text", "label"], rows: [['a "b";\nc', "joy"], ["d", ""]] });
assert.deepEqual(U.parseCSV(U.toCSV(["x", "y"], [['1,"2"', "z\nq"]])).rows, [['1,"2"', "z\nq"]]);
assert.deepEqual(U.bestOrder([[.1, .9, .2], [.2, .1, .9], [.9, .2, .1]]), [1, 2, 0]);
console.log("all checks passed");
