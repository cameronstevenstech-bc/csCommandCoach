// sed (Linux edition): find and replace, delete, show or add lines in a file.
// From the GNU sed manual (4.9): -i[SUFFIX] edits in place, writing a temporary file and
// renaming it over the original, with SUFFIX keeping a backup (no suffix = no backup);
// "-Ei" is -E plus -i but "-iE" makes "E" the backup suffix; -n with -i and no p empties
// the file; s///I ignores case (GNU); & is the whole match and \1..\9 the groups;
// "a text" (GNU one-line form) adds a line after; exit 0 ok, 1 bad script, 2 a file
// couldn't be opened (sed carried on), 4 I/O error.
// csCommandCoach writes options separately (-E -i.bak), never joined, to avoid the -iE trap.
"use strict";

const SED_TASKS = [["replace", "Find and replace"], ["delete", "Delete lines"], ["show", "Show some lines"], ["add", "Add a line"]];
const sedTask = f => (f && f.task) || "replace";
const sedFlav = o => (o && o.ptype) || "literal";
const sedInPlace = o => !!(o && o.out);   // "" screen, "bak" -i.SUFFIX, "i" -i
// a delimiter not used in the text, so nothing needs escaping
const sedDelim = (...s) => ["/", "|", "#", ",", ":", "@", "%"].find(d => !s.some(x => (x || "").includes(d))) || "/";
// plain text -> a basic regex that matches it exactly
const sedLit = s => s.replace(/[\\.*[\]^$]/g, "\\$&");
const sedPat = (p, o) => sedFlav(o) === "literal" ? sedLit(p) : p;
const sedRepl = (r, o) => sedFlav(o) === "literal" ? r.replace(/[\\&]/g, "\\$&") : r;
const sedAddr = (p, o, d) => p ? (d === "/" ? `/${sedPat(p, o)}/` : `\\${d}${sedPat(p, o)}${d}`) + (o.I ? "I" : "") : "";
const sedLines = s => (s || "").replace(/\r/g, "").split("\n");
const SED_SAMPLE = "# settings.conf\nserver=old.example.com\nport=8080\nbackup_server=old.example.com\n# end";

// The script sed runs (preview = only the changed / affected lines, with -n and p)
function sedScript(f, o, preview) {
  const t = sedTask(f), find = f.find || "", d = sedDelim(find, f.repl, f.only, f.from, f.to);
  switch (t) {
    case "replace": {
      const only = (f.only || "").trim() ? sedAddr(f.only.trim(), o, d) : "";
      return `${only}s${d}${sedPat(find, o)}${d}${sedRepl(f.repl || "", o)}${d}${o.g ? "g" : ""}${o.I ? "I" : ""}${preview || o.changed ? "p" : ""}`;
    }
    case "delete": return sedAddr(find, o, d) + (preview ? "p" : "d");
    case "show":
      if (f.range === "between") return `${sedAddr((f.from || "").trim(), o, d)},${sedAddr((f.to || "").trim(), o, d)}p`;
      return `${(f.from || "").trim()},${(f.to || "").trim() || "$"}p`;
    case "add": return sedAddr(find, o, d) + (preview ? "p" : `${f.where === "before" ? "i" : "a"} ${f.text || ""}`);
  }
}

// JS model of the script, for the live test and simulation
function sedModel(f, o) {
  const flav = sedFlav(o) === "literal" ? "literal" : sedFlav(o);
  const rx = (p, g) => { try { return p ? new RegExp(patToJS(p, flav), (g ? "g" : "") + (o.I ? "i" : "")) : null; } catch (e) { return null; } };
  const jsRepl = r => sedFlav(o) === "literal" ? r.replace(/\$/g, "$$$$") : r.replace(/\$/g, "$$$$").replace(/\\(\d)/g, "$$$1").replace(/(^|[^\\])&/g, "$1$$&").replace(/\\&/g, "&").replace(/\\\\/g, "\\");
  return { rx, jsRepl };
}
// Runs the model over lines: [{ text, mark }] where mark is "chg", "del", "add", "show" or ""
function sedApply(f, o, lines) {
  const t = sedTask(f), { rx, jsRepl } = sedModel(f, o), out = [];
  if (t === "replace") {
    const r = rx(f.find, o.g), only = (f.only || "").trim() ? rx(f.only.trim()) : null;
    if (!r) return null;
    for (const l of lines) {
      if (only && !only.test(l)) { out.push({ text: l, mark: "" }); continue; }
      r.lastIndex = 0; const n = l.replace(r, jsRepl(f.repl || ""));
      out.push({ text: n, mark: n !== l || r.test(l) ? "chg" : "", was: l });
    }
  } else if (t === "delete") {
    const r = rx(f.find); if (!r) return null;
    for (const l of lines) out.push({ text: l, mark: r.test(l) ? "del" : "" });
  } else if (t === "add") {
    const r = rx(f.find); if (!r) return null;
    for (const l of lines) {
      const hit = r.test(l), add = { text: (f.text || "").replace(/^\s+/, ""), mark: "add" };
      if (hit && f.where === "before") out.push(add);
      out.push({ text: l, mark: "" });
      if (hit && f.where !== "before") out.push(add);
    }
  } else {
    if (f.range === "between") {
      const a = rx((f.from || "").trim()), b = rx((f.to || "").trim()); if (!a || !b) return null;
      let on = false;
      for (const l of lines) { if (!on && a.test(l)) { on = true; out.push({ text: l, mark: "show" }); continue; } if (on) { out.push({ text: l, mark: "show" }); if (b.test(l)) on = false; continue; } out.push({ text: l, mark: "" }); }
    } else {
      const a = parseInt(f.from, 10) || 1, b = /^\d+$/.test((f.to || "").trim()) ? parseInt(f.to, 10) : Infinity;
      lines.forEach((l, i) => out.push({ text: l, mark: i + 1 >= a && i + 1 <= b ? "show" : "" }));
    }
  }
  return out;
}

registerCommand({
  id: "sed", name: "sed", title: "Find and replace, delete, show or add lines in a file", os: "linux", engine: "sed", mode: "args",
  quote: shQuote,
  runLabel: ctx => sedInPlace(ctx.o) && sedTask(ctx.f) !== "show" ? "Edit the file" : "Show the result",
  dryLabel: "Preview: only the lines it would change",
  noDry: ctx => sedTask(ctx.f) === "show" || !sedInPlace(ctx.o),
  confirmTitle: "This changes the file itself",
  about: "sed (stream editor) reads a file line by line and changes the text as it goes: replace words, delete lines, print a range, add a line. On its own it only prints the result and the file is untouched; with -i it rewrites the file.",
  layout: "sed [-E] [-n] [-i[.bak]] 'SCRIPT' FILE   ·   s/FIND/REPLACE/g · /PATTERN/d · 10,20p · /PATTERN/a TEXT",
  groups: [
    { id: "match", name: "How to match", short: "Match", slot: "which", when: (o, f) => !(sedTask(f) === "show" && f.range !== "between") },
    { id: "out", name: "Where the result goes", short: "Result", slot: "output", when: (o, f) => sedTask(f) !== "show" },
    { id: "help", name: "Pattern helper", short: "Helper", slot: "details", when: (o, f) => sedFlav(o) !== "literal" && !(sedTask(f) === "show" && f.range !== "between") },
  ],
  fields: [
    { id: "task", kind: "seg", label: "What do you want to do?", choices: SED_TASKS },
    { id: "range", kind: "seg", label: "Which lines?", choices: [["lines", "By line number"], ["between", "From one pattern to another"]], show: fc => sedTask(fc.f) === "show" },
    { id: "find", kind: "text", dot: "src", label: fc => ({ replace: "Find", delete: "Delete lines containing", add: "Next to lines containing" })[sedTask(fc.f)] || "Find",
      ph: fc => ({ replace: "old.example.com", delete: "^#", add: "^port=" })[sedTask(fc.f)], show: fc => sedTask(fc.f) !== "show" },
    { id: "repl", kind: "text", dot: "src", label: "Replace with (blank = remove it)", ph: "new.example.com", show: fc => sedTask(fc.f) === "replace" },
    { id: "only", kind: "text", dot: "src", label: "Only on lines containing (optional)", ph: "backup_", show: fc => sedTask(fc.f) === "replace" },
    { id: "where", kind: "seg", label: "Add it", choices: [["after", "After each matching line (a)"], ["before", "Before each matching line (i)"]], show: fc => sedTask(fc.f) === "add" },
    { id: "text", kind: "text", dot: "src", label: "Line to add", ph: "timeout=30", show: fc => sedTask(fc.f) === "add" },
    { id: "from", kind: "text", dot: "src", label: fc => fc.f.range === "between" ? "From the line containing" : "From line", ph: fc => fc.f.range === "between" ? "BEGIN" : "10", inline: true, show: fc => sedTask(fc.f) === "show" },
    { id: "to", kind: "text", dot: "src", label: fc => fc.f.range === "between" ? "To the line containing" : "To line (blank = the end)", ph: fc => fc.f.range === "between" ? "END" : "20", inline: true, show: fc => sedTask(fc.f) === "show" },
    { id: "path", kind: "path", dot: "dst", label: "File", browse: "Choose a file", ph: "/home/cameron/settings.conf" },
    { id: "sample", kind: "lines", label: "Sample lines to try it on (optional; no file is touched)", rows: 4, ph: "Paste a few lines here to see the result before you run it." },
  ],
  defaults: { task: "replace", range: "lines", find: "", repl: "", only: "", where: "after", text: "", from: "", to: "", path: "", sample: "" },
  legend: [["src", "what to do", "var(--c-src)"], ["dst", "the file", "var(--c-dst)"]],
  options: [
    { id: "ptype", g: "match", flag: "(plain) / -E / basic", label: "What you typed is", type: "choice", risk: "info",
      choices: [
        { v: "literal", label: "Plain text (recommended)", what: "Every character means itself: dots, stars and slashes included. csCommandCoach adds the backslashes sed needs." },
        { v: "ere", label: "-E  extended regex", what: "Patterns with + ? | ( ) { } as symbols, like grep -E. In the replacement, & is the whole match and \\1 the first ( ) group." },
        { v: "bre", label: "Basic regex (sed's default)", what: "+ ? | ( ) { } need a backslash to be symbols: \\( \\)." },
      ],
      what: "How sed reads the Find text.", effect: "Most find-and-replace jobs are plain text; a regex is for patterns like 'any number'." },
    { id: "g", g: "match", flag: "g", label: "Every match on a line (g)", type: "flag", risk: "safe", show: (o, f) => sedTask(f) === "replace",
      what: "Without g, sed replaces only the first match on each line.", effect: "Almost always wanted." },
    { id: "I", g: "match", flag: "I", label: "Ignore upper and lower case (I)", type: "flag", risk: "safe",
      what: "Matches Server, SERVER and server alike.", effect: "A GNU sed extension (every Linux has GNU sed; macOS's sed doesn't)." },
    ...patBlocks("help", "find", o => sedFlav(o) === "literal" ? "literal" : sedFlav(o)),
    { id: "out", g: "out", flag: "-i", label: "Change the file?", type: "choice", risk: "danger",
      choices: [
        { v: "", label: "No: just show the result (safe)", what: "Prints the whole changed text. The file isn't touched." },
        { v: "bak", label: "-i.bak  edit the file, keep a backup", what: "Rewrites the file and keeps the original as FILE.bak." },
        { v: "i", label: "-i  edit the file, no backup", what: "Rewrites the file. There is no undo." },
      ],
      what: "Whether sed rewrites the file (in place, -i).", effect: "Use Preview first: it shows only the lines that would change." },
    { id: "suffix", g: "out", flag: "SUFFIX", label: "Backup ending", type: "text", risk: "info", ph: ".bak", show: o => o.out === "bak",
      what: "Added to the file's name for the backup.", effect: "Run it twice and the second backup replaces the first: the original is gone." , arg: () => [] },
    { id: "changed", g: "out", flag: "-n …p", label: "Show only the lines that change", type: "flag", risk: "safe", show: (o, f) => sedTask(f) === "replace" && !o.out,
      what: "Adds -n and the p flag, so sed prints only the lines it changed.", effect: "A quick way to check before using -i." },
  ],
  presets: [
    { id: "swap", name: "Replace a word in a file", desc: "Shows the result; the file isn't touched.", fields: { task: "replace", find: "old.example.com", repl: "new.example.com", path: "" }, set: { ptype: "literal", g: true, I: false, out: "", changed: false } },
    { id: "edit", name: "Replace in the file (keep a backup)", desc: "sed -i.bak", danger: true, fields: { task: "replace", find: "old.example.com", repl: "new.example.com" }, set: { ptype: "literal", g: true, out: "bak", suffix: ".bak" } },
    { id: "nocomments", name: "Hide comment lines", desc: "/^#/d, shown on screen", fields: { task: "delete", find: "^#" }, set: { ptype: "bre", out: "" } },
    { id: "blank", name: "Delete blank lines", desc: "/^$/d", fields: { task: "delete", find: "^[[:space:]]*$" }, set: { ptype: "bre", out: "" } },
    { id: "lines", name: "Show lines 10 to 20", desc: "sed -n '10,20p'", fields: { task: "show", range: "lines", from: "10", to: "20" }, set: {} },
    { id: "add", name: "Add a line after a match", desc: "/^port=/a timeout=30", fields: { task: "add", find: "^port=", text: "timeout=30", where: "after" }, set: { ptype: "bre", out: "" } },
  ],

  ready: ctx => {
    const f = ctx.f, t = sedTask(f);
    if (!(f.path || "").trim()) return false;
    if (t === "show") return f.range === "between" ? !!(f.from || "").trim() && !!(f.to || "").trim() : /^\d+$/.test((f.from || "").trim()) && /^(\d*|\$)$/.test((f.to || "").trim());
    if (!(f.find || "")) return false;
    if (t === "add" && !(f.text || "").trim()) return false;
    if (/\n/.test((f.repl || "") + (f.text || ""))) return false;
    return true;
  },
  needsText: ctx => {
    const f = ctx.f, t = sedTask(f);
    if (t === "show") return f.range === "between" ? "Type both patterns, and choose a file." : "Type the first line number (and optionally the last), and choose a file.";
    if (!(f.find || "")) return "Type what to look for.";
    if (t === "add" && !(f.text || "").trim()) return "Type the line to add.";
    return "Choose a file.";
  },

  build(ctx) {
    const f = ctx.f, o = ctx.o, t = sedTask(f), dry = ctx.dry;
    const showLines = t === "show";
    if (sedFlav(o) === "ere" && !(showLines && f.range !== "between")) ctx.a("-E", "which", "ptype");
    const preview = dry && !showLines;
    if (showLines || preview || (o.changed && t === "replace" && !o.out)) ctx.a("-n", "output", showLines ? "@n" : preview ? "@n" : "changed");
    if (!dry && !showLines && o.out) ctx.a(o.out === "bak" ? "-i" + ((o.suffix || "").trim() || ".bak") : "-i", "output", "out");
    const missing = t !== "show" && !(f.find || "");
    missing ? ctx.t("'SCRIPT'", "src missing", "@script") : ctx.a(sedScript(f, o, preview), "src", "@script");
    const p = (f.path || "").trim();
    if (p.startsWith("-")) ctx.a("--", "dst", "@dd");
    ctx.pathTok(p, "dst", "@path", "FILE");
  },

  danger(ctx) {
    const o = ctx.o, f = ctx.f;
    if (sedTask(f) === "show" || !o.out) return [];
    const file = (f.path || "the file").trim();
    if (o.out === "i") return [["-i", `Rewrites ${file} with no backup. If the pattern matches more than you meant, the old text is gone.`, "destroy"]];
    const suf = (o.suffix || "").trim() || ".bak";
    return [[`-i${suf}`, `Rewrites ${file}. The original is kept as ${file}${suf}, replacing any older backup of that name.`]];
  },

  summary(ctx) {
    const f = ctx.f, o = ctx.o, t = sedTask(f), L = [], W = [], file = (f.path || "").trim() || "the file";
    const what = sedFlav(o) === "literal" ? "the text" : "the pattern";
    const ic = o.I ? " (any case)" : "";
    if (t === "replace") L.push(`Replaces ${o.g ? "every" : "the first"} <code>${escH(f.find || "FIND")}</code>${ic} ${o.g ? "" : "on each line "}with <code>${escH(f.repl || "")}</code>${f.repl ? "" : " (nothing: removes it)"}${(f.only || "").trim() ? `, only on lines containing <code>${escH(f.only.trim())}</code>` : ""}.`);
    if (t === "delete") L.push(`Leaves out every line containing ${what} <code>${escH(f.find || "PATTERN")}</code>${ic}.`);
    if (t === "add") L.push(`Adds <code>${escH((f.text || "TEXT").replace(/^\s+/, ""))}</code> as a new line ${f.where === "before" ? "before" : "after"} each line containing <code>${escH(f.find || "PATTERN")}</code>${ic}.`);
    if (t === "show") L.push(f.range === "between"
      ? `Prints from each line containing <code>${escH(f.from || "A")}</code> to the next line containing <code>${escH(f.to || "B")}</code>. If the second never turns up, it prints to the end of the file.`
      : `Prints lines ${escH(f.from || "N")} to ${escH((f.to || "").trim() || "the end")} (-n stops sed printing every line; p prints the chosen ones).`);
    if (t === "show") L.push("It only reads; the file isn't changed.");
    else if (!o.out) L.push(`It prints the result. <b>${escH(file)} isn't changed.</b> To keep the result, choose an <i>edit the file</i> option, or add <code>&gt; new-file</code> in a terminal (never the same file: that empties it).`);
    else L.push(`It rewrites <b>${escH(file)}</b>${o.out === "bak" ? `, keeping the original as <code>${escH(file + ((o.suffix || "").trim() || ".bak"))}</code>` : ", with <b>no backup</b>"}. Preview first: it shows only the lines that would change.`);
    if (t === "add" && /^\s/.test(f.text || "")) W.push(["info", "GNU sed drops spaces at the start of the added line. To keep them, write a backslash first: <code>a \\   text</code>."]);
    if (t !== "show" && sedFlav(o) === "literal" && /[.*[\]^$]/.test((f.find || "") + (f.only || ""))) L.push("Plain text: characters like . * [ ] ^ $ are matched as themselves (csCommandCoach adds the backslashes).");
    if (sedFlav(o) !== "literal" && t === "replace" && /&/.test(f.repl || "") && !/\\&/.test(f.repl || "")) W.push(["info", "In a regex replacement, &amp; means 'the whole match'. Write \\&amp; for a real ampersand, or choose Plain text."]);
    if (t === "replace" && sedFlav(o) !== "literal" && /\\[1-9]/.test(f.repl || "") && !(sedFlav(o) === "ere" ? /(^|[^\\])\(/.test(f.find || "") : /\\\(/.test(f.find || ""))) W.push(["caution", `The replacement uses ${escH((f.repl.match(/\\[1-9]/) || [""])[0])}, but the pattern has no ${sedFlav(o) === "ere" ? "( )" : "\\( \\)"} group, so sed stops with "invalid reference". ${sedFlav(o) === "ere" ? "" : "With basic regex, groups are written \\( \\); or choose -E extended."}`]);
    if (sedFlav(o) === "bre" && /[+?|(){}]/.test((f.find || "").replace(/\\./g, ""))) W.push(["caution", "Basic regex treats + ? | ( ) { } as ordinary characters. Choose <b>-E extended</b> if you meant them as pattern symbols."]);
    if (sedTask(f) !== "show" && f.sample) {
      const res = sedApply(f, o, sedLines(f.sample));
      if (!res) W.push(["caution", "The pattern can't be read; check the brackets and backslashes."]);
      else {
        const shown = res.filter(r => r.mark).length;
        const rows = res.map(r => `<tr class="${r.mark ? "hit" : ""}"><td>${{ chg: "changed", del: "deleted", add: "added", show: "shown" }[r.mark] || ""}</td><td><code>${escH(r.text)}</code>${r.mark === "chg" && r.was !== r.text ? `<br><span style="color:var(--mute)">was: ${escH(r.was)}</span>` : ""}</td></tr>`).join("");
        L.push(`<p><b>Try-out</b> on your sample lines: <b>${shown}</b> line${shown === 1 ? "" : "s"} affected.</p><table class="ptest">${rows}</table>`);
      }
    }
    return { L, W };
  },

  explain(id) {
    return {
      "@script": { flag: "'SCRIPT'", label: "The sed script", slotColor: "var(--c-src)", what: "s/FIND/REPLACE/flags replaces; /PATTERN/d deletes; N,Mp prints; /PATTERN/a TEXT adds after. The / can be any character, so csCommandCoach picks one your text doesn't use.", effect: "Single quotes stop the shell changing $ * and \\." },
      "@n": { flag: "-n", label: "Quiet", slotColor: "var(--c-output)", what: "Stops sed printing every line; only lines with p are printed.", effect: "Never combine -n with -i without p: the file ends up empty (GNU sed manual)." },
      "@path": { flag: "FILE", label: "The file", slotColor: "var(--c-dst)", what: "The file to read (and, with -i, rewrite).", effect: "" },
      "@dd": { flag: "--", label: "End of options", slotColor: "var(--c-dst)", what: "The file name starts with -, so -- stops sed reading it as an option.", effect: "" },
    }[id];
  },

  powershell(ctx) {
    const f = ctx.f, o = ctx.o, t = sedTask(f), file = ((f.path || "FILE").trim()).replace(/'/g, "''");
    const q = s => "'" + (s || "").replace(/'/g, "''") + "'";
    const pat = p => sedFlav(o) === "literal" ? `[regex]::Escape(${q(p)})` : q(p);
    const cs = o.I ? "-replace" : "-creplace", m = o.I ? "-match" : "-cmatch";
    const save = o.out ? ` | Set-Content '${file}'` : "";
    const bak = o.out === "bak" ? `Copy-Item '${file}' '${file}${(o.suffix || "").trim() || ".bak"}'; ` : "";
    switch (t) {
      case "replace": return { code: `${bak}(Get-Content '${file}') ${cs} ${pat(f.find)}, ${q(sedFlav(o) === "literal" ? (f.repl || "").replace(/\$/g, "$$$$") : (f.repl || "").replace(/\\(\d)/g, "$$$1").replace(/(^|[^\\])&/g, "$1$$0"))}${save}`, notes: "-replace changes every match (like g) and ignores case; -creplace matches case exactly. The parentheses read the whole file first, so writing back to it is safe." };
      case "delete": return { code: `${bak}(Get-Content '${file}') | Where-Object { $_ -notmatch ${pat(f.find)} }${save}`.replace("-notmatch", o.I ? "-notmatch" : "-cnotmatch"), notes: "Where-Object keeps the lines that don't match." };
      case "show": return f.range === "between"
        ? { code: `$on = $false; Get-Content '${file}' | ForEach-Object { if ($_ ${m} ${q(f.from)}) { $on = $true }; if ($on) { $_ }; if ($on -and $_ ${m} ${q(f.to)}) { $on = $false } }`, notes: "PowerShell has no range pattern, so a flag variable does the job." }
        : { code: `Get-Content '${file}' | Select-Object -Skip ${Math.max(0, (parseInt(f.from, 10) || 1) - 1)}${(f.to || "").trim() && f.to.trim() !== "$" ? ` -First ${Math.max(0, (parseInt(f.to, 10) || 0) - (parseInt(f.from, 10) || 1) + 1)}` : ""}`, notes: "Select-Object counts from 0, so line 10 is -Skip 9." };
      case "add": return { code: `${bak}(Get-Content '${file}') | ForEach-Object { ${f.where === "before" ? `if ($_ ${m} ${pat(f.find)}) { ${q(f.text)} }; $_` : `$_; if ($_ ${m} ${pat(f.find)}) { ${q(f.text)} }`} }${save}`, notes: "Each line is passed through, with the new line written next to the matches." };
    }
  },

  simulate(ctx) {
    const f = ctx.f, o = ctx.o, t = sedTask(f), lines = sedLines(f.sample && f.sample.trim() ? f.sample : t === "show" ? Array.from({ length: 24 }, (_, i) => `line ${i + 1}`).join("\n") : SED_SAMPLE);
    const res = sedApply(f, o, lines);
    if (!res) return ["sed: -e expression #1, char 12: unterminated `s' command"];
    if (ctx.dry || t === "show") return res.filter(r => r.mark && r.mark !== "del" ? true : ctx.dry && r.mark === "del").map(r => r.mark === "add" ? "" : r.text).filter((x, i, a) => !(t === "add" && x === ""));
    if (t === "replace" && o.changed && !o.out) return res.filter(r => r.mark === "chg").map(r => r.text);
    if (o.out) { const n = res.filter(r => r.mark).length, file = (f.path || "FILE").trim(); return [`(no output: ${file} was rewritten, ${n} line${n === 1 ? "" : "s"} affected${o.out === "bak" ? `; the original is in ${file}${(o.suffix || "").trim() || ".bak"}` : ""})`]; }
    return res.filter(r => r.mark !== "del").map(r => r.text);
  },

  help: () => [
    { id: "sed-basics", title: "sed in five commands", html: `
      <h2>sed in five commands</h2>
      <ul><li><code>sed 's/old/new/g' file</code> replaces every <i>old</i> with <i>new</i>. Without <code>g</code>, only the first on each line.</li>
      <li><code>sed '/^#/d' file</code> leaves out lines starting with #.</li>
      <li><code>sed -n '10,20p' file</code> prints lines 10 to 20; <code>sed -n '/BEGIN/,/END/p'</code> from one pattern to the next.</li>
      <li><code>sed '/^port=/a timeout=30' file</code> adds a line after each match (<code>i</code> adds before).</li>
      <li><code>sed -i.bak 's/old/new/g' file</code> changes the file itself and keeps <i>file.bak</i>.</li></ul>
      <p>Without <code>-i</code>, sed only prints. The file is never touched, so it's safe to experiment.</p>` },
    { id: "sed-inplace", title: "Editing in place (-i) safely", html: `
      <h2>Editing in place (-i) safely</h2>
      <ul><li><b>Preview first.</b> <code>sed -n 's/old/new/gp' file</code> prints only the lines that would change. csCommandCoach's Preview button does this.</li>
      <li><b>Keep a backup:</b> <code>-i.bak</code>. With plain <code>-i</code> there's no undo. Run it twice and the second .bak replaces the first.</li>
      <li><b>Write options separately.</b> <code>-E -i</code> or <code>-Ei</code> both work, but <code>-iE</code> means "back up with the ending E" (GNU sed manual).</li>
      <li><b>Never <code>-n</code> with <code>-i</code></b> unless the script prints with <code>p</code>: the file ends up empty.</li>
      <li><b>Never</b> <code>sed '…' file &gt; file</code>: the shell empties the file before sed reads it. Write to a new file, or use -i.</li>
      <li>-i replaces the file with a new one, so a symbolic link becomes an ordinary file unless you add <code>--follow-symlinks</code>.</li></ul>` },
    { id: "sed-slash", title: "Slashes, & and other surprises", html: `
      <h2>Slashes, &amp; and other surprises</h2>
      <ul><li>Paths contain <code>/</code>, the usual separator. Any character can separate: <code>s|/usr/local|/opt|g</code>. csCommandCoach picks one your text doesn't use.</li>
      <li>In the replacement, <code>&amp;</code> is the whole match and <code>\\1</code> the first <code>( )</code> group. For a real ampersand, write <code>\\&amp;</code>.</li>
      <li>A dot means "any character" in a pattern: <code>s/1.0/2.0/</code> also changes <i>1x0</i>. Choose <b>Plain text</b> and csCommandCoach writes <code>1\\.0</code>.</li>
      <li>Single quotes keep the shell away from <code>$ * \\</code>. To use a shell variable, close and reopen them: <code>'s/old/'"$NEW"'/g'</code>.</li>
      <li>sed works line by line, so a pattern can't span two lines without extra commands.</li>
      <li>sed's exit code is 0 even when nothing matched; look at the output to see whether anything changed.</li></ul>` },
    { id: "sed-patterns", title: "Patterns (and their traps)", html: PAT_HELP },
  ],
});
