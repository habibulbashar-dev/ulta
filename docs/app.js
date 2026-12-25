{
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const LIMIT = 25000, MIN = 10, MAX_LABELS = 12;
const SAME = [["joy", "happy", "happiness"], ["sadness", "sad"], ["anger", "angry"], ["fear", "scared"], ["surprise", "surprised"], ["positive", "pos"], ["negative", "neg"], ["love", "loving"]];

/* ---------- hero ---------- */
{
  const r = Ulta.random(4), chilli = [], drops = [];
  for (let row = 0; row < 9; row++) for (let c = 0; c < 5; c++) {
    const x = 34 + c * 37 + (row % 2) * 9, y = 116 + row * 25, a = Math.round(r() * 130 - 65);
    chilli.push(`<g transform="translate(${x} ${y}) rotate(${a})"><path d="M-22 0Q-4-13 17-6q9 5 1 9Q-3 10-22 0z" fill="${r() < 0.5 ? "#c42d1c" : "#e0482f"}"/><path d="M17-3q8-2 9-9" stroke="#3f7a2a" stroke-width="4" fill="none" stroke-linecap="round"/></g>`);
    drops.push(`<path transform="translate(${x} ${y})" d="M0-16Q12 1 12 7A12 12 0 0 1-12 7Q-12 1 0-16z" fill="${r() < 0.5 ? "#2443a8" : "#4b6fe0"}"/>`);
  }
  $("chilli").innerHTML = chilli.join(""); $("drops").innerHTML = drops.join("");
  $("flip").onclick = () => {
    const right = $("jars").classList.toggle("right");
    $("flip").textContent = right ? "Swap the labels" : "Put the labels right";
    $("jars").setAttribute("aria-label", right ? "Two jars. The red chillies are labelled Anger and the blue drops are labelled Sadness." : "Two jars. The jar of red chillies carries the label Sadness and the jar of blue drops carries the label Anger.");
  };
}

/* ---------- files ---------- */
const sets = {};
const note = (t, bad) => { $("note").textContent = t; $("note").classList.toggle("bad", !!bad); };
const names = s => s.binary ? s.flags.map(i => s.data.header[i]) : [...new Set(s.data.rows.flatMap(r => split(r[s.label])))];
const split = v => String(v).split(/[|;]/).map(x => x.trim()).filter(Boolean);

function guess(data) {
  const sample = data.rows.slice(0, 2000), cols = data.header.map((h, i) => {
    const v = sample.map(r => r[i].trim()), d = new Set(v);
    return { i, h, long: v.reduce((s, x) => s + x.length, 0) / (v.length || 1), kinds: d.size, flag: d.size === 2 && [...d].every(x => /^[01](\.0)?$/.test(x)), number: v.every(x => x === "" || !isNaN(x)) };
  });
  const text = cols.filter(c => !c.number).sort((a, b) => b.long - a.long)[0] || cols[0], flags = cols.filter(c => c.flag).map(c => c.i);
  const rest = cols.filter(c => c !== text && c.kinds > 1 && c.kinds <= 40);
  const label = rest.find(c => /label|class|emotion|sentiment|categor|target/i.test(c.h) && !c.number) || rest.find(c => !c.number) || rest[0] || cols.find(c => c !== text) || text;
  return { data, text: text.i, label: label.i, flags, binary: flags.length > 1 };
}

function panel(id) {
  const box = $(id), input = el("input", { type: "file", accept: ".csv,.tsv,.txt,text/csv" }), title = el("b", { textContent: "Choose a CSV file" }), sub = el("span", { textContent: "or drop it here" });
  const drop = el("label", { className: "drop" }, input, title, sub), pick = el("div", { className: "pick", hidden: true });
  box.append(drop, pick);
  const open = async file => {
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) return note("That is an Excel file. Save it as CSV first, then choose it here.", true);
    try { const d = Ulta.parseCSV(await file.text()); note(""); show(d, file.name); } catch { note("That file could not be read. Is it a CSV saved as UTF-8?", true); }
  };
  input.onchange = () => { open(input.files[0]); input.value = ""; };
  for (const t of ["dragenter", "dragover"]) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); });
  for (const t of ["dragleave", "drop"]) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); });
  drop.addEventListener("drop", e => open(e.dataTransfer.files[0]));
  function show(data, name, example) {
    if (data.header.length < 2 || data.rows.length < 20) return note(`${name} needs a text column, a label column and at least 20 rows.`, true);
    const s = sets[id] = guess(data); s.name = name; s.example = !!example;
    title.textContent = name; sub.textContent = `${data.rows.length.toLocaleString("en")} rows. Choose another file`;
    const text = el("select", { id: id + "Text" }, ...data.header.map((h, i) => el("option", { value: i, textContent: h })));
    const lab = el("select", { id: id + "Label" }, ...(s.flags.length > 1 ? [el("option", { value: "flags", textContent: `${s.flags.length} columns of 0 and 1` })] : []), ...data.header.map((h, i) => el("option", { value: i, textContent: h })));
    text.value = s.text; lab.value = s.binary ? "flags" : s.label;
    text.onchange = () => { s.text = +text.value; stale(); };
    lab.onchange = () => { s.binary = lab.value === "flags"; if (!s.binary) s.label = +lab.value; stale(); match(); };
    pick.replaceChildren(el("label", { className: "f" }, "Text is in", text), el("label", { className: "f" }, "Labels are in", lab)); pick.hidden = false;
    stale(); match();
  }
  return show;
}
const stale = () => { run++; $("result").hidden = true; $("bar").hidden = true; $("run").disabled = false; };
let run = 0;
const load = { trusted: panel("trusted"), checked: panel("checked") };

/* ---------- label names ---------- */
const labelsOf = s => { const flags = s.binary ? s.flags : null, all = names(s); return { all, of: r => flags ? flags.filter(i => +r[i] === 1).map(i => s.data.header[i]) : split(r[s.label]) }; };
const plain = v => { v = v.toLowerCase().trim(); return (SAME.find(g => g.includes(v)) || [v])[0]; };
function match() {
  $("match").hidden = true; const a = sets.trusted, b = sets.checked; if (!a || !b) return;
  const A = names(a), B = names(b);
  if (A.length > 40 || B.length > 40) return note(`The label column in ${A.length > 40 ? a.name : b.name} has more than 40 different values. Choose another column.`, true);
  note("");
  $("names").replaceChildren(...B.map((n, k) => {
    const s = el("select", { id: "name" + k }, el("option", { value: "", textContent: "Leave out" }), ...A.map(x => el("option", { value: x, textContent: x })));
    s.dataset.name = n; s.value = A.find(x => plain(x) === plain(n)) || ""; s.onchange = stale;
    return el("label", { className: "f" }, `“${n}” is the same as`, s);
  }));
  $("match").hidden = false;
}

/* ---------- run ---------- */
function gather() {
  const a = sets.trusted, b = sets.checked;
  if (!a || !b) throw Error(a ? "Choose the dataset to check." : "Choose a dataset you trust first.");
  let pairs = [...$("names").querySelectorAll("select")].filter(s => s.value).map(s => [s.dataset.name, s.value]);
  if (new Set(pairs.map(p => p[1])).size < pairs.length) throw Error("Two names are matched to the same trusted label. Each one can be used once.");
  const take = (s, side) => {
    const L = labelsOf(s); let rows = s.data.rows.filter(r => r[s.text].trim()); const cut = rows.length > LIMIT;
    if (cut) { const r = Ulta.random(5); for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; } rows = rows.slice(0, LIMIT); }
    const marks = rows.map(r => new Set(L.of(r)));
    return { texts: rows.map(r => r[s.text]), cut, y: p => marks.map(m => m.has(p[side]) ? 1 : 0) };
  };
  const R = take(a, 1), T = take(b, 0), sum = y => y.reduce((x, v) => x + v, 0), few = [];
  const kept = pairs.map(p => ({ p, r: R.y(p), t: T.y(p) })).filter(q => { const n = [sum(q.r), sum(q.t)], ok = Math.min(...n) >= MIN && n[0] < R.texts.length && n[1] < T.texts.length; if (!ok) few.push(q.p[0]); return ok; });
  if (kept.length < 2) throw Error(few.length ? `At least two shared labels with ${MIN} comments each are needed. Too few for: ${few.join(", ")}.` : "Match at least two label names.");
  if (kept.length > MAX_LABELS) throw Error(`That is ${kept.length} labels. Leave some out: the limit is ${MAX_LABELS}.`);
  return { ref: { texts: R.texts, Y: kept.map(q => q.r) }, tgt: { texts: T.texts, Y: kept.map(q => q.t) }, labels: kept.map(q => q.p[0]), few, cut: R.cut || T.cut };
}
function work(job, progress) {
  const here = () => new Promise((ok, no) => setTimeout(() => { try { ok(Ulta.audit(job.ref, job.tgt, job.labels)); } catch (e) { no(e); } }, 60));
  return new Promise((ok, no) => {
    let w; try { w = new Worker("core.js"); } catch { return here().then(ok, no); }
    w.onmessage = ({ data }) => { if (data.done) { w.terminate(); ok(data.done); } else if (data.error) { w.terminate(); no(Error(data.error)); } else progress(data.p, data.t); };
    w.onerror = () => { w.terminate(); here().then(ok, no); };
    w.postMessage({ ref: job.ref, tgt: job.tgt, labels: job.labels });
  });
}
async function start(focus) {
  let job; try { job = gather(); } catch (e) { return note(e.message, true); }
  stale(); const me = run; $("run").disabled = true; $("bar").hidden = false; $("bar").value = 0; note("Starting");
  try {
    const r = await work(job, (p, t) => { if (me === run) { $("bar").value = p; note(t); } });
    if (me !== run) return;
    note(""); $("bar").hidden = true; report(r, job); $("result").hidden = false; if (focus) { $("result").focus({ preventScroll: true }); $("result").scrollIntoView({ block: "start" }); }
  } catch (e) { if (me === run) { $("bar").hidden = true; note((e.message || "The check stopped. A smaller file may work") + ".", true); } }
  if (me === run) $("run").disabled = false;
}
$("run").onclick = () => start(true);
const example = () => { load.trusted(window.example.trusted(), "Example, set 1", true); load.checked(window.example.checked(), "Example, set 2", true); };
$("demo").onclick = () => { example(); start(true); };

/* ---------- show ---------- */
function grid(labels, A, crossed = []) {
  const dark = v => Math.abs(v - 0.5) > 0.2;
  const td = (v, i, k) => { const c = el("td", { textContent: v.toFixed(2) }), s = Math.min(1, Math.abs(v - 0.5) / 0.35); c.style.background = `color-mix(in oklab, ${v > 0.5 ? "#2443a8" : "#d98a4a"} ${Math.round(s * 100)}%, light-dark(#f1ebe4,#3a2a20))`; if (v > 0.5 && dark(v)) c.style.color = "#fff"; if (v <= 0.5 && dark(v)) c.style.color = "#2a1408"; if (crossed.some(p => (p.i === i && p.j === k) || (p.i === k && p.j === i))) c.className = "x"; return c; };
  const head = el("tr", {}, el("th", { textContent: "Marked as" }), ...labels.map(l => el("th", { scope: "col", textContent: l, title: "Sounds like " + l })));
  const t = el("table", { className: "grid" }, el("caption", { className: "hint", textContent: "Across: what the comments sound like" }), el("thead", {}, head), el("tbody", {}, ...labels.map((l, i) => el("tr", {}, el("th", { scope: "row", textContent: l, title: l }), ...labels.map((_, k) => td(A[i][k], i, k))))));
  if (labels.length > 6) { t.style.minWidth = 90 + labels.length * 62 + "px"; }
  return el("div", { className: "scroll" }, t);
}
const and = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
function report(r, job) {
  const L = r.labels, out = [], P = (t, c = "") => out.push(el("p", { textContent: t, className: c })), H = (t, c = "") => out.push(el("h3", { textContent: t, className: c }));
  if (sets.checked.example) P("Example with made-up comments, where two names were exchanged on purpose.", "hint");
  if (r.kind === "swap") {
    H(and(r.swaps.map(p => `${L[p.i]} and ${L[p.j]}`)) + (r.swaps.length > 1 ? " look like exchanged pairs." : " look exchanged."), "swap");
    for (const p of r.swaps) P(`Comments marked ${L[p.i]} sound like ${L[p.j]}, and the other way round. The exchanged names fit better by ${p.margin.toFixed(2)} (95% interval ${p.low.toFixed(2)} to ${p.high.toFixed(2)}).`);
    P("Read the comments below before you change anything. This shows that the two files disagree, not which one is wrong.");
  } else if (r.kind === "mixed") { H("Several names look moved around.", "swap"); P("Best reading: " + r.moved.map(j => `${L[j]} sounds like ${L[r.order[j]]}`).join("; ") + "."); }
  else if (r.kind === "ok") { H("The names agree."); P("Every label in the checked file fits its own name better than any exchange. Single comments can still be labelled wrongly."); }
  else if (r.kind === "weak") { H("The two datasets are too different to compare."); P("The model from the trusted file cannot recognise these labels in the other file. Try a trusted dataset on a closer topic or in the same language."); }
  else { H("No clear answer."); P("No exchange stands out, but the names do not all fit clearly either. More comments, or another trusted dataset, may settle it."); const p = r.pairs[0]; P(`Closest pair: ${L[p.i]} and ${L[p.j]}, margin ${p.margin.toFixed(2)} (${p.low.toFixed(2)} to ${p.high.toFixed(2)}). Above zero would point to an exchange.`); }
  if (r.weak.length && r.kind !== "weak") P(`Not judged, because the trusted model barely recognises ${r.weak.length > 1 ? "them" : "it"}: ${and(r.weak.map(j => L[j]))}.`, "hint");
  if (r.small) P(`Only ${r.rows} comments were checked. Below 400, false alarms are common.`, "hint");
  const fig = el("figure", {}, el("figcaption", {}, el("b", { textContent: "How well each name fits. " }), "1.00 is a perfect match and 0.50 is a guess. High numbers should sit on the diagonal."), grid(L, r.A, r.swaps));
  const facts = [`${r.refRows.toLocaleString("en")} comments used for learning, ${r.rows.toLocaleString("en")} checked.`];
  if (r.dropped) facts.push(`${r.dropped.toLocaleString("en")} left out: empty, or also in the trusted file.`);
  if (job.cut) facts.push(`Long files are sampled down to ${LIMIT.toLocaleString("en")} comments.`);
  if (job.few.length) facts.push(`Too few comments to use: ${and(job.few)}.`);
  const side = el("div");
  const p = r.swaps[0];
  if (p && p.proof) {
    const list = (j, k, t) => el("div", {}, el("b", { textContent: `Marked ${L[j]}, sounds like ${L[k]}` }), el("ul", {}, ...t.map(x => el("li", { textContent: x, dir: "auto" }))));
    side.append(el("b", { textContent: "See for yourself" }), el("p", { className: "hint", textContent: "The clearest cases for the first pair." }), list(p.i, p.j, p.proof[0]), list(p.j, p.i, p.proof[1]));
    side.className = "sides";
  }
  side.append(el("p", { className: "hint", textContent: facts.join(" ") }));
  out.push(el("div", { className: "two" }, fig, side));
  if (r.kind === "swap") {
    const s = sets.checked, q = x => JSON.stringify(x), m = r.swaps.flatMap(p => [[L[p.i], L[p.j]], [L[p.j], L[p.i]]]), dict = "{" + m.map(([x, y]) => `${q(x)}: ${q(y)}`).join(", ") + "}";
    const code = s.binary ? `df = df.rename(columns=${dict})` : `df[${q(s.data.header[s.label])}] = df[${q(s.data.header[s.label])}].replace(${dict})`;
    const copy = el("button", { className: "btn line", type: "button", textContent: "Copy the fix" });
    copy.onclick = async () => { try { await navigator.clipboard.writeText(code); copy.textContent = "Copied"; } catch { copy.textContent = "Select the line and copy it"; } };
    const go = el("p", { className: "go" }, copy);
    if (window.self === window.top) {
      const dl = el("button", { className: "btn line", type: "button", textContent: "Download with names exchanged" }), to = new Map(m);
      dl.onclick = () => {
        const h = s.data.header, text = s.binary ? Ulta.toCSV(h.map((n, i) => s.flags.includes(i) && to.get(n) || n), s.data.rows) : Ulta.toCSV(h, s.data.rows.map(r => r.map((v, i) => i === s.label ? v.split(/([|;])/).map(x => to.get(x.trim()) || x).join("") : v)));
        const a = el("a", { href: URL.createObjectURL(new Blob([text], { type: "text/csv" })), download: s.name.replace(/\.\w+$/, "").replace(/[^\p{L}\p{M}\p{N} ._-]/gu, "") + "-exchanged.csv" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      };
      go.append(dl);
    }
    out.push(el("b", { textContent: "If you agree, exchange the names in pandas" }), el("pre", {}, el("code", { textContent: code })), go);
  }
  $("result").replaceChildren(...out);
}

example(); start(false);
}
