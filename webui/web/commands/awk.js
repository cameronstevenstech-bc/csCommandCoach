// awk (Linux edition): columns, filters, totals and counts from text files.
// Programs are kept to what every awk understands (POSIX: -F, -v, NR, NF, $N, END,
// arrays, index()), so they behave the same in mawk (Ubuntu/Kubuntu's default awk),
// gawk (Fedora; Ubuntu Server) and busybox awk. --csv is gawk 5.3+ only (and BWK awk).
// awk only reads: it never changes the file.
"use strict";

const AWK_TASKS = [["cols", "Pick columns"], ["filter", "Keep matching rows"], ["total", "Add up a column"], ["count", "Count"]];
const awkTask = f => (f && f.task) || "cols";
const awkStr = s => '"' + String(s).replace(/[\\"]/g, "\\$&") + '"';
const awkNums = s => (s || "").split(/[\s,]+/).filter(x => /^\d+$/.test(x) && +x > 0).map(Number);
const awkCol = s => /^\d+$/.test((s || "").trim()) && +s > 0 ? +s : 0;
const AWK_SEPS = { "": "spaces or tabs", ",": "commas", "\\t": "tabs", ":": "colons", ";": "semicolons", "|": "| bars" };
const AWK_SAMPLE = "date,item,qty,price\n2026-12-01,coffee,2,4.50\n2026-12-01,bagel,1,3.25\n2026-12-02,coffee,3,4.50\n2026-12-03,tea,1,3.00\n2026-12-03,coffee,1,4.50";

// The test for "Keep matching rows"
function awkCond(f) {
  const c = awkCol(f.col), v = f.value || "", fld = c ? "$" + c : "$0";
  switch (f.test || "has") {
    case "has": return `index(${fld}, ${awkStr(v)})`;
    case "eq": return `${fld} == ${awkStr(v)}`;
    case "gt": return `${fld} + 0 > ${+v || 0}`;
    case "lt": return `${fld} + 0 < ${+v || 0}`;
  }
}

function awkProgram(f, o) {
  const t = awkTask(f), skip = o.header ? "NR > 1" : "", cols = awkNums(f.cols);
  const join = (...c) => c.filter(Boolean).join(" && ");
  const pr = cols.length ? `{ print ${cols.map(n => "$" + n).join(", ")} }` : "";
  const N = awkCol(f.col) || 1, G = awkCol(f.group);
  switch (t) {
    case "cols": return `${skip ? skip + " " : ""}${pr || "{ print $1 }"}`;
    case "filter": { const cond = join(skip, awkCond(f)); return pr ? `${cond} ${pr}` : cond; }
    case "total": {
      const pre = skip ? skip + " " : "";
      const how = f.how || "sum";
      if (G) return how === "avg"
        ? `${pre}{ s[$${G}] += $${N}; n[$${G}]++ } END { for (k in s) print k, s[k] / n[k] }`
        : `${pre}{ s[$${G}] += $${N} } END { for (k in s) print k, s[k] }`;
      if (how === "avg") return `${pre}{ s += $${N}; n++ } END { if (n) print s / n }`;
      if (how === "max") return `${pre}{ if (n++ == 0 || $${N} + 0 > m) m = $${N} + 0 } END { if (n) print m }`;
      return `${pre}{ s += $${N} } END { print s + 0 }`;
    }
    case "count":
      if (f.what === "per") return `${skip ? skip + " " : ""}{ c[$${awkCol(f.col) || 1}]++ } END { for (k in c) print c[k], k }`;
      return `${skip ? skip + " " : ""}{ n++; w += NF } END { print n + 0, "lines,", w + 0, "fields" }`;
  }
}

// JS model for the try-out and simulation (whitespace splitting as awk does by default)
function awkSplit(line, o) {
  const s = o.sep || "";
  if (o.csv && s === ",") { const out = []; let cur = "", q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; }
  if (!s) return line.trim() ? line.trim().split(/[ \t]+/) : [];
  return line.split(s === "\\t" ? "\t" : s);
}
const awkNum = x => { const m = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(x || ""); return m ? parseFloat(m[0]) : 0; };
const awkFmt = n => Number.isInteger(n) ? String(n) : String(+n.toPrecision(6));
function awkRun(f, o, lines) {
  const t = awkTask(f), ofs = { "": " ", "\\t": "\t", ",": ",", ";": ";" }[o.ofs || ""] ?? " ", cols = awkNums(f.cols), out = [];
  const rows = lines.filter((l, i) => !(o.header && i === 0)).filter(l => l !== "" || t === "count");
  const fld = (r, n) => n === 0 ? r.line : (r.f[n - 1] ?? "");
  const R = rows.map(line => ({ line, f: awkSplit(line, o) }));
  const pick = r => cols.length ? cols.map(n => fld(r, n)).join(ofs) : (t === "cols" ? fld(r, 1) : r.line);
  const N = awkCol(f.col) || 1, G = awkCol(f.group), C = awkCol(f.col);
  if (t === "cols") R.forEach(r => out.push(pick(r)));
  if (t === "filter") R.forEach(r => { const x = fld(r, C), v = f.value || ""; const ok = { has: () => x.includes(v), eq: () => x === v, gt: () => awkNum(x) > (+v || 0), lt: () => awkNum(x) < (+v || 0) }[f.test || "has"](); if (ok) out.push(pick(r)); });
  if (t === "total") {
    const how = f.how || "sum";
    if (G) { const s = {}, n = {}; R.forEach(r => { const k = fld(r, G); s[k] = (s[k] || 0) + awkNum(fld(r, N)); n[k] = (n[k] || 0) + 1; }); Object.keys(s).forEach(k => out.push(k + ofs + awkFmt(how === "avg" ? s[k] / n[k] : s[k]))); }
    else if (how === "max") { if (R.length) out.push(awkFmt(Math.max(...R.map(r => awkNum(fld(r, N)))))); }
    else { const s = R.reduce((a, r) => a + awkNum(fld(r, N)), 0); if (how === "avg") { if (R.length) out.push(awkFmt(s / R.length)); } else out.push(awkFmt(s)); }
  }
  if (t === "count") {
    if (f.what === "per") { const c = {}; R.forEach(r => { const k = fld(r, awkCol(f.col) || 1); c[k] = (c[k] || 0) + 1; }); Object.keys(c).forEach(k => out.push(c[k] + ofs + k)); }
    else out.push(`${R.length} lines, ${R.reduce((a, r) => a + r.f.length, 0)} fields`);
  }
  return out;
}

registerCommand({
  id: "awk", name: "awk", title: "Columns, filters and totals from text files", os: "linux", engine: "awk", mode: "args",
  quote: shQuote,
  runLabel: "Show the result", noDry: true,
  about: "awk reads a file line by line, splits each line into columns ($1, $2, …) and does something with them: print some columns, keep rows that match, add up a column, count. It's the quick way to get answers from logs, CSV exports and command output. It never changes the file.",
  layout: "awk [-F SEPARATOR] [-v OFS=…] 'CONDITION { ACTION }' FILE   ·   $1 = first column, $0 = whole line, NR = line number, NF = number of columns",
  groups: [
    { id: "split", name: "Columns", short: "Columns", slot: "which" },
    { id: "out", name: "Output", short: "Output", slot: "output" },
  ],
  fields: [
    { id: "task", kind: "seg", label: "What do you want to do?", choices: AWK_TASKS },
    { id: "cols", kind: "text", dot: "src", label: fc => awkTask(fc.f) === "filter" ? "Columns to show (blank = the whole line)" : "Columns to show, in order (e.g. 1 3)", ph: "1 3", show: fc => awkTask(fc.f) === "cols" || awkTask(fc.f) === "filter" },
    { id: "test", kind: "seg", label: "Keep rows where", choices: [["has", "contains"], ["eq", "is exactly"], ["gt", "is more than"], ["lt", "is less than"]], show: fc => awkTask(fc.f) === "filter" },
    { id: "col", kind: "text", dot: "src", label: fc => ({ filter: "Column (blank = anywhere in the line)", total: "Column to add up", count: "Column to count values of" })[awkTask(fc.f)] || "Column", ph: fc => awkTask(fc.f) === "filter" ? "2" : "3", inline: true,
      show: fc => awkTask(fc.f) === "filter" || awkTask(fc.f) === "total" || (awkTask(fc.f) === "count" && fc.f.what === "per") },
    { id: "value", kind: "text", dot: "src", label: "Value", ph: "coffee", inline: true, show: fc => awkTask(fc.f) === "filter" },
    { id: "how", kind: "seg", label: "Work out", choices: [["sum", "Total"], ["avg", "Average"], ["max", "Largest"]], show: fc => awkTask(fc.f) === "total" },
    { id: "group", kind: "text", dot: "src", label: "Separately for each value in column (optional)", ph: "2", inline: true, show: fc => awkTask(fc.f) === "total" && fc.f.how !== "max" },
    { id: "what", kind: "seg", label: "Count", choices: [["lines", "Lines and columns"], ["per", "How often each value appears"]], show: fc => awkTask(fc.f) === "count" },
    { id: "path", kind: "path", dot: "dst", label: "File", browse: "Choose a file", ph: "/home/cameron/sales.csv" },
    { id: "sample", kind: "lines", label: "Sample lines to try it on (optional; no file is read)", rows: 4, ph: "Paste a few lines here to see the result before you run it." },
  ],
  defaults: { task: "cols", cols: "", test: "has", col: "", value: "", how: "sum", group: "", what: "lines", path: "", sample: "" },
  legend: [["src", "the program", "var(--c-src)"], ["dst", "the file", "var(--c-dst)"]],
  options: [
    { id: "sep", g: "split", flag: "-F", label: "Columns are separated by", type: "choice", risk: "info",
      choices: [
        { v: "", label: "Spaces or tabs (awk's default)", what: "Any run of spaces or tabs separates columns; spaces at the start are ignored." },
        { v: ",", label: "-F ,  commas (CSV)", what: "Simple CSV. A comma inside quotes still splits: see the CSV option." },
        { v: "\\t", label: "-F '\\t'  tabs only", what: "Tab-separated files, where a column may contain spaces." },
        { v: ":", label: "-F :  colons", what: "Like /etc/passwd." },
        { v: ";", label: "-F ';'  semicolons", what: "CSV from spreadsheets set to European number formats." },
        { v: "|", label: "-F '|'  bars", what: "Bar-separated exports." },
      ],
      what: "How awk splits each line into $1, $2, …", effect: "Getting this wrong is the usual reason $3 comes out empty." },
    { id: "csv", g: "split", flag: "--csv", label: "Real CSV: commas inside quotes (gawk 5.3 or newer)", type: "flag", risk: "info", show: o => o.sep === ",",
      what: "Understands \"Smith, John\" as one column.", effect: "Only gawk 5.3+ has it. Ubuntu and Kubuntu's default awk is mawk, which stops with an error: install gawk (sudo apt install gawk)." },
    { id: "header", g: "split", flag: "NR > 1", label: "Skip the first line (headings)", type: "flag", risk: "safe",
      what: "Adds NR > 1, so line 1 (the column names) is left out.", effect: "NR is the line number." },
    { id: "ofs", g: "out", flag: "-v OFS=", label: "Separate the output columns with", type: "choice", risk: "safe", show: (o, f) => awkTask(f) !== "count" || f.what === "per",
      choices: [
        { v: "", label: "A space (default)", what: "" },
        { v: "\\t", label: "A tab", what: "Lines up in a terminal and pastes into a spreadsheet." },
        { v: ",", label: "A comma", what: "Makes CSV." },
        { v: ";", label: "A semicolon", what: "" },
      ],
      what: "What awk puts between columns it prints (the comma in print $1, $3).", effect: "" },
  ],
  presets: [
    { id: "first", name: "First column of a file", desc: "awk '{ print $1 }'", fields: { task: "cols", cols: "1" }, set: { sep: "", header: false, ofs: "" } },
    { id: "csvcols", name: "Two columns from a CSV", desc: "awk -F , '{ print $2, $4 }'", fields: { task: "cols", cols: "2 4" }, set: { sep: ",", header: true, ofs: "\\t", csv: false } },
    { id: "rows", name: "Rows where a column matches", desc: "$2 == \"coffee\"", fields: { task: "filter", test: "eq", col: "2", value: "coffee", cols: "" }, set: { sep: ",", header: true } },
    { id: "sum", name: "Add up a column", desc: "{ s += $3 } END { print s }", fields: { task: "total", col: "3", how: "sum", group: "" }, set: { sep: ",", header: true } },
    { id: "pergroup", name: "Total per item", desc: "s[$2] += $3", fields: { task: "total", col: "3", how: "sum", group: "2" }, set: { sep: ",", header: true, ofs: "\\t" } },
    { id: "users", name: "Accounts in /etc/passwd", desc: "awk -F : '{ print $1, $7 }'", fields: { task: "cols", cols: "1 7", path: "/etc/passwd" }, set: { sep: ":", header: false, ofs: "\\t" } },
  ],

  ready: ctx => {
    const f = ctx.f, t = awkTask(f);
    if (!(f.path || "").trim()) return false;
    if (t === "cols" && !awkNums(f.cols).length) return false;
    if (t === "filter" && !(f.value || "")) return false;
    if (t === "filter" && (f.test === "gt" || f.test === "lt") && !/^-?\d+(\.\d+)?$/.test((f.value || "").trim())) return false;
    if (t === "total" && !awkCol(f.col)) return false;
    return true;
  },
  needsText: ctx => {
    const f = ctx.f, t = awkTask(f);
    if (t === "cols" && !awkNums(f.cols).length) return "Type the column numbers to show, e.g. 1 3.";
    if (t === "filter" && !(f.value || "")) return "Type the value to look for.";
    if (t === "filter" && (f.test === "gt" || f.test === "lt")) return "More than / less than need a number.";
    if (t === "total" && !awkCol(f.col)) return "Type the column number to add up.";
    return "Choose a file.";
  },

  build(ctx) {
    const f = ctx.f, o = ctx.o;
    if (o.sep === "," && o.csv) ctx.a("--csv", "which", "csv");
    else if (o.sep) { ctx.a("-F", "which", "sep"); ctx.a(o.sep, "which", "sep"); }
    if (o.ofs && (awkTask(f) !== "count" || f.what === "per")) { ctx.a("-v", "output", "ofs"); ctx.a("OFS=" + o.ofs, "output", "ofs"); }
    ctx.a(awkProgram(f, o), "src", "@prog");
    const p = (f.path || "").trim();
    if (p.startsWith("-")) ctx.a("--", "dst", "@dd");
    ctx.pathTok(p, "dst", "@path", "FILE");
  },

  danger: () => [],

  summary(ctx) {
    const f = ctx.f, o = ctx.o, t = awkTask(f), L = [], W = [], cols = awkNums(f.cols), c = awkCol(f.col), g = awkCol(f.group);
    const sep = o.sep === "," && o.csv ? "commas (real CSV, quotes respected)" : AWK_SEPS[o.sep || ""];
    const colList = cols.map(n => "column " + n).join(", ");
    if (t === "cols") L.push(`Prints ${escH(colList || "the columns you choose")} of every line${o.header ? " except the first" : ""}.`);
    if (t === "filter") L.push(`Prints ${cols.length ? escH(colList) + " of " : ""}each line where ${c ? "column " + c : "the line"} ${{ has: "contains", eq: "is exactly", gt: "is more than", lt: "is less than" }[f.test || "has"]} <code>${escH(f.value || "VALUE")}</code>${o.header ? ", skipping the first line" : ""}.`);
    if (t === "total") L.push(`${{ sum: "Adds up", avg: "Averages", max: "Finds the largest value in" }[f.how || "sum"]} column ${c || "N"}${g && f.how !== "max" ? `, separately for each value in column ${g}` : ""}${o.header ? ", skipping the first line" : ""}.`);
    if (t === "count") L.push(f.what === "per" ? `Counts how many times each value appears in column ${c || 1}.` : "Counts the lines and the columns (fields) in the file.");
    L.push(`Columns are split on <b>${escH(sep)}</b>. awk only reads: the file isn't changed.`);
    if ((t === "total" && g) || (t === "count" && f.what === "per")) W.push(["info", "awk lists the groups in no particular order. Add <code>| sort</code> in a terminal to sort them (<code>| sort -k2 -n</code> by the number)."]);
    if (o.sep === "," && !o.csv) W.push(["info", "-F , splits at every comma, even inside quotes (\"Smith, John\" becomes two columns). If your CSV has quoted commas, tick <b>Real CSV</b> (gawk 5.3+)."]);
    if (o.csv) W.push(["caution", "--csv needs gawk 5.3 or newer. Kubuntu and Ubuntu desktops use mawk as awk, which doesn't have it: install gawk (<code>sudo apt install gawk</code>)."]);
    if (t === "total" && !o.header) W.push(["info", "If the first line holds headings, tick <b>Skip the first line</b>. (awk reads a word as 0, so the total is still right, but an average counts it.)"]);
    if (t === "filter" && (f.test === "gt" || f.test === "lt")) L.push("Adding + 0 makes awk compare as numbers, so 10 is more than 9 (as text, \"10\" sorts before \"9\").");
    if (t === "filter" && (f.test || "has") === "has") L.push("<code>index()</code> looks for the text exactly, so dots and brackets need no escaping.");
    if (f.sample && f.sample.trim()) {
      const out = awkRun(f, o, sedLines(f.sample));
      L.push(`<p><b>Try-out</b> on your sample lines:</p><pre class="ptest">${escH(out.join("\n") || "(no output)")}</pre>`);
    }
    return { L, W };
  },

  explain(id) {
    return {
      "@prog": { flag: "'PROGRAM'", label: "The awk program", slotColor: "var(--c-src)", what: "CONDITION { ACTION }: for each line where the condition is true, do the action. No condition = every line; no action = print the line. END { … } runs once, after the last line.", effect: "$1 is column 1, $0 the whole line, NR the line number, NF the number of columns. Single quotes stop the shell changing the $ signs." },
      "@path": { flag: "FILE", label: "The file", slotColor: "var(--c-dst)", what: "The file to read. It isn't changed.", effect: "" },
      "@dd": { flag: "--", label: "End of options", slotColor: "var(--c-dst)", what: "The file name starts with -, so -- stops awk reading it as an option.", effect: "" },
    }[id];
  },

  powershell(ctx) {
    const f = ctx.f, o = ctx.o, t = awkTask(f), file = (f.path || "FILE").trim().replace(/'/g, "''"), cols = awkNums(f.cols);
    const sep = o.sep === "\\t" ? "`t" : o.sep;
    const rd = o.sep === "," || o.sep === ";" || o.sep === "\\t"
      ? `Import-Csv '${file}' -Delimiter "${sep || ","}"${o.header ? "" : " -Header (1..20)"}`
      : `Get-Content '${file}'${o.header ? " | Select-Object -Skip 1" : ""} | ForEach-Object { ,(${o.sep ? `$_ -split [regex]::Escape('${o.sep}')` : "-split $_"}) }`;
    const csv = o.sep === "," || o.sep === ";" || o.sep === "\\t";
    const note = csv ? (o.header ? "Import-Csv uses the first line as column names, so refer to columns by name ($_.item) rather than number." : "Without headings, -Header names the columns 1, 2, 3…") : "-split on its own splits on spaces and tabs, like awk. Columns count from 0 in PowerShell: awk's $1 is [0].";
    const ix = n => csv ? `$_.PSObject.Properties.Value[${n - 1}]` : `$_[${n - 1}]`;
    switch (t) {
      case "cols": return { code: `${rd} | ForEach-Object { ${cols.length ? cols.map(ix).join(" + \" \" + ") : ix(1)} }`, notes: note };
      case "filter": { const c = awkCol(f.col), x = c ? ix(c) : csv ? "($_.PSObject.Properties.Value -join ',')" : "($_ -join ' ')", v = (f.value || "").replace(/'/g, "''");
        const cond = { has: `${x}.Contains('${v}')`, eq: `${x} -ceq '${v}'`, gt: `[double]${x} -gt ${+f.value || 0}`, lt: `[double]${x} -lt ${+f.value || 0}` }[f.test || "has"];
        return { code: `${rd} | Where-Object { ${cond} }`, notes: note }; }
      case "total": { const c = awkCol(f.col) || 1, g = awkCol(f.group);
        if (g) return { code: `${rd} | Group-Object { ${ix(g)} } | ForEach-Object { $_.Name + " " + ($_.Group | ForEach-Object { [double]${ix(c).replace(/\$_/g, "$_")} } | Measure-Object -${f.how === "avg" ? "Average" : "Sum"}).${f.how === "avg" ? "Average" : "Sum"} }`, notes: note };
        const m = { sum: "Sum", avg: "Average", max: "Maximum" }[f.how || "sum"];
        return { code: `(${rd} | ForEach-Object { [double]${ix(c)} } | Measure-Object -${m}).${m}`, notes: note }; }
      case "count": return f.what === "per"
        ? { code: `${rd} | Group-Object { ${ix(awkCol(f.col) || 1)} } | Select-Object Count, Name`, notes: note }
        : { code: `(Get-Content '${file}' | Measure-Object -Line -Word)`, notes: "Measure-Object counts lines and words (spaces), like wc." };
    }
  },

  simulate(ctx) {
    const f = ctx.f, o = ctx.o, lines = sedLines(f.sample && f.sample.trim() ? f.sample : /passwd$/.test((f.path || "").trim())
      ? "root:x:0:0:root:/root:/bin/bash\ndaemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin\ncameron:x:1000:1000:Cameron:/home/cameron:/bin/bash"
      : o.sep === "," || o.csv ? AWK_SAMPLE : o.sep ? AWK_SAMPLE.split(",").join(o.sep === "\\t" ? "\t" : o.sep) : AWK_SAMPLE.replace(/,/g, " "));
    if (o.csv) return ["(gawk 5.3+ only. With mawk, Ubuntu's default awk:)", "awk: not an option: --csv", ...awkRun(f, o, lines)];
    const out = awkRun(f, o, lines);
    return out.length ? out : ["(no lines matched, so nothing was printed)"];
  },

  help: () => [
    { id: "awk-basics", title: "awk in one minute", html: `
      <h2>awk in one minute</h2>
      <p>An awk program is <code>CONDITION { ACTION }</code>. For each line where the condition is true, awk does the action.</p>
      <ul><li><code>$1</code>, <code>$2</code>… are the columns, <code>$0</code> the whole line, <code>NF</code> the number of columns (so <code>$NF</code> is the last), <code>NR</code> the line number.</li>
      <li>No condition = every line: <code>awk '{ print $1 }'</code>. No action = print the line: <code>awk '$3 &gt; 100'</code>.</li>
      <li><code>END { … }</code> runs once after the last line: <code>awk '{ s += $3 } END { print s }'</code> adds up column 3.</li>
      <li><code>-F ,</code> sets the separator; the default is any spaces or tabs.</li>
      <li><code>print $1, $3</code> puts a space (OFS) between columns; <code>print $1 $3</code> joins them with nothing.</li>
      <li>Always use single quotes around the program, or the shell turns <code>$1</code> into its own variable (usually empty).</li></ul>` },
    { id: "awk-which", title: "Which awk do I have?", html: `
      <h2>Which awk do I have?</h2>
      <p>"awk" is whichever program your system links it to. The Command bar's engine note shows which one csCommandCoach found.</p>
      <ul><li><b>mawk</b>: the default on Ubuntu, Kubuntu and Debian desktops. Fast, and covers everything this page builds.</li>
      <li><b>gawk</b> (GNU awk): Fedora's awk, and Ubuntu's once gawk is installed (<code>sudo apt install gawk</code>). Adds extras such as <code>--csv</code> (5.3 and newer), <code>-i inplace</code> and time functions.</li>
      <li><b>busybox awk</b>: on very small systems.</li></ul>
      <p>csCommandCoach's programs stick to what all of them understand. <code>awk --version</code> (or <code>awk -W version</code> for mawk) tells you which you have.</p>` },
    { id: "awk-traps", title: "awk traps", html: `
      <h2>awk traps</h2>
      <ul><li><b>Wrong separator:</b> CSV needs <code>-F ,</code>; otherwise $2 is empty or the whole line.</li>
      <li><b>Quoted commas:</b> <code>-F ,</code> splits "Smith, John" in two. Use gawk's <code>--csv</code> (5.3+), or a spreadsheet.</li>
      <li><b>Numbers vs text:</b> <code>$3 &gt; 9</code> compares as numbers only if both look like numbers; <code>$3 + 0 &gt; 9</code> makes sure.</li>
      <li><b>Groups come out unsorted:</b> <code>for (k in s)</code> has no order. Pipe into <code>sort</code>.</li>
      <li><b>Windows line endings:</b> a file from Windows has a hidden \\r at the end of each line, so the last column won't equal what you typed. Convert it first: <code>sed -i 's/\\r$//' file</code> (or dos2unix).</li>
      <li><b>Headings:</b> skip line 1 with <code>NR &gt; 1</code>, or it's counted (and averaged) too.</li></ul>` },
  ],
});
