// csCommandCoach front end. Works in both builds: in the native (Wails) build the
// Go methods are on window.go.core.App; in the window build they are reached
// with POST /api/<Method>. Commands themselves live in commands/*.js.
"use strict";

const $ = s => document.querySelector(s);
const esc = escH;

// ---------------- backend bridge ----------------
const TOKEN = (() => {
  const u = new URLSearchParams(location.search).get("t");
  try { if (u) sessionStorage.setItem("t", u); return u || sessionStorage.getItem("t") || ""; } catch { return u || ""; }
})();
const native = () => !!(window.go && window.go.core && window.go.core.App);
async function api(name, ...args) {
  if (native()) return window.go.core.App[name](...args);
  const r = await fetch("/api/" + name, { method: "POST", headers: { "X-Token": TOKEN, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  const j = await r.json();
  if (!r.ok) throw new Error(j && j.error || r.statusText);
  return j;
}

// ---------------- state ----------------
const STORE = "cscommandcoach.state";
let INFO = { os: "linux", engines: [], canPick: false };
let S = { cmd: "", showOther: false, compact: false, sim: true, per: {} }; // sim: simulation mode, on by default
let HOT = null;
let JOB = { polling: false, next: 0, lastStatus: null };

const edition = () => INFO.os === "windows" ? "windows" : "linux";
const EDITIONS = { linux: { name: "Linux edition", sub: "active man pages" }, windows: { name: "Windows edition", sub: "Command Prompt & PowerShell" } };
// this edition's commands first, then (with the blue light on) the other edition's
const visibleCommands = () => [...COMMAND_ORDER.filter(id => COMMANDS[id].os === edition()), ...(S.showOther ? COMMAND_ORDER.filter(id => COMMANDS[id].os !== edition()) : [])];
const C = () => COMMANDS[S.cmd];
const P = () => S.per[S.cmd];
const O = () => P().o;
const F = () => P().f;
const engineInfo = id => INFO.engines.find(e => e.id === id) || {};
const clone = x => JSON.parse(JSON.stringify(x || {}));

function initPer(id) {
  const c = COMMANDS[id], p0 = c.presets[0] || {};
  S.per[id] = { o: clone(p0.set), f: { ...clone(c.defaults), ...clone(p0.fields) }, tab: c.groups[0].id };
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(STORE) || "null"); if (s && s.per) S = Object.assign(S, s); } catch {}
}
function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch {} }

function isOn(d, v) {
  if (d.type === "insert") return false;
  if (d.type === "flag") return !!v;
  if (d.type === "list") return Array.isArray(v) && v.length > 0;
  return v !== undefined && v !== null && String(v).trim() !== "";
}
const applies = d => !d.when || d.when(O(), F());
// Commands can hide whole tabs (groups) or option cards until they're relevant, e.g. per ssh task.
const groupsNow = () => C().groups.filter(g => !g.when || g.when(O(), F()));   // may be empty: a task with no options
const shown = d => !d.show || d.show(O(), F());
// options switched on by other options, e.g. rsync -a switches on -r -l -p -t -g -o -D
function implied() {
  const imp = {};
  for (const d of C().options) {
    if (!isOn(d, O()[d.id]) || !d.implies) continue;
    for (const k of d.implies) { const [id, v] = k.split("="); imp[id] = { by: d.flag, v }; }
  }
  return imp;
}

// ---------------- building the command ----------------
function makeCtx(dry) {
  const c = C(), o = O(), f = F(), imp = implied(), q = c.quote || (s => s);
  const ctx = { cmd: c, o, f, imp, dry, info: INFO, toks: [], args: [], line: null, dir: "", engine: null };
  ctx.on = id => { const d = c.idx[id]; return !!d && applies(d) && (isOn(d, o[id]) || !!imp[id]); };
  ctx.a = (raw, cls, id, extra) => { ctx.args.push(raw); ctx.toks.push({ text: q(raw), cls: cls + (extra ? " " + extra : ""), id }); };
  ctx.t = (text, cls, id) => ctx.toks.push({ text, cls, id });
  ctx.pathTok = (p, cls, id, label) => p ? ctx.a(p, cls, id) : ctx.t(label, cls + " missing", id);
  ctx.setLine = (line, dir) => { ctx.line = line; ctx.dir = dir || ""; };
  // the standard way to write the switched-on options, in catalogue order
  ctx.options = order => {
    order = order || c.options.map(x => x.id);
    const autoAdd = new Set();
    for (const id of order) { const d = c.idx[id]; if (d.needs && isOn(d, o[id])) d.needs.forEach(n => { if (!o[n] && !imp[n]) autoAdd.add(n); }); }
    for (const id of order) {
      const d = c.idx[id]; let v = o[id];
      if (autoAdd.has(id)) v = true;
      if (!applies(d) || !shown(d) || !isOn(d, v) || imp[id] || d.type === "insert") continue;
      const cls = c.groupIdx[d.g].slot;
      if (d.type === "flag") ctx.a(d.flag, cls, id);
      else if (d.type === "choice") ctx.a(v, cls, id);
      else if (d.type === "list") { if (d.multi) [d.multi, ...v].forEach(x => ctx.a(x, cls, id)); else v.forEach(item => d.arg(item).forEach(x => ctx.a(x, cls, id))); }
      else d.arg(String(v).trim()).forEach(x => ctx.a(x, cls, id));
    }
    if (dry && c.dryFlag && !o[c.dryFlag]) { const dd = c.idx[c.dryFlag]; ctx.a(dd.flag, c.groupIdx[dd.g].slot, dd.id, "added"); }
  };
  return ctx;
}

function build(dry) {
  const c = C(), ctx = makeCtx(dry);
  if (val(c.mode, ctx) !== "line") ctx.t(c.prog ? c.prog(ctx) : c.name.toLowerCase(), "prog", "@prog");
  c.build.call(c, ctx);
  let toks = ctx.toks, args = ctx.args;
  // rsync lets you join single-letter options, e.g. -a -v -h -> -avh
  if (c.compactable && S.compact) {
    const single = toks.filter(t => /^-[A-Za-z]$/.test(t.text));
    if (single.length > 1) {
      const merged = { text: "-" + single.map(t => t.text[1]).join(""), parts: single, cls: "", id: null };
      const first = toks.indexOf(single[0]);
      toks = toks.filter(t => !single.includes(t)); toks.splice(first, 0, merged);
      args = [merged.text, ...args.filter(a => !/^-[A-Za-z]$/.test(a))];
    }
  }
  return { tokens: toks, args, line: ctx.line, dir: ctx.dir, ctx, engine: ctx.engine || c.engine, copy: ctx.copy || null };
}
const commandText = b => b.tokens.map(t => t.text).join(" ");

// ---------------- rendering ----------------
function renderHeader() {
  const ed = EDITIONS[edition()], c = C();
  $("#edition").textContent = ed.name + " · " + ed.sub;
  $("#cmdPick").innerHTML = `<span class="cp-slide${SLIDE ? " from-" + SLIDE : ""}"><span class="cp-name">${esc(c.name)}</span><span class="cp-dash">—</span><span class="cp-title">${esc(c.title)}</span></span><span class="cp-caret">▾</span>`;
  const n = visibleCommands().indexOf(S.cmd) + 1, runs = engineInfo(c.engine).canRun;
  $("#cmdPick").dataset.hint = `${c.name}: ${c.title.charAt(0).toLowerCase() + c.title.slice(1)}. ${n} of ${visibleCommands().length}${runs ? "" : ", build and learn only here"}. Click for the list, or ‹ › / Alt+← Alt+→ to step.`;
  SLIDE = "";
  const vis = visibleCommands(), many = vis.length > 1;
  $("#cmdPrev").hidden = $("#cmdNext").hidden = !many;
  $("#cmdDots").innerHTML = many ? vis.map(id => `<button class="${id === S.cmd ? "on" : ""}" data-dot="${id}" tabindex="-1" data-hint="Jump to ${esc(COMMANDS[id].name)}: ${esc(COMMANDS[id].title.charAt(0).toLowerCase() + COMMANDS[id].title.slice(1))}."></button>`).join("") : "";
  const other = edition() === "linux" ? "Windows" : "Linux";
  const key0 = edition() === "linux" ? "Alt+W" : "Alt+L";
  const item = id => { const x = COMMANDS[id], run = engineInfo(x.engine).canRun;
    return `<button role="menuitem" class="cm-item${id === S.cmd ? " on" : ""}" data-cmd="${id}"><b>${esc(x.name)}</b><span>${esc(x.title)}</span>${run ? "" : `<i>${S.sim ? "simulate only" : "build only"}</i>`}</button>`; };
  const mine = visibleCommands().filter(id => COMMANDS[id].os === edition()), theirs = visibleCommands().filter(id => COMMANDS[id].os !== edition());
  $("#cmdMenu").innerHTML = `<div class="cm-head">${esc(ed.name)}</div>${mine.map(item).join("")}${theirs.length ? `<div class="cm-head">${other} edition</div>${theirs.map(item).join("")}` : ""}
    <div class="cm-note">${S.showOther ? `${other} commands are included (build and learn only). The blue light (or ${key0}) hides them.` : `The blue light beside the slider (or ${key0}) adds ${other} commands.`}</div>`;
  const led = $("#ledOther");
  led.classList.toggle("on", S.showOther); led.setAttribute("aria-checked", String(S.showOther));
  $("#ledLabel").textContent = other;
  led.setAttribute("aria-label", `Show ${other} commands too`);
  const key = edition() === "linux" ? "Alt+W" : "Alt+L";
  led.dataset.hint = S.showOther
    ? `Lit: ${other} commands are in the list too. Click or ${key} to hide them.`
    : `Dark: ${ed.name} commands only. Click or ${key} to add ${other} commands.`;
  const sl = $("#ledSim");
  sl.classList.toggle("on", S.sim); sl.setAttribute("aria-checked", String(S.sim));
  sl.dataset.hint = S.sim ? "Simulation on: nothing really runs. Click or Alt+S to run for real."
    : "Simulation off: commands really run. Click or Alt+S to simulate.";
  setHint();
  const ei = engineInfo(c.engine);
  let note = "";
  if (!ei.canRun) note = `<b>${S.sim ? "Build, learn and simulate here." : "Build and learn only here."}</b> ${esc(ei.whyNotRun || "")}`;
  else if (ei.version) note = `Using ${esc(c.name)} ${esc(ei.version)} at <code>${esc(ei.path)}</code>.`;
  $("#engineNote").innerHTML = note;
  $("#compactRow").style.visibility = c.compactable ? "visible" : "hidden";
}

const fieldCtx = () => ({ ...INFO, info: INFO, o: O(), f: F(), cmd: C() });
const val = (x, a) => typeof x === "function" ? x(a) : x;
function renderFields() {
  const c = C(), f = F(), fc = fieldCtx();
  const html = c.fields.map(fd => {
    const lab = val(fd.label, fc), dot = fd.dot ? `<span class="dot ${fd.dot}"></span>` : "";
    if (fd.kind === "check") return `<label class="wrap-opt" data-frow="${fd.id}"><input type="checkbox" data-field="${fd.id}" ${f[fd.id] ? "checked" : ""}> <span data-flabel="${fd.id}">${lab}</span></label>`;
    if (fd.kind === "seg") return `<div class="path-row" data-frow="${fd.id}"><label>${esc(lab)}</label><div class="seg">${fd.choices.map(([v, t]) => `<button data-seg="${fd.id}" data-v="${v}" aria-pressed="${(f[fd.id] || fd.choices[0][0]) === v}">${esc(t)}</button>`).join("")}</div></div>`;
    if (fd.kind === "lines") return `<div class="path-row" data-frow="${fd.id}"><label>${dot}<span data-flabel="${fd.id}">${lab}</span></label><textarea data-field="${fd.id}" class="lines" rows="${fd.rows || 4}" spellcheck="false" placeholder="${esc(val(fd.ph, fc) || "")}">${esc(f[fd.id] || "")}</textarea></div>`;
    const input = `<input data-field="${fd.id}" spellcheck="false" autocomplete="off" value="${esc(f[fd.id] || "")}" placeholder="${esc(val(fd.ph, fc) || "")}" ${fd.width ? `style="width:${fd.width}"` : ""} ${fd.dot ? `class="in-${fd.dot}"` : ""}>`;
    const pulls = (fd.pull || []).filter(id => COMMANDS[id] && COMMANDS[id].os === c.os).map(id =>
      `<button class="pull" data-pull="${id}" data-into="${fd.id}" title="Use the ${esc(COMMANDS[id].name)} command you built">Use my ${esc(COMMANDS[id].name)} command</button>`).join("");
    return `<div class="path-row" data-frow="${fd.id}"><label>${dot}<span data-flabel="${fd.id}">${esc(lab)}</span></label><div class="path-input">${input}${fd.kind === "path" ? `<button data-browse="${fd.id}">Browse…</button>` : ""}</div>${pulls ? `<div class="pulls">${pulls}</div>` : ""}</div>`;
  });
  // fields marked inline share one row
  let out = "", row = [];
  c.fields.forEach((fd, i) => {
    if (fd.inline) { row.push(html[i]); return; }
    if (row.length) { out += `<div class="field-row">${row.join("")}</div>`; row = []; }
    out += html[i];
  });
  if (row.length) out += `<div class="field-row">${row.join("")}</div>`;
  $("#fields").innerHTML = out;
  updateFields();
}
function updateFields() {
  const fc = fieldCtx();
  for (const fd of C().fields) {
    const lab = document.querySelector(`[data-flabel="${fd.id}"]`);
    if (lab && typeof fd.label === "function") lab[fd.kind === "check" ? "innerHTML" : "textContent"] = fd.label(fc);
    const inp = document.querySelector(`input[data-field="${fd.id}"], textarea[data-field="${fd.id}"]`);
    if (inp && fd.disabled) inp.disabled = !!fd.disabled(fc);
    if (inp && typeof fd.ph === "function") inp.placeholder = fd.ph(fc) || "";
    const row = document.querySelector(`[data-frow="${fd.id}"]`);
    if (row) row.hidden = !!(fd.show && !fd.show(fc));
  }
}

function renderPresets() {
  $("#presets").innerHTML = `<span class="lbl">Start from</span>` + C().presets.map(p =>
    `<button class="preset${p.danger || p.id === "mirror" || p.id === "move" ? " danger" : ""}" data-preset="${p.id}" title="${esc(p.desc)}">${esc(p.name)}</button>`).join("") +
    `<button class="preset clear" id="btnReset" title="Untick every option for ${esc(C().name)}">Clear all</button>`;
}

function optCard(d) {
  const c = C(), v = O()[d.id], imp = implied()[d.id], ok = applies(d);
  const on = ok && (isOn(d, v) || !!imp), gc = c.groupIdx[d.g].color;
  let ctrl = "", extra = "";
  const dis = !ok || imp ? "disabled" : "";
  if (d.type === "insert") {
    ctrl = `<button class="ins" data-ins="${d.id}" data-hint="Add it to the command">Insert</button>`;
  } else if (d.type === "flag") ctrl = `<input type="checkbox" ${on ? "checked" : ""} ${dis} data-k="${d.id}">`;
  else if (d.type === "choice") {
    const cur = imp ? imp.v : (v || "");
    extra = `<select data-k="${d.id}" ${dis}>${d.choices.map(ch => `<option value="${esc(ch.v)}" ${ch.v === cur ? "selected" : ""}>${esc(ch.label)}</option>`).join("")}</select>`;
  } else if (d.type === "list") {
    extra = `<div class="chips">${(v || []).map((it, i) => `<span class="chip">${esc(it)}<button data-rm="${d.id}" data-i="${i}" title="Remove">✕</button></span>`).join("")}</div>
      <input type="text" data-add="${d.id}" ${dis} placeholder="${esc(d.ph || "")} — press Enter to add">`;
  } else {
    ctrl = `<input type="checkbox" ${on ? "checked" : ""} ${dis} data-tv="${d.id}">`;
    extra = `<input type="${d.type === "num" ? "number" : "text"}" ${d.type === "num" ? "" : ""} data-k="${d.id}" ${dis} value="${esc(v || "")}" placeholder="${esc(d.ph || "")}">`;
  }
  const risk = d.risk === "danger" ? `<span class="risk danger">deletes</span>` : d.risk === "caution" ? `<span class="risk caution">care</span>` : "";
  const note = !ok ? `<div class="imp">${esc(d.whenText || "Not used with the current settings")}</div>` : imp ? `<div class="imp">Included by ${esc(imp.by)}</div>` : (d.def ? `<div class="imp">Default if not set: ${esc(d.def)}</div>` : "");
  return `<div class="opt${on ? " on" : ""}${imp ? " implied" : ""}${ok ? "" : " na"}" data-id="${d.id}" style="--gc:${gc}">
    <div class="row">${ctrl}<span class="flag">${esc(val(d.flag, O()) ?? "")}</span><span class="name">${esc(d.label)}</span>${risk}</div>${extra}${note}</div>`;
}

const curTab = () => { const v = groupsNow(); return v.some(g => g.id === P().tab) ? P().tab : (v[0] ? v[0].id : null); };
function renderTabs() {
  const o = O(), imp = implied(), cur = curTab();
  $("#tabs").innerHTML = groupsNow().map((g, i) => {
    const items = C().options.filter(d => d.g === g.id && applies(d) && shown(d));
    const n = items.filter(d => isOn(d, o[d.id]) || imp[d.id]).length;
    const danger = items.some(d => d.risk === "danger" && (isOn(d, o[d.id]) || imp[d.id])) || (C().danger && g.slot === "delete" && C().danger(makeCtx(false)).length);
    return `<button role="tab" class="tab${danger ? " danger" : ""}" data-tab="${g.id}" aria-selected="${g.id === cur}" tabindex="${g.id === cur ? 0 : -1}"
      style="--gc:${g.color}" title="${esc(g.name)} (Alt+${i + 1})" aria-label="${esc(g.name)}"><i></i><span class="full">${esc(g.name)}</span><span class="short">${esc(g.short)}</span>${n ? `<span class="count">${n}</span>` : ""}</button>`;
  }).join("");
}
function renderGroups() {
  const g = C().groupIdx[curTab()];
  if (!g) { $("#groups").innerHTML = `<p class="noopts">This task has no options: everything it needs is in the fields above.</p>`; renderTabs(); return; }
  $("#groups").innerHTML = `<section class="group" role="tabpanel" style="--gc:${g.color}"><div class="opts">${C().options.filter(o => o.g === g.id && shown(o)).map(optCard).join("")}</div></section>`;
  renderTabs();
}
function showTab(g, focusTab) {
  if (!C().groupIdx[g]) return;
  P().tab = g; renderGroups(); save();
  if (focusTab) { const b = document.querySelector(`.tab[data-tab="${g}"]`); if (b) b.focus(); }
}

function renderLegend() {
  const c = C();
  const items = [["prog", "program", "var(--c-prog)"], ...(c.legend || []), ...groupsNow().map(g => [g.slot, g.name.toLowerCase(), g.color])];
  $("#legend").innerHTML = items.map(([, n, col]) => `<span><i style="background:${col}"></i>${esc(n)}</span>`).join("");
}

function renderCommand() {
  const b = build(false);
  $("#cmd").innerHTML = b.tokens.map(t => {
    if (t.parts) return `<span class="tk">-` + t.parts.map(p => `<span class="tk ${p.cls}" data-id="${p.id}">${esc(p.text[1])}</span>`).join("") + `</span>`;
    return `<span class="tk ${t.cls}" data-id="${esc(t.id || "")}">${esc(t.text)}</span>`;
  }).join(" ");
  const c = C(), ei = engineInfo(b.engine), ctx = makeCtx(false), ready = c.ready(ctx);
  const running = !!(JOB.lastStatus && JOB.lastStatus.running);
  $("#btnRun").disabled = !ei.canRun || !ready || running;
  // a command can allow its dry run (e.g. "Test connection") even when the real run isn't possible here
  const dryOk = c.dryReady ? c.dryReady(ctx) : ready;
  $("#btnDry").disabled = !engineInfo(build(true).engine).canRun || !dryOk || running;
  $("#btnRun").textContent = val(c.runLabel, ctx) || "Run"; $("#btnDry").textContent = val(c.dryLabel, ctx) || "Dry run";
  $("#btnDry").hidden = c.noDry ? !!val(c.noDry, ctx) : false;
  $("#runNote").textContent = !ei.canRun ? "Build and learn only on this computer: copy the command to use it elsewhere." : !ready ? val(c.needsText, ctx) : "";
  if (S.sim) { // simulation: anything complete can be simulated, on any system, with or without sudo
    const complete = !b.tokens.some(t => /\bmissing\b/.test(t.cls || "") || (t.parts || []).some(p => /\bmissing\b/.test(p.cls || "")));
    $("#btnRun").disabled = !complete || running; $("#btnRun").textContent = "Simulate";
    $("#btnDry").hidden = true;
    $("#runNote").textContent = !complete ? (val(c.needsText, ctx) || "Fill in the missing parts to simulate.") : "Simulation is on: nothing runs. The green light (Alt+S) or Settings turns it off.";
  }
}

function renderSummary() {
  const ctx = makeCtx(false), { L, W } = C().summary.call(C(), ctx);
  $("#summary").innerHTML = L.map(x => `<li>${x}</li>`).join("");
  $("#warnings").innerHTML = W.map(([k, t]) => `<div class="warn ${k}">${t}</div>`).join("");
  const c = C();
  const alt = c.alt ? c.alt.call(c, ctx) : c.powershell ? { title: "The PowerShell way", ...c.powershell.call(c, ctx) } : null;
  $("#psCard").hidden = !alt;
  if (alt) { $("#psTitle").textContent = alt.title; $("#psCode").textContent = alt.code; $("#psNotes").textContent = alt.notes; }
}

const TIP = () => `<h3>Explain</h3><p class="ex-tip">Point at any option, or any coloured part of the command below, to see what it does and how it changes the result.</p>
  <p class="ex-tip" style="margin-top:10px">Press <kbd>F1</kbd> for help. <kbd>Alt</kbd>+<kbd>1</kbd>–<kbd>${C().groups.length}</kbd> switches tabs. <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd> copies the command.</p>`;
function renderExplain(id) {
  const el = $("#explain"), c = C();
  if (!id) { el.innerHTML = TIP(); el.style.removeProperty("--gc"); return; }
  let x = null;
  if (id.startsWith("@preset:")) {
    const p = c.presets.find(p => p.id === id.slice(8)); if (!p) return;
    const flags = Object.entries(p.set).map(([k, v]) => { const d = c.idx[k]; return d ? (d.type === "flag" ? d.flag : d.type === "choice" ? (d.choices.find(ch => ch.v === v) || {}).label || v : d.type === "list" ? d.flag + " " + v.join(", ") : d.flag + " " + v) : ""; }).filter(Boolean);
    const fl = Object.entries(p.fields || {}).map(([k, v]) => `${k}: ${v}`);
    x = { flag: "Preset", label: p.name, risk: p.danger || p.id === "mirror" || p.id === "move" ? "danger" : "safe", color: p.danger ? "var(--c-delete)" : "var(--accent)",
      what: p.desc, effect: "Replaces your current options with: " + [...flags, ...fl].join("; ") + ". You can change anything afterwards." };
  } else if (c.idx[id]) {
    const d = c.idx[id];
    x = { flag: val(d.flag, O()) ?? "", label: d.label, what: d.what, effect: d.effect, risk: d.risk, color: c.groupIdx[d.g].color };
    if (d.type === "choice") { const ch = d.choices.find(ch => ch.v === (O()[id] || "")); if (ch) x.effect += " Current choice: " + ch.what; }
  } else {
    const e = c.explain ? c.explain.call(c, id, makeCtx(false)) : null;
    if (e) x = { ...e, color: e.slotColor || "var(--accent)" };
    else if (id === "@prog") x = { flag: c.name, label: c.title, what: c.about, effect: "Layout: " + c.layout, color: "var(--c-prog)" };
  }
  if (!x) return;
  el.style.setProperty("--gc", x.color || "var(--accent)");
  el.innerHTML = `<h3>Explain</h3><div class="ex-flag">${esc(x.flag)}</div><div class="ex-label">${esc(x.label)} ${x.risk === "danger" ? '<span class="risk danger">deletes files</span>' : x.risk === "caution" ? '<span class="risk caution">use with care</span>' : ""}</div>
    <h4>What it does</h4><p>${esc(x.what)}</p><h4>How it changes the result</h4><p>${esc(x.effect)}</p>`;
}

function hot(id) {
  HOT = id;
  document.querySelectorAll(".opt.hot, .tk.hot").forEach(x => x.classList.remove("hot"));
  if (id) document.querySelectorAll(`.opt[data-id="${CSS.escape(id)}"], .tk[data-id="${CSS.escape(id)}"]`).forEach(x => x.classList.add("hot"));
  renderExplain(id);
}

function renderAll() { renderHeader(); renderFields(); renderPresets(); renderLegend(); renderGroups(); refresh(); renderExplain(null); }
function refresh() { updateFields(); renderCommand(); renderSummary(); renderTabs(); if (HOT) hot(HOT); save(); }
function refreshCards() { // keep focus inside text boxes while re-rendering cards
  const a = document.activeElement, key = a && (a.dataset.k || a.dataset.add), pos = a && a.selectionStart;
  renderGroups(); renderLegend();
  if (key) { const n = document.querySelector(`[data-k="${key}"], [data-add="${key}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch {} } }
  refresh();
}
let SLIDE = "";
function stepCommand(d) {
  const vis = visibleCommands(); if (vis.length < 2) return;
  const i = vis.indexOf(S.cmd);
  SLIDE = d > 0 ? "right" : "left";
  switchCommand(vis[(i + d + vis.length) % vis.length]);
}
// The hint line under Help/About explains whatever header control is under the pointer (or has focus).
let HINT_EL = null;
function setHint(el) {
  if (el !== undefined) HINT_EL = el;
  const h = $("#hint"); if (!h) return;
  h.textContent = HINT_EL && document.body.contains(HINT_EL) && HINT_EL.dataset.hint ? HINT_EL.dataset.hint : "Point at a control up here for a quick explanation.";
  h.classList.toggle("idle", !HINT_EL);
}
function toggleSim() {
  S.sim = !S.sim; save(); renderAll();
  toast(S.sim ? "Simulation on: Run shows what would happen and changes nothing." : "Simulation off: Run runs commands for real.");
}
function openSettings() {
  const other = edition() === "linux" ? "Windows" : "Linux", k = edition() === "linux" ? "Alt+W" : "Alt+L";
  $("#settingsBody").innerHTML = `<h2>Settings</h2>
    <label class="set"><input type="checkbox" id="setSim" ${S.sim ? "checked" : ""}><div><b>Simulation mode</b><span>Run shows what the command would do, as sample output marked SIMULATION, and changes nothing on this computer. On by default; the green Simulation light in the footer (or Alt+S) switches it too.</span></div></label>
    <label class="set"><input type="checkbox" id="setOther" ${S.showOther ? "checked" : ""}><div><b>Show ${other} commands too</b><span>Adds the ${other} edition's commands to the list, to build, learn and simulate. Same as the blue light (or ${k}).</span></div></label>
    <div class="btns"><button class="primary" data-close>Done</button></div>`;
  $("#mSettings").hidden = false;
  $("#setSim").onchange = e => { if (e.target.checked !== S.sim) toggleSim(); };
  $("#setOther").onchange = e => { if (e.target.checked !== S.showOther) toggleOther(); };
  $("#settingsBody").onclick = e => { if (e.target.closest("[data-close]")) $("#mSettings").hidden = true; };
}
function toggleOther() {
  S.showOther = !S.showOther; save();
  if (!visibleCommands().includes(S.cmd)) switchCommand(visibleCommands()[0]); else renderHeader();
}
function switchCommand(id) {
  if (!COMMANDS[id]) return;
  S.cmd = id; if (!S.per[id]) initPer(id);
  HOT = null; $("#cmdMenu").hidden = true; renderAll();
}

// ---------------- events ----------------
function wire() {
  $("#cmdPick").onclick = e => { e.stopPropagation(); $("#cmdMenu").hidden = !$("#cmdMenu").hidden; };
  document.addEventListener("click", e => { if (!e.target.closest("#cmdMenu, #cmdPick")) $("#cmdMenu").hidden = true; });
  $("#cmdMenu").addEventListener("click", e => { const b = e.target.closest("[data-cmd]"); if (b) { const v = visibleCommands(); SLIDE = v.indexOf(b.dataset.cmd) >= v.indexOf(S.cmd) ? "right" : "left"; switchCommand(b.dataset.cmd); } });
  $("#cmdPrev").onclick = () => stepCommand(-1);
  $("#cmdNext").onclick = () => stepCommand(1);
  $("#cmdDots").onclick = e => { const b = e.target.closest("[data-dot]"); if (b && b.dataset.dot !== S.cmd) { const v = visibleCommands(); SLIDE = v.indexOf(b.dataset.dot) > v.indexOf(S.cmd) ? "right" : "left"; switchCommand(b.dataset.dot); } };
  $("#ledOther").onclick = toggleOther;
  $("#ledSim").onclick = toggleSim;
  $("#btnSettings").onclick = openSettings;
  const top = $("header.top");
  top.addEventListener("mouseover", e => { const el = e.target.closest("[data-hint]"); if (el !== HINT_EL) setHint(el); });
  top.addEventListener("mouseleave", () => setHint(null));
  top.addEventListener("focusin", e => { const el = e.target.closest("[data-hint]"); if (el) setHint(el); });
  top.addEventListener("focusout", () => setHint(null));
  $("#footCopy").textContent = `© 2026 Cameron Stevens · csTechnologies · v${INFO.version}`;
  const foot = $("#foot");
  foot.addEventListener("mouseover", e => { const el = e.target.closest("[data-hint]"); if (el !== HINT_EL) setHint(el); });
  foot.addEventListener("mouseleave", () => setHint(null));
  new ResizeObserver(() => document.documentElement.style.setProperty("--top-h", top.offsetHeight + "px")).observe(top);
  $("#compact").onchange = e => { S.compact = e.target.checked; refresh(); };

  const FL = $("#fields");
  FL.addEventListener("input", e => { const k = e.target.dataset.field; if (k && e.target.type !== "checkbox") { F()[k] = e.target.value; refresh(); } });
  FL.addEventListener("change", e => { const k = e.target.dataset.field; if (k && e.target.type === "checkbox") { F()[k] = e.target.checked; refresh(); } });
  FL.addEventListener("click", e => {
    const s = e.target.closest("[data-seg]");
    if (s) { F()[s.dataset.seg] = s.dataset.v; FL.querySelectorAll(`[data-seg="${s.dataset.seg}"]`).forEach(b => b.setAttribute("aria-pressed", b === s)); refreshCards(); return; }
    const pl = e.target.closest("[data-pull]");
    if (pl) { pullCommand(pl.dataset.pull, pl.dataset.into); return; }
    const b = e.target.closest("[data-browse]");
    if (b) { const fd = C().fields.find(x => x.id === b.dataset.browse); browse(fd.id, fd.browse); }
  });
  FL.addEventListener("mouseover", e => {
    const i = e.target.closest("[data-field]"); if (!i) return;
    const id = { src: "@src", dst: "@dst", start: "@start", set: "@set", do: "@docmd" }[i.dataset.field];
    if (id && id !== HOT) hot(id);
  });

  $("#presets").addEventListener("mouseover", e => { const b = e.target.closest("[data-preset]"); if (b) hot("@preset:" + b.dataset.preset); });
  $("#btnExplain").onclick = () => $(".side").classList.toggle("open");
  $("#presets").onclick = e => {
    if (e.target.closest("#btnReset")) { P().o = {}; refreshCards(); toast("Options cleared"); return; }
    const b = e.target.closest("[data-preset]"); if (!b) return;
    const p = C().presets.find(x => x.id === b.dataset.preset);
    P().o = clone(p.set);
    if (p.fields) { Object.assign(F(), clone(p.fields)); renderFields(); }
    refreshCards(); toast(`Preset: ${p.name}`);
  };
  const G = $("#groups");
  G.addEventListener("mouseover", e => { const c = e.target.closest(".opt"); if (c && c.dataset.id !== HOT) hot(c.dataset.id); });
  G.addEventListener("focusin", e => { const c = e.target.closest(".opt"); if (c) hot(c.dataset.id); });
  G.addEventListener("click", e => {
    const rm = e.target.closest("[data-rm]");
    if (rm) { O()[rm.dataset.rm].splice(+rm.dataset.i, 1); refreshCards(); return; }
    const ins = e.target.closest("[data-ins]");
    if (ins) { const d = C().idx[ins.dataset.ins];
      if (d.insText) { const t = typeof d.insText === "function" ? d.insText(O(), F()) : d.insText; if (t == null) toast(d.noText || "Not available here"); else insertText(d.into, t, d.noPad); }
      else insertIntoDo(d.ins); return; }
    const c = e.target.closest(".opt");
    if (!c || c.classList.contains("na") || e.target.closest("input,select,button")) return;
    const box = c.querySelector('input[type=checkbox]:not(:disabled)');
    if (box) { box.checked = !box.checked; box.dispatchEvent(new Event("change", { bubbles: true })); }
    else { const t = c.querySelector("input[type=text]:not(:disabled),input[type=number]:not(:disabled),select:not(:disabled)"); if (t) t.focus(); }
  });
  G.addEventListener("change", e => {
    const t = e.target, o = O();
    if (t.dataset.k && t.type === "checkbox") { o[t.dataset.k] = t.checked; refreshCards(); }
    else if (t.dataset.k && t.tagName === "SELECT") { o[t.dataset.k] = t.value; refreshCards(); }
    else if (t.dataset.tv) {
      const d = C().idx[t.dataset.tv];
      o[d.id] = t.checked ? (o[d.id] || d.sugg || d.ph || "") : "";
      refreshCards();
    }
  });
  G.addEventListener("input", e => {
    const t = e.target;
    if (t.dataset.k && (t.type === "text" || t.type === "number")) { O()[t.dataset.k] = t.value; const card = t.closest(".opt"); card.classList.toggle("on", t.value.trim() !== ""); const cb = card.querySelector("[data-tv]"); if (cb) cb.checked = t.value.trim() !== ""; refresh(); }
  });
  G.addEventListener("keydown", e => {
    const t = e.target;
    if (t.dataset.add && e.key === "Enter") {
      e.preventDefault();
      const id = t.dataset.add, vals = t.value.split(",").map(s => s.trim()).filter(Boolean);
      if (!vals.length) return;
      O()[id] = [...(O()[id] || []), ...vals]; t.value = ""; refreshCards();
    }
  });
  $("#cmd").addEventListener("mouseover", e => { const t = e.target.closest(".tk[data-id]"); if (t && t.dataset.id) hot(t.dataset.id); });
  $("#cmd").addEventListener("click", e => {
    const t = e.target.closest(".tk[data-id]"); if (!t || !t.dataset.id || t.dataset.id[0] === "@") return;
    const d = C().idx[t.dataset.id]; if (!d) return;
    if (d.g !== curTab()) showTab(d.g);
    const card = document.querySelector(`.opt[data-id="${CSS.escape(d.id)}"]`);
    if (card) { card.scrollIntoView({ behavior: "smooth", block: "center" }); card.classList.add("flash"); setTimeout(() => card.classList.remove("flash"), 1200); hot(d.id); }
  });
  const T = $("#tabs");
  T.addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b) showTab(b.dataset.tab); });
  T.addEventListener("keydown", e => {
    const keys = groupsNow().map(g => g.id), i = keys.indexOf(curTab());
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: keys.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); showTab(keys[(to + keys.length) % keys.length], true);
  });

  $("#btnCopy").onclick = copyCommand;
  $("#btnCopyPs").onclick = () => copyText($("#psCode").textContent).then(() => toast("Copied"));
  $("#btnRun").onclick = () => run(false);
  $("#btnDry").onclick = () => run(true);
  $("#btnStop").onclick = () => api("Stop").catch(err => toast(err.message));
  $("#btnTermClose").onclick = () => { $("#term").hidden = true; };
  $("#btnCopyLog").onclick = () => copyText($("#log").innerText).then(() => toast("Output copied"));
  $("#btnHelp").onclick = () => openHelp();
  $("#btnAbout").onclick = openAbout; $("#brand").onclick = openAbout;
  document.querySelectorAll(".modal").forEach(m => m.addEventListener("click", e => { if (e.target === m || e.target.closest("[data-close]")) closeModal(m); }));
  document.addEventListener("keydown", e => {
    if (e.key === "F1") { e.preventDefault(); openHelp(HOT); }
    else if (e.key === "Escape") { const m = [...document.querySelectorAll(".modal")].find(m => !m.hidden); if (m) closeModal(m); else { $(".side").classList.remove("open"); $("#cmdMenu").hidden = true; } }
    else if (e.ctrlKey && e.shiftKey && (e.key === "C" || e.key === "c")) { e.preventDefault(); copyCommand(); }
    else if (e.altKey && !e.ctrlKey && !e.shiftKey && e.code === (edition() === "linux" ? "KeyW" : "KeyL")) { e.preventDefault(); toggleOther(); setHint($("#ledOther")); }
    else if (e.altKey && !e.ctrlKey && !e.shiftKey && e.code === "KeyS") { e.preventDefault(); toggleSim(); setHint($("#ledSim")); }
    else if (e.altKey && !e.ctrlKey && !e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); stepCommand(e.key === "ArrowRight" ? 1 : -1); }
    else if (e.altKey && /^Digit[1-9]$/.test(e.code)) { const g = groupsNow()[+e.code.slice(5) - 1]; if (g) { e.preventDefault(); showTab(g.id, true); } }
  });
}

// Builds another command (e.g. the rsync you set up) and puts it in a field, with the program's full path
function pullCommand(id, field) {
  const keep = S.cmd;
  if (!S.per[id]) initPer(id);
  S.cmd = id;
  const c = C(), ready = c.ready(makeCtx(false)), b = build(false);
  S.cmd = keep;
  if (!ready) { toast(`Set up ${c.name} first (switch to it with ‹ ›)`); return; }
  const ei = engineInfo(c.engine);
  let text = commandText(b);
  if (ei.path && text.startsWith(c.name.toLowerCase() + " ")) text = ei.path + text.slice(c.name.length);
  F()[field] = text;
  const i = document.querySelector(`input[data-field="${field}"]`); if (i) i.value = text;
  refresh(); toast(`Using your ${c.name} command`);
}

// Inserts literal text (e.g. FORFILES's @path) at the cursor in a field.
function insertText(field, text, noPad) {
  const inp = document.querySelector(`input[data-field="${field}"]`); if (!inp) { toast("Choose 'Run my own command' first"); return; }
  const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? a;
  const pad = !noPad && a > 0 && !/\s$/.test(inp.value.slice(0, a)) ? " " : "";
  inp.value = inp.value.slice(0, a) + pad + text + inp.value.slice(b);
  F()[field] = inp.value; inp.focus(); inp.setSelectionRange(a + pad.length + text.length, a + pad.length + text.length);
  refresh(); toast("Inserted " + text);
}
function insertIntoDo(mod) {
  const inp = document.querySelector('input[data-field="do"]'); if (!inp) return;
  const v = (F().var || "I").trim().slice(0, 1) || "I", text = "%~" + mod + v;
  const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? a;
  inp.value = inp.value.slice(0, a) + text + inp.value.slice(b);
  F().do = inp.value; inp.focus(); inp.setSelectionRange(a + text.length, a + text.length);
  refresh(); toast("Inserted " + text);
}

let pickResolve = null;
function closeModal(m) { m.hidden = true; if (m.id === "mPicker" && pickResolve) { pickResolve(null); pickResolve = null; } }
function toast(t) {
  const el = $("#toast"); el.textContent = t; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2200);
}
async function copyText(t) {
  try { await api("CopyText", t); return; } catch {}
  try { await navigator.clipboard.writeText(t); return; } catch {}
  const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
}
async function copyCommand() {
  const ready = C().ready(makeCtx(false));
  const b = build(false);
  await copyText(b.copy || commandText(b));
  toast(ready ? "Command copied" : "Copied — note some fields are still empty");
}

// ---------------- folder picking ----------------
async function browse(field, title) {
  const start = F()[field] || INFO.home || "";
  let p = null;
  if (INFO.canPick) {
    try { p = await api("Browse", start, title); if (!p) return; }
    catch (err) { if (!/no-native-picker/.test(err.message)) { toast(err.message); return; } }
  }
  if (p === null) p = await pickFolder(start, title);
  if (p) { F()[field] = p; const i = document.querySelector(`input[data-field="${field}"]`); if (i) i.value = p; refresh(); }
}
function pickFolder(start, title) {
  return new Promise(res => {
    pickResolve = res;
    $("#pkTitle").textContent = title; $("#mPicker").hidden = false;
    let cur = start;
    const show = async p => {
      const d = await api("ListDirs", p, $("#pkHidden").checked);
      cur = d.path; $("#pkPath").value = d.path; $("#pkErr").textContent = d.error || "";
      $("#pkUp").disabled = !d.parent; $("#pkUp").onclick = () => d.parent && show(d.parent);
      $("#pkPlaces").innerHTML = (d.places || []).map(x => `<div data-p="${esc(x.path)}" title="${esc(x.path)}">${esc(x.name)}</div>`).join("");
      $("#pkList").innerHTML = (d.entries || []).map(x => `<div class="${x.link ? "link" : ""}" data-p="${esc(x.path)}">${esc(x.name)}</div>`).join("") || `<p style="color:var(--dim);padding:8px">No sub-folders.</p>`;
    };
    $("#pkPlaces").onclick = $("#pkList").onclick = e => { const x = e.target.closest("[data-p]"); if (x) show(x.dataset.p); };
    $("#pkPath").onkeydown = e => { if (e.key === "Enter") show($("#pkPath").value); };
    $("#pkHidden").onchange = () => show(cur);
    $("#pkOk").onclick = () => { $("#mPicker").hidden = true; pickResolve = null; res(cur); };
    show(start);
  });
}

// ---------------- running ----------------
function dangerList(ctx) {
  const c = C();
  if (c.danger) return c.danger.call(c, ctx);
  // options marked risk "danger" delete or move files away: they get the second, typed confirmation
  return c.options.filter(d => d.risk === "danger" && ctx.on(d.id)).map(d => [d.flag, d.effect, "destroy"]);
}
// Danger items: [flag, text] asks "Are you sure?"; [flag, text, "destroy"] also asks "Are you really sure?"
// and needs a random word typed; [flag, text, "destroy", "sdb"] also needs that exact text (a disk's name).
const GUARD_WORDS = ["CEDAR", "RIVER", "GRANITE", "MAPLE", "SPRUCE", "CANYON", "GLACIER", "MEADOW", "ORCHARD", "LANTERN",
  "PEBBLE", "TIMBER", "COMET", "BEACON", "WILLOW", "FALCON", "SUMMIT", "RAVEN", "BISON", "LARCH", "OTTER", "ASPEN", "BOULDER", "TRILLIUM"];
let lastGuardWord = "";
function guardWord() {
  let w; do { w = GUARD_WORDS[Math.floor(Math.random() * GUARD_WORDS.length)]; } while (w === lastGuardWord);
  return (lastGuardWord = w);
}
async function run(dry) {
  const b = build(dry), c = C();
  const danger = dry ? [] : dangerList(makeCtx(false));
  if (danger.length) {
    let ok = await confirmDanger(danger, b);
    if (ok === true && danger.some(d => d[2] === "destroy")) ok = await confirmReally(danger, b);
    if (ok === "dry") return run(true);
    if (!ok) return;
  }
  if (S.sim) return simulate(b, dry);
  try {
    const r = await api("Start", { engine: b.engine, args: b.line === null ? b.args : [], line: b.line || "", dir: b.dir || "", dry: !!dry });
    openTerm(r, dry);
  } catch (err) { toast(err.message || String(err)); }
}
// Second step for commands that delete: "Are you really sure?", with a random word to type.
function confirmReally(list, b) {
  return new Promise(res => {
    const word = guardWord(), names = list.filter(d => d[2] === "destroy" && d[3]).map(d => d[3]);
    const need = [word, ...names];
    const verb = S.sim ? "simulate" : "run";
    $("#confirmBody").innerHTML = `<h2 class="really">Are you really sure?</h2>
      <p>${list.filter(d => d[2] === "destroy").map(d => `<code>${esc(d[0])}</code>`).join(", ")} ${S.sim ? "would delete or move files for real. Practise the check here: nothing runs in simulation." : "deletes or moves files, and <b>there's no undo</b>. Check the command once more:"}</p>
      <p class="cmdline">${esc(commandText(b))}</p>
      <label class="guard">To ${verb} it, type <b class="gword">${esc(word)}</b><input id="cfWord" autocomplete="off" spellcheck="false" aria-label="Type ${esc(word)} to ${verb} it"></label>
      ${names.map((n, i) => `<label class="guard">…and the disk's name, <b class="gword">${esc(n)}</b><input class="cfName" data-i="${i}" autocomplete="off" spellcheck="false" aria-label="Type ${esc(n)}"></label>`).join("")}
      <div class="btns"><button id="cfCancel">Cancel</button><button class="secondary" id="cfDry">Dry run first</button><button class="danger" id="cfRun" disabled>${S.sim ? "Simulate it" : "Run it"}</button></div>`;
    $("#mConfirm").hidden = false;
    const inputs = [$("#cfWord"), ...document.querySelectorAll("#confirmBody .cfName")];
    const matches = () => inputs.every((el, i) => el.value.trim().toUpperCase() === need[i].toUpperCase());
    const done = v => { $("#mConfirm").hidden = true; res(v); };
    inputs.forEach(el => {
      el.oninput = () => { $("#cfRun").disabled = !matches(); el.classList.toggle("ok", el.value.trim().toUpperCase() === need[inputs.indexOf(el)].toUpperCase()); };
      el.onkeydown = e => { if (e.key === "Enter" && matches()) done(true); };
    });
    $("#cfCancel").onclick = () => done(false); $("#cfDry").onclick = () => done("dry"); $("#cfRun").onclick = () => { if (matches()) done(true); };
    $("#cfWord").focus();
  });
}
function confirmDanger(list, b) {
  return new Promise(res => {
    $("#confirmBody").innerHTML = `<h2>${esc(val(C().confirmTitle, makeCtx(false)) || "This command changes or deletes files")}</h2>
      <ul>${list.map(([f, eff, lvl]) => `<li><code>${esc(f)}</code>: ${esc(eff)}${lvl === "destroy" ? ' <span class="risk danger">deletes</span>' : ""}</li>`).join("")}</ul>
      <p style="font:13px var(--mono);background:#0A141B;padding:8px 10px;border-radius:8px;word-break:break-all">${esc(commandText(b))}</p>
      <p>${S.sim ? "Simulation is on, so nothing will really run: this is the check you'd see before running it for real." : "A dry run shows exactly what would be affected without changing anything."}</p>
      <div class="btns"><button id="cfCancel">Cancel</button><button class="secondary" id="cfDry">Dry run first</button><button class="danger" id="cfRun">${list.some(d => d[2] === "destroy") ? "Continue…" : S.sim ? "Simulate it" : "Run it"}</button></div>`;
    $("#mConfirm").hidden = false;
    const done = v => { $("#mConfirm").hidden = true; res(v); };
    $("#cfCancel").onclick = () => done(false); $("#cfDry").onclick = () => done("dry"); $("#cfRun").onclick = () => done(true);
    $("#cfDry").focus();
  });
}
// ---------------- simulation ----------------
// Shows what a command would do without running anything. A command can supply
// simulate(ctx) returning sample output lines; otherwise its summary is used.
const htmlText = h => { const d = document.createElement("div"); d.innerHTML = h; return d.textContent.replace(/\s+/g, " ").trim(); };
function simulate(b, dry) {
  const c = C(), ctx = makeCtx(!!dry);
  $("#term").hidden = false; $("#log").innerHTML = ""; JOB.next = 0;
  const L = [{ text: "SIMULATION: nothing was run, and nothing on this computer changed.", stream: "sim" },
             { text: "$ " + commandText(b), stream: "info" }];
  let out = null;
  try { out = c.simulate ? c.simulate.call(c, ctx) : null; } catch (e) { out = null; }
  if (out && out.length) {
    L.push({ text: "Sample output (example files and names, not yours):", stream: "info" });
    out.forEach(x => L.push({ text: x, stream: "out" }));
  } else {
    const { L: S2, W } = c.summary.call(c, makeCtx(false));
    L.push({ text: "What it would do:", stream: "info" });
    S2.forEach(x => L.push({ text: "• " + htmlText(x), stream: "out" }));
    (W || []).forEach(([, t]) => L.push({ text: "! " + htmlText(t), stream: "info" }));
  }
  L.push({ text: "To run it for real, switch off Simulation (the green light, Alt+S, or Settings).", stream: "sim" });
  appendLines(L);
  $("#termState").textContent = "Simulated: nothing changed"; $("#termState").className = "term-state ok";
  $("#btnStop").disabled = true;
  $("#progFill").style.width = "0%"; $("#progStats").textContent = ""; document.querySelector("#term .prog").hidden = true;
}
function openTerm(r, dry) {
  document.querySelector("#term .prog").hidden = false;
  $("#term").hidden = false; $("#log").innerHTML = ""; JOB.next = 0;
  const added = r.added || [];
  appendLines([{ text: (dry ? "DRY RUN — nothing will change." : "Running…") + (added.length ? "  csCommandCoach added: " + added.join("; ") : ""), stream: "info" }]);
  $("#termState").textContent = dry ? "Dry run in progress" : "Running";
  $("#termState").className = "term-state";
  $("#btnStop").disabled = false;
  if (!JOB.polling) { JOB.polling = true; poll(); }
}
function appendLines(lines) {
  const log = $("#log"), atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  const frag = document.createDocumentFragment();
  for (const l of lines) { const d = document.createElement("div"); if (l.stream !== "out") d.className = l.stream; d.textContent = l.text; frag.appendChild(d); }
  log.appendChild(frag);
  while (log.childNodes.length > 6000) log.removeChild(log.firstChild);
  if (atBottom) log.scrollTop = log.scrollHeight;
}
const fmtDur = s => { if (s < 0 || !isFinite(s)) return "—"; s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
const fmtB = b => { if (!b) return "0 B"; const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; while (b >= 1024 && i < 4) { b /= 1024; i++; } return b.toFixed(i ? 1 : 0) + " " + u[i]; };
async function poll() {
  let st;
  try { st = await api("Poll", JOB.next); } catch (err) { JOB.polling = false; toast(err.message); return; }
  JOB.lastStatus = st;
  if (st.dropped) appendLines([{ text: `… ${st.dropped} older lines not shown …`, stream: "info" }]);
  if (st.lines && st.lines.length) appendLines(st.lines.slice(st.lines[0].n < JOB.next ? JOB.next - st.lines[0].n : 0));
  JOB.next = st.next;
  const p = st.progress || {}, fill = $("#progFill"), known = p.percent >= 0;
  fill.classList.toggle("indet", !known && st.running);
  fill.style.width = (known ? p.percent : st.running ? 30 : (st.exit && st.exit.ok ? 100 : 0)) + "%";
  const stats = [`<span><b>Status</b>${esc(p.phase === "scanning" ? "estimating" : p.phase || "")}</span>`];
  if (known) stats.push(`<span><b>Done</b>${p.percent.toFixed(p.percent < 10 ? 1 : 0)}%</span>`);
  if (p.bytesTotal) stats.push(`<span><b>Data</b>${fmtB(p.bytesDone)} of ~${fmtB(p.bytesTotal)}</span>`);
  if (p.filesTotal) stats.push(`<span><b>Files</b>${p.filesDone} of ${p.filesTotal}</span>`);
  else if (p.lines) stats.push(`<span><b>Lines</b>${p.lines.toLocaleString()}</span>`);
  if (p.rate) stats.push(`<span><b>Speed</b>${esc(p.rate)}</span>`);
  stats.push(`<span><b>Elapsed</b>${fmtDur(p.elapsed || 0)}</span>`);
  if (st.running && known) stats.push(`<span><b>Time left</b>${p.etaSeconds >= 0 ? "~" + fmtDur(p.etaSeconds) : "estimating…"}</span>`);
  if (p.current && st.running) stats.push(`<span class="cur" title="${esc(p.current)}">${esc(p.current)}</span>`);
  if (p.note) stats.push(`<span class="cur">${esc(p.note)}</span>`);
  $("#progStats").innerHTML = stats.join("");
  $(".prog-note").hidden = !p.bytesTotal && !p.filesTotal; // the note is about copies: only show it when files or data are being counted
  if (st.running) { setTimeout(poll, 400); renderCommand(); return; }
  JOB.polling = false;
  $("#btnStop").disabled = true;
  if (st.exit) {
    const s = $("#termState");
    s.textContent = (st.exit.ok ? "✓ " : "✗ ") + "Exit code " + st.exit.code + ": " + st.exit.meaning;
    s.className = "term-state " + (st.exit.ok ? "ok" : "bad");
  }
  renderCommand();
}

// ---------------- help & about ----------------
function openHelp(focusId) {
  const sections = helpSections(C(), INFO);
  $("#helpNav").innerHTML = `<div class="hn-brand">${mark(34)}<span><b>cs</b>CommandCoach help</span></div>` +
    sections.map(s => `<a data-s="${s.id}" class="${s.sub ? "sub" : ""}">${esc(s.title)}</a>`).join("");
  $("#helpBody").innerHTML = sections.map(s => `<section id="h-${s.id}">${s.html}</section>`).join("");
  $("#mHelp").hidden = false;
  $("#helpNav").onclick = e => { const a = e.target.closest("[data-s]"); if (!a) return; document.getElementById("h-" + a.dataset.s).scrollIntoView({ behavior: "smooth" }); };
  $("#helpBody").onclick = e => { const a = e.target.closest("a[data-url]"); if (a) { e.preventDefault(); api("OpenURL", a.dataset.url).catch(() => window.open(a.dataset.url)); } };
  $("#helpBody").scrollTop = 0;
  if (focusId && focusId[0] !== "@") {
    const row = document.getElementById("ref-" + focusId);
    if (row) { row.classList.add("hot"); setTimeout(() => row.scrollIntoView({ block: "center" }), 30); }
  } else if (focusId && C().help) {
    const first = C().help(INFO)[0];
    if (first) setTimeout(() => document.getElementById("h-" + first.id).scrollIntoView(), 30);
  }
}
function openAbout() {
  $("#aboutBody").innerHTML = aboutHTML(INFO);
  $("#mAbout").hidden = false;
  $("#aboutBody").onclick = e => {
    const a = e.target.closest("a[data-url]"); if (a) { e.preventDefault(); api("OpenURL", a.dataset.url).catch(() => window.open(a.dataset.url)); return; }
    if (e.target.closest("[data-close]")) $("#mAbout").hidden = true;
  };
}

// ---------------- start ----------------
async function start() {
  load();
  $("#brand").innerHTML = mark(40);
  try { INFO = await api("Info"); } catch (err) { toast("Couldn't reach csCommandCoach: " + err.message); }
  const vis = visibleCommands();
  if (!vis.includes(S.cmd)) S.cmd = vis[0];
  for (const id of COMMAND_ORDER) if (!S.per[id] || !S.per[id].o) initPer(id);
  $("#compact").checked = !!S.compact;
  wire(); renderAll();
  if (!native()) setInterval(() => api("Ping").catch(() => {}), 5000);
  if (INFO.busy) { $("#term").hidden = false; JOB.polling = true; poll(); }
}
start();
