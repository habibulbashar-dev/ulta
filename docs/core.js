/* Ulta: the label audit, in plain JavaScript. Runs in a page, a worker or Node.
   Steps: text -> TF-IDF -> one linear SVM per label on the reference -> scores for the
   checked dataset -> AUC matrix -> swap margins with bootstrap intervals. */
(function (root) {
  "use strict";
  const WORD = /[\p{L}\p{M}]+|[!?]+|\p{Extended_Pictographic}/gu;
  const clean = t => String(t).normalize("NFC").replace(/[\u200c\u200d]/g, "").toLowerCase();
  const key = t => (clean(t).match(/[\p{L}\p{M}]+/gu) || []).join("");

  function random(seed) {
    return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ---------- CSV ---------- */
  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, "");
    const first = text.slice(0, 5000).replace(/"[^"]*"/g, "").split(/\r?\n/)[0];
    const sep = [",", "\t", ";"].map(s => [first.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1];
    const rows = []; let row = [], cell = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c;
      } else if (c === '"' && cell === "") quoted = true;
      else if (c === sep) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = ""; if (row.length > 1 || row[0] !== "") rows.push(row); row = [];
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    const header = (rows.shift() || []).map((h, i) => h.trim() || "column " + (i + 1));
    return { header, rows: rows.map(r => header.map((_, i) => r[i] === undefined ? "" : r[i])) };
  }
  const toCSV = (header, rows) => "\uFEFF" + [header, ...rows].map(r => r.map(v => /[",\r\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(",")).join("\r\n");

  /* ---------- features ---------- */
  function wordGrams(t) {
    const w = t.match(WORD) || [], out = w.slice();
    for (let i = 1; i < w.length; i++) out.push(w[i - 1] + " " + w[i]);
    return out;
  }
  function charGrams(t) {
    const out = [];
    for (const raw of t.split(/\s+/)) {
      if (!raw) continue;
      const w = Array.from(" " + raw + " ");
      for (let n = 2; n <= 5; n++) {
        let o = 0; out.push(w.slice(0, n).join(""));
        while (o + n < w.length) { o++; out.push(w.slice(o, o + n).join("")); }
        if (o === 0) break;
      }
    }
    return out;
  }
  const count = list => { const m = new Map(); for (const g of list) m.set(g, (m.get(g) || 0) + 1); return m; };

  function vectorizer(texts, grams, minDf, offset) {
    const df = new Map();
    for (const t of texts) for (const g of new Set(grams(clean(t)))) df.set(g, (df.get(g) || 0) + 1);
    const vocab = new Map(), idf = []; let k = 0;
    for (const [g, n] of df) if (n >= minDf) { vocab.set(g, k++); idf.push(Math.log((1 + texts.length) / (1 + n)) + 1); }
    return {
      size: k,
      push(t, I, V) {
        const at = V.length; let sum = 0;
        for (const [g, n] of count(grams(clean(t)))) {
          const j = vocab.get(g); if (j === undefined) continue;
          const v = (1 + Math.log(n)) * idf[j]; I.push(j + offset); V.push(v); sum += v * v;
        }
        const s = Math.sqrt(sum) || 1; for (let i = at; i < V.length; i++) V[i] /= s;
      }
    };
  }
  function matrix(texts, vecs) {
    const P = new Int32Array(texts.length + 1), I = [], V = [];
    texts.forEach((t, r) => { for (const v of vecs) v.push(t, I, V); P[r + 1] = I.length; });
    return { P, I: Int32Array.from(I), V: Float32Array.from(V) };
  }

  /* ---------- linear SVM, squared hinge, balanced classes: dual coordinate descent ---------- */
  function svm(X, y, dim, C, rand) {
    const n = y.length, w = new Float64Array(dim + 1), a = new Float64Array(n), Q = new Float64Array(n);
    let pos = 0; for (const v of y) pos += v;
    const Cp = C * n / (2 * pos), Cn = C * n / (2 * (n - pos)), order = Int32Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < n; i++) { let s = 1; for (let p = X.P[i]; p < X.P[i + 1]; p++) s += X.V[p] * X.V[p]; Q[i] = s + 1 / (2 * (y[i] ? Cp : Cn)); }
    for (let it = 0; it < 200; it++) {
      let worst = 0;
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
      for (const i of order) {
        const s = y[i] ? 1 : -1; let f = w[dim];
        for (let p = X.P[i]; p < X.P[i + 1]; p++) f += w[X.I[p]] * X.V[p];
        const G = s * f - 1 + a[i] / (2 * (y[i] ? Cp : Cn)), PG = a[i] === 0 ? Math.min(G, 0) : G;
        if (Math.abs(PG) > worst) worst = Math.abs(PG);
        if (PG !== 0) {
          const old = a[i]; a[i] = Math.max(old - G / Q[i], 0); const d = (a[i] - old) * s;
          for (let p = X.P[i]; p < X.P[i + 1]; p++) w[X.I[p]] += d * X.V[p];
          w[dim] += d;
        }
      }
      if (worst < 0.005) break;
    }
    return w;
  }
  function decide(X, w, dim) {
    const n = X.P.length - 1, out = new Float64Array(n);
    for (let i = 0; i < n; i++) { let f = w[dim]; for (let p = X.P[i]; p < X.P[i + 1]; p++) f += w[X.I[p]] * X.V[p]; out[i] = f; }
    return out;
  }

  /* ---------- the audit ---------- */
  /* A[j][k]: how well the reference's score for label k picks out rows marked j. Weights make bootstraps cheap. */
  function aucMatrix(Y, S, orders, W) {
    const K = S.length, n = W.length, A = Y.map(() => new Array(K).fill(0.5));
    let total = 0; const pos = Y.map(y => { let s = 0; for (let i = 0; i < n; i++) if (y[i]) s += W[i]; return s; });
    for (let i = 0; i < n; i++) total += W[i];
    for (let k = 0; k < K; k++) {
      const o = orders[k], s = S[k], below = new Float64Array(K), sum = new Float64Array(K), tie = new Float64Array(K);
      let all = 0;
      for (let i = 0; i < n;) {
        let j = i, w = 0; tie.fill(0);
        while (j < n && s[o[j]] === s[o[i]]) { const r = o[j++]; w += W[r]; for (let l = 0; l < K; l++) if (Y[l][r]) tie[l] += W[r]; }
        for (let l = 0; l < K; l++) if (tie[l]) { sum[l] += tie[l] * ((all - below[l]) + (w - tie[l]) / 2); below[l] += tie[l]; }
        all += w; i = j;
      }
      for (let l = 0; l < K; l++) { const neg = total - pos[l]; if (pos[l] && neg) A[l][k] = sum[l] / (pos[l] * neg); }
    }
    return A;
  }
  const margin = (A, i, j) => (A[i][j] + A[j][i] - A[i][i] - A[j][j]) / 2;

  /* Best one-to-one reading of the names: exact, by dynamic programming over subsets. */
  function bestOrder(A) {
    const K = A.length, N = 1 << K, best = new Float64Array(N).fill(-1), from = new Int8Array(N); best[0] = 0;
    for (let m = 0; m < N; m++) {
      if (best[m] < 0) continue;
      let r = 0; for (let x = m; x; x &= x - 1) r++;
      if (r === K) continue;
      for (let k = 0; k < K; k++) if (!(m >> k & 1)) { const v = best[m] + A[r][k], q = m | 1 << k; if (v > best[q]) { best[q] = v; from[q] = k; } }
    }
    const out = new Array(K); for (let m = N - 1, r = K - 1; r >= 0; r--) { out[r] = from[m]; m ^= 1 << from[m]; }
    return out;
  }

  /* ref, tgt: {texts: [...], Y: [one 0/1 array per label]}, with labels in the same order. */
  function audit(ref, tgt, labels, opt = {}) {
    const say = opt.progress || (() => {}), B = opt.bootstraps || 300, K = labels.length;
    say(0.02, "Looking for comments that are in both files");
    const seen = new Set(ref.texts.map(key)), keep = tgt.texts.map((t, i) => { const q = key(t); return q && !seen.has(q) ? i : -1; }).filter(i => i >= 0);
    const texts = keep.map(i => tgt.texts[i]), Y = tgt.Y.map(y => Uint8Array.from(keep, i => y[i]));
    if (texts.length < 20) throw Error("Only " + texts.length + " comments are left after removing the ones that are in both files. Choose two different datasets");
    say(0.08, "Reading the words in the trusted dataset");
    const a = vectorizer(ref.texts, wordGrams, 2, 0), b = vectorizer(ref.texts, charGrams, 3, a.size), dim = a.size + b.size;
    say(0.25, "Turning comments into numbers");
    const Xr = matrix(ref.texts, [a, b]); say(0.38, "Turning comments into numbers"); const Xt = matrix(texts, [a, b]);
    const S = labels.map((l, k) => { say(0.45 + 0.4 * k / K, "Learning “" + l + "” from the trusted dataset"); return decide(Xt, svm(Xr, ref.Y[k], dim, 0.1, random(7 + k)), dim); });
    say(0.87, "Comparing the names");
    const n = texts.length, orders = S.map(s => Int32Array.from({ length: n }, (_, i) => i).sort((x, y) => s[x] - s[y]));
    const A = aucMatrix(Y, S, orders, new Float64Array(n).fill(1)), pairs = [];
    for (let i = 0; i < K; i++) for (let j = i + 1; j < K; j++) pairs.push({ i, j, margin: margin(A, i, j), draws: [] });
    const rand = random(11), W = new Float64Array(n);
    for (let q = 0; q < B; q++) {
      W.fill(0); for (let i = 0; i < n; i++) W[Math.floor(rand() * n)]++;
      const D = aucMatrix(Y, S, orders, W); for (const p of pairs) p.draws.push(margin(D, p.i, p.j));
      if (q % 25 === 0) say(0.88 + 0.11 * q / B, "Checking how sure the answer is");
    }
    for (const p of pairs) { p.draws.sort((x, y) => x - y); p.low = p.draws[Math.floor(0.025 * B)]; p.high = p.draws[Math.ceil(0.975 * B) - 1]; delete p.draws; }
    pairs.sort((x, y) => y.margin - x.margin);
    const order = bestOrder(A);
    /* a few rows marked j that sound most like label k, so a person can judge */
    const proof = (j, k) => Array.from(orders[k]).reverse().filter(r => Y[j][r] && labels.every((_, l) => l === j || !Y[l][r]) && texts[r].length < 160).slice(0, 3).map(r => texts[r]);
    for (const p of pairs) if (p.low > 0) p.proof = [proof(p.i, p.j), proof(p.j, p.i)];
    return { labels, A, pairs, order, rows: n, dropped: tgt.texts.length - n, refRows: ref.texts.length, counts: Y.map(y => y.reduce((s, v) => s + v, 0)), ...verdict(A, pairs, order, n) };
  }

  /* swap: a pair crosses, and its whole interval is above zero.  mixed: names moved round in a longer chain.
     ok: every pair is clearly below zero.  weak: the reference cannot tell the labels apart.  unsure: the rest. */
  function verdict(A, pairs, order, n) {
    const weak = A.map((r, i) => i).filter(i => Math.max(...A[i]) < 0.6);
    const swaps = pairs.filter(p => p.low > 0 && order[p.i] === p.j && order[p.j] === p.i && !weak.includes(p.i) && !weak.includes(p.j));
    const moved = order.map((k, j) => j).filter(j => order[j] !== j), inPair = new Set(swaps.flatMap(p => [p.i, p.j]));
    let kind = "unsure";
    if (swaps.length) kind = "swap";
    else if (moved.length > 2 && pairs.some(p => p.low > 0) && !moved.some(j => weak.includes(j))) kind = "mixed";
    else if (!moved.length && pairs.every(p => p.high < 0) && !weak.length) kind = "ok";
    else if (weak.length >= A.length - 1) kind = "weak";
    return { kind, swaps, weak, moved: moved.filter(j => !inPair.has(j)), small: n < 400 };
  }

  const api = { parseCSV, toCSV, audit, aucMatrix, bestOrder, margin, verdict, key, clean, charGrams, wordGrams, random };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Ulta = api;
  /* inside a worker */
  if (typeof WorkerGlobalScope !== "undefined" && root instanceof WorkerGlobalScope) root.onmessage = e => {
    try { const { ref, tgt, labels } = e.data; root.postMessage({ done: audit(ref, tgt, labels, { progress: (p, t) => root.postMessage({ p, t }) }) }); }
    catch (x) { root.postMessage({ error: String(x && x.message || x) }); }
  };
})(typeof self !== "undefined" ? self : globalThis);
