// FOR (Windows edition): Command Prompt loops, with the PowerShell way alongside.
// Syntax and behaviour from Microsoft's FOR reference (learn.microsoft.com, windows-commands/for).
"use strict";

const FOR_DANGER = /^@?\s*(del|erase|rd|rmdir|format|move|ren|rename|attrib|icacls|takeown)\b/i;
const MODS = [
  ["", "%~I", "Removes surrounding quotation marks.", "Without quotes"],
  ["f", "%~fI", "The full path, e.g. C:\\Docs\\report.txt.", "Full path"],
  ["d", "%~dI", "The drive letter only, e.g. C:.", "Drive letter"],
  ["p", "%~pI", "The path only, e.g. \\Docs\\.", "Path only"],
  ["n", "%~nI", "The file name without its extension, e.g. report.", "Name, no extension"],
  ["x", "%~xI", "The extension only, e.g. .txt.", "Extension"],
  ["nx", "%~nxI", "The name and extension, e.g. report.txt.", "Name + extension"],
  ["dp", "%~dpI", "Drive and path, e.g. C:\\Docs\\ — handy for 'same folder as the file'.", "Drive + path"],
  ["z", "%~zI", "The file size in bytes.", "Size in bytes"],
  ["t", "%~tI", "The date and time the file was last changed.", "Date & time"],
  ["a", "%~aI", "The file's attributes (read-only, hidden, …).", "Attributes"],
];

// Doubles the % on the loop variable for a .bat file: %I -> %%I, %~nI -> %%~nI
function forBatch(s, v) {
  if (!v) return s;
  const re = new RegExp("%(~[fdpnxsatz]*(?:\\$[A-Za-z_]+:)?)?" + v.replace(/[^A-Za-z]/g, "") + "(?![A-Za-z0-9_]*%)", "g");
  return s.replace(re, (m, mod) => "%%" + (mod || "") + v);
}

function forParts(ctx) {
  const o = ctx.o, f = ctx.f, kind = o.kind || "", v = (f.var || "I").trim().slice(0, 1) || "I";
  let set = (f.set || "").trim(), kw = "";
  if (kind === "/L") set = `${o.lstart || "1"},${o.lstep || "1"},${o.lend || "5"}`;
  if (kind === "/F") {
    const parts = [];
    if (o.eol) parts.push("eol=" + o.eol);
    if (o.skip) parts.push("skip=" + o.skip);
    if (o.tokens) parts.push("tokens=" + o.tokens);
    if (o.usebackq) parts.push("usebackq");
    if (o.whole) parts.push("delims=");                    // empty delims: the whole line is one piece
    else if (o.delims) parts.push("delims=" + o.delims);   // delims last, so a space in it works
    kw = parts.length ? '"' + parts.join(" ") + '"' : "";
    const src = o.fsrc || "file", ub = !!o.usebackq, raw = set.replace(/^["'`]|["'`]$/g, "");
    if (src === "string") set = ub ? `'${raw}'` : `"${raw}"`;
    else if (src === "command") set = ub ? "`" + raw + "`" : `'${raw}'`;
    else set = ub && /\s/.test(raw) ? `"${raw}"` : raw;
  }
  let doCmd = (f.do || "").trim();
  const dangerous = FOR_DANGER.test(doCmd);
  if (ctx.dry && doCmd) doCmd = "echo " + doCmd.replace(/^@/, "");
  if (o.quiet && doCmd && !doCmd.startsWith("@")) doCmd = "@" + doCmd;
  return { kind, v, set, kw, doCmd, dangerous };
}

// Variables %J, %K… that /F tokens= creates after %I
function forTokenVars(tokens, v) {
  if (!tokens) return [];
  let n = 0;
  for (const part of tokens.split(",")) {
    const p = part.replace("*", "").trim(); if (!p) continue;
    const r = /^(\d+)-(\d+)$/.exec(p); n += r ? (Number(r[2]) - Number(r[1]) + 1) : 1;
  }
  if (tokens.trim().endsWith("*")) n += 1;
  const out = []; for (let i = 0; i < n; i++) out.push(String.fromCharCode(v.charCodeAt(0) + i));
  return out;
}

registerCommand({
  id: "for", name: "FOR", title: "Repeat a command for each file, folder, line or number", os: "windows", engine: "cmd", mode: "line",
  quote: s => s,
  about: "FOR is built into the Command Prompt (cmd.exe). It runs one command over and over: once for each file, folder, number, or line of text.",
  layout: "for [/D | /R path | /L | /F \"options\"] %I in (set) do command",
  groups: [
    { id: "kind",  name: "Loop type",          short: "Type",   slot: "mode" },
    { id: "range", name: "Numbers & source",   short: "Source", slot: "which" },
    { id: "parse", name: "Reading lines (/F)", short: "/F",     slot: "details" },
    { id: "vars",  name: "Variables in DO",    short: "Vars",   slot: "output" },
  ],
  fields: [
    { id: "where", kind: "seg", inline: true, label: "Where will you use it?", choices: [["prompt", "Command Prompt  (%I)"], ["batch", "Batch file  (%%I)"]] },
    { id: "var", kind: "text", inline: true, label: "Loop variable (one letter; case matters)", ph: "I", width: "5em" },
    { id: "set", kind: "text", dot: "src", label: ctx => ({ "/L": "Set: built from the numbers in the Source tab", "/F": "Set: the file, text or command to read" }[ctx.o.kind || ""] || "Set: what to loop over (wildcards like *.txt)"),
      ph: ctx => ({ "/F": "data.csv", "/D": "*" }[ctx.o.kind || ""] || "*.txt"), disabled: ctx => ctx.o.kind === "/L" },
    { id: "do", kind: "text", dot: "dst", label: "DO: the command to run each time", ph: "echo %I" },
    { id: "dir", kind: "path", label: "Run in folder (when csCommandCoach runs it)", browse: "Choose the folder to run in", ph: info => info.home || "C:\\Users\\you" },
  ],
  defaults: { where: "prompt", var: "I", set: "*.txt", do: "echo %I" },
  legend: [["src", "set", "var(--c-src)"], ["dst", "DO command", "var(--c-dst)"]],
  options: [
    // ---- Loop type
    { id: "kind", g: "kind", flag: "/D /R /L /F", label: "What to loop over", type: "choice", risk: "safe",
      choices: [
        { v: "", label: "Files matching the set (no switch)", what: "One pass for each file in the current folder that matches the set, e.g. *.txt." },
        { v: "/D", label: "/D — folders", what: "One pass for each folder that matches the set." },
        { v: "/R", label: "/R — files in this folder and every sub-folder", what: "Walks the folder tree from the /R folder (or the current folder) and matches the set in each one. %I is the full path." },
        { v: "/L", label: "/L — a range of numbers", what: "Counts from start to end in steps, e.g. (1,1,5) gives 1 2 3 4 5 and (5,-1,1) gives 5 4 3 2 1." },
        { v: "/F", label: "/F — lines of a file, text or command output", what: "Reads lines and splits them into pieces (tokens). By default it passes the first word of each line and skips blank lines." },
      ],
      what: "FOR's switch decides what the set means: files, folders, a folder tree, numbers or lines of text.",
      effect: "Without a switch, FOR matches files in the current folder only." },
    { id: "rpath", g: "kind", flag: "/R path", label: "Folder to start /R from", type: "text", risk: "safe", ph: "C:\\Users\\you\\Documents",
      arg: v => [v], when: o => o.kind === "/R", whenText: "Used with /R",
      what: "The top of the folder tree /R walks. Leave it empty to use the current folder.",
      effect: "Everything below it is included, so DO runs many times on a big tree." },

    // ---- Numbers & source
    { id: "lstart", g: "range", flag: "start", label: "/L start", type: "num", risk: "safe", ph: "1", when: o => o.kind === "/L", whenText: "Used with /L",
      arg: v => [v], what: "The first number.", effect: "The loop variable starts here." },
    { id: "lstep", g: "range", flag: "step", label: "/L step", type: "num", risk: "safe", ph: "1", when: o => o.kind === "/L", whenText: "Used with /L",
      arg: v => [v], what: "How much to add each time. Use a negative step to count down.", effect: "A step of 0 never ends; stop it with the Stop button." },
    { id: "lend", g: "range", flag: "end", label: "/L end", type: "num", risk: "safe", ph: "5", when: o => o.kind === "/L", whenText: "Used with /L",
      arg: v => [v], what: "The last number (included).", effect: "With a positive step, the loop stops once the number passes the end." },
    { id: "fsrc", g: "range", flag: "( … )", label: "/F reads from", type: "choice", risk: "safe", when: o => o.kind === "/F", whenText: "Used with /F",
      choices: [
        { v: "file", label: "A file", what: "Reads each line of the file named in the set." },
        { v: "string", label: "A piece of text", what: "Splits the text in the set as if it were one line." },
        { v: "command", label: "The output of a command", what: "Runs the command in the set and reads each line it prints." },
      ],
      what: "How the set is written decides what /F reads: a plain name is a file, \"double quotes\" are text, and 'single quotes' are a command. usebackq changes these quotes.",
      effect: "csCommandCoach adds the right quotes for you, so you can see how each one looks." },

    // ---- /F parsing
    { id: "tokens", g: "parse", flag: "tokens=", label: "Which pieces (tokens) to take", type: "text", risk: "safe", ph: "2,3*", when: o => o.kind === "/F", whenText: "Used with /F",
      arg: v => [v],
      what: "Which pieces of each line to pass in, e.g. 2 (the second), 1,3 or 2-4. A * at the end adds one more variable holding the rest of the line.",
      effect: "The first piece goes into %I, the next into %J, then %K… in alphabetical order after your letter." },
    { id: "delims", g: "parse", flag: "delims=", label: "Split lines at", type: "text", risk: "safe", ph: ",", when: o => o.kind === "/F", whenText: "Used with /F",
      arg: v => [v],
      what: "The characters that separate pieces. This replaces the default (space and tab). For a CSV file use a comma.",
      effect: "delims= must come last inside the quotes if it includes a space; csCommandCoach writes it last for that reason." },
    { id: "whole", g: "parse", flag: "delims=", label: "Keep the whole line (no splitting)", type: "flag", risk: "safe", when: o => o.kind === "/F", whenText: "Used with /F",
      what: "An empty delims= turns splitting off, so %I gets the whole line, spaces and all.",
      effect: "The usual choice for reading file names or command output, which often contain spaces." },
    { id: "skip", g: "parse", flag: "skip=", label: "Skip lines at the top", type: "num", risk: "safe", ph: "1", when: o => o.kind === "/F", whenText: "Used with /F",
      arg: v => [v], what: "How many lines to skip at the start, e.g. 1 for a header row.", effect: "Those lines never reach DO." },
    { id: "eol", g: "parse", flag: "eol=", label: "Comment character", type: "text", risk: "safe", ph: "#", when: o => o.kind === "/F", whenText: "Used with /F",
      arg: v => [v], what: "Lines starting with this one character are ignored. The default is a semicolon (;).", effect: "Only one character is allowed." },
    { id: "usebackq", g: "parse", flag: "usebackq", label: "Use back-quotes for commands", type: "flag", risk: "safe", when: o => o.kind === "/F", whenText: "Used with /F",
      what: "Changes the quotes: `back-quotes` run a command, 'single quotes' are text, and \"double quotes\" can wrap a file name with spaces.",
      effect: "Needed when the file name has spaces, because without usebackq double quotes mean text." },

    // ---- Variables in DO
    { id: "quiet", g: "vars", flag: "@", label: "Don't echo each command (@)", type: "flag", risk: "safe",
      what: "Puts @ in front of the DO command, so the Command Prompt doesn't print each command before running it.",
      effect: "Output only: you see the results without the repeated command lines." },
    ...MODS.map(([m, ex, what, short]) => ({ id: "mod" + (m || "q"), g: "vars", flag: ex, label: short, type: "insert", ins: m, risk: "safe",
      what, effect: "Click to add it to the DO command, using your loop letter. Modifiers work on file and folder names." })),
  ],
  presets: [
    { id: "list", name: "List text files", desc: "Prints the name of every .txt file here.", fields: { set: "*.txt", do: "echo %I" }, set: { kind: "", quiet: true } },
    { id: "sizes", name: "Sizes in a folder tree", desc: "Each file's size and full path, in every sub-folder.", fields: { set: "*", do: "echo %~zI  %~fI" }, set: { kind: "/R", quiet: true } },
    { id: "count", name: "Count 1 to 5", desc: "/L counting.", fields: { do: "echo Pass %I" }, set: { kind: "/L", lstart: "1", lstep: "1", lend: "5", quiet: true } },
    { id: "csv", name: "Read a CSV column", desc: "Second column of data.csv, skipping the header.", fields: { set: "data.csv", do: "echo %I" }, set: { kind: "/F", fsrc: "file", tokens: "2", delims: ",", skip: "1", quiet: true } },
    { id: "cmdout", name: "Loop over command output", desc: "One pass per line printed by dir /b.", fields: { set: "dir /b", do: "echo Found: %I" }, set: { kind: "/F", fsrc: "command", whole: true, quiet: true } },
    { id: "delbak", name: "Delete .bak files in a tree", desc: "Deletes every .bak file below the folder. Deletes files!", danger: true, fields: { set: "*.bak", do: "del \"%I\"" }, set: { kind: "/R", quiet: true } },
  ],
  ready: ctx => !!((ctx.f.do || "").trim() && ((ctx.f.set || "").trim() || ctx.o.kind === "/L")),
  needsText: "Fill in the set and the DO command.",

  build(ctx) {
    const P = forParts(ctx), batch = ctx.f.where === "batch";
    const V = (batch ? "%%" : "%") + P.v;
    ctx.t("for", "prog", "@prog");
    if (P.kind) ctx.t(P.kind, "mode", "kind");
    if (P.kind === "/R" && ctx.o.rpath) ctx.t(cmdQ1(ctx.o.rpath), "mode", "rpath");
    if (P.kind === "/F" && P.kw) ctx.t(P.kw, "details", "@kw");
    ctx.t(V, "output", "@var");
    ctx.t("in", "prog", "@in");
    ctx.t("(" + (P.set || "SET") + ")", "src" + (P.set ? "" : " missing"), "@set");
    ctx.t("do", "prog", "@do");
    ctx.t(P.doCmd ? (batch ? forBatch(P.doCmd, P.v) : P.doCmd) : "COMMAND", (P.dangerous ? "delete" : "dst") + (P.doCmd ? "" : " missing") + (ctx.dry ? " added" : ""), "@docmd");
    // csCommandCoach always runs the Command Prompt form
    const line = ["for", P.kind, P.kind === "/R" && ctx.o.rpath ? cmdQ1(ctx.o.rpath) : "", P.kind === "/F" ? P.kw : "", "%" + P.v, "in", "(" + P.set + ")", "do", P.doCmd].filter(Boolean).join(" ");
    ctx.setLine(line, ctx.f.dir || "");
  },

  danger(ctx) {
    const P = forParts({ ...ctx, dry: false });
    return P.dangerous ? [["DO " + (ctx.f.do || "").trim().split(/\s+/)[0], "The DO command changes or deletes files, and runs once for every item in the loop" + (P.kind === "/R" ? ", in every sub-folder." : "."), "destroy"]] : [];
  },

  summary(ctx) {
    const o = ctx.o, f = ctx.f, L = [], W = [], P = forParts({ ...ctx, dry: false });
    const where = o.kind === "/R" ? (o.rpath ? `<b>${escH(o.rpath)}</b> and every folder below it` : "the current folder and every folder below it") : "the current folder";
    const doTxt = `<code>${escH(f.do || "")}</code>`;
    if (!o.kind) L.push(`For each <b>file</b> in ${where} matching <code>${escH(P.set)}</code>, runs ${doTxt}. %${escH(P.v)} holds the file name.`);
    if (o.kind === "/D") L.push(`For each <b>folder</b> in ${where} matching <code>${escH(P.set)}</code>, runs ${doTxt}.`);
    if (o.kind === "/R") L.push(`For each file matching <code>${escH(P.set)}</code> in ${where}, runs ${doTxt}. %${escH(P.v)} holds the <b>full path</b>.`);
    if (o.kind === "/L") {
      const a = Number(o.lstart || 1), s = Number(o.lstep || 1), b = Number(o.lend || 5), seq = [];
      if (s !== 0) for (let x = a; s > 0 ? x <= b : x >= b; x += s) { seq.push(x); if (seq.length > 12) break; }
      L.push(s === 0 ? `<span class="bad">A step of 0 never ends.</span>` : `Counts ${seq.slice(0, 12).join(" ")}${seq.length > 12 ? " …" : ""} and runs ${doTxt} for each number.`);
      if (s === 0) W.push(["danger", "A step of 0 never reaches the end, so the loop runs forever. Use 1 or -1."]);
    }
    if (o.kind === "/F") {
      const src = { file: `each line of <code>${escH(P.set)}</code>`, string: "the text in the set", command: `each line printed by <code>${escH((f.set || "").trim())}</code>` }[o.fsrc || "file"];
      const vars = forTokenVars(o.tokens, P.v);
      L.push(`Reads ${src}` + (o.skip ? (o.skip === "1" ? ", skipping the first line" : `, skipping the first ${escH(o.skip)} lines`) : "") + (o.eol ? `, ignoring lines starting with ${escH(o.eol)}` : "") + ".");
      L.push((o.whole ? "Keeps each whole line as one piece" : `Splits each line at ${o.delims ? "<code>" + escH(o.delims) + "</code>" : "spaces and tabs"}`) +
        (vars.length ? (vars.length > 1 ? `; pieces ${escH(o.tokens)} go into ${vars.map(x => "%" + x).join(", ")}.` : `; piece ${escH(o.tokens)} goes into %${escH(P.v)}.`) : `; the first piece goes into %${escH(P.v)}.`));
      if ((o.fsrc || "file") === "file" && /\s/.test((f.set || "").trim()) && !o.usebackq) W.push(["caution", "The file name has a space. Turn on usebackq so it can be wrapped in double quotes; otherwise FOR reads it as text."]);
    }
    if (f.where === "batch") L.push("Shown as it's written in a <b>.bat file</b>: every %" + escH(P.v) + " becomes %%" + escH(P.v) + ". csCommandCoach runs the Command Prompt form.");
    if (o.quiet) L.push("The @ stops each command being echoed before it runs.");
    if (!/^[A-Za-z]$/.test((f.var || "").trim())) W.push(["danger", "The loop variable should be a single letter, e.g. I. Digits 0–9 can't be used, because %0–%9 are batch parameters."]);
    else if ("fdpnxsatz".includes((f.var || "").trim())) W.push(["info", `Microsoft suggests capital letters like %I, so the variable isn't confused with modifiers such as %~${escH(f.var.trim())}.`]);
    if (f.do && !new RegExp("%(~[a-z$:]*)?" + P.v.replace(/[^A-Za-z]/g, "")).test(f.do)) W.push(["info", `The DO command doesn't use %${escH(P.v)}, so it does the same thing every time.`]);
    if (/%%/.test(f.do || "")) W.push(["caution", "Type the DO command with single % (Command Prompt form). Choose Batch file at the top to see the %% version."]);
    if (P.dangerous) {
      W.push(["danger", "The DO command changes or deletes files. Dry run first: it puts echo in front, so each command is printed instead of run."]);
      if (o.kind === "/R" && (o.rpath || f.dir) && looksLikeRoot(o.rpath || f.dir)) W.push(["danger", "/R starts at the top of a drive or your home folder, so this reaches every file below it."]);
    }
    if (!f.dir && o.kind !== "/R") W.push(["info", "'Current folder' means the Run in folder below; set it so the loop works where you expect."]);
    return { L, W };
  },

  explain(id, ctx) {
    const v = (ctx.f.var || "I").trim() || "I";
    return {
      "@prog": { flag: "for", label: "The FOR loop", what: this.about, effect: "Layout: " + this.layout },
      "@var": { flag: "%" + v + "  /  %%" + v, label: "The loop variable", slotColor: "var(--c-output)", what: `Each pass, %${v} holds the current file, folder, number or piece of text. It's one letter, and case matters: %i and %I are different.`, effect: `At the Command Prompt it's %${v}; inside a .bat file it must be %%${v}, or Windows ignores it and shows an error. The switch at the top shows both.` },
      "@in": { flag: "in", label: "in ( … )", what: "Introduces the set: the list of things to loop over, in brackets.", effect: "Several items can go in the set, separated by spaces: (*.txt *.log)." },
      "@set": { flag: "( set )", label: "The set", slotColor: "var(--c-src)", what: "What to loop over: file patterns, folder patterns, /L numbers, or for /F a file, \"text\" or 'command'.", effect: "Wildcards (* and ?) are matched in the current folder, or in each folder for /R." },
      "@do": { flag: "do", label: "do …", what: "Everything after do is the command run on each pass.", effect: "To run several commands, use do ( command1 & command2 ) or brackets over several lines in a .bat file." },
      "@docmd": { flag: "COMMAND", label: "The DO command", slotColor: "var(--c-dst)", what: "Runs once per pass, with the loop variable replaced by the current item.", effect: "Put quotes round \"%" + v + "\" when it's a file name, so names with spaces work. The dry run adds echo in front, so you see each command without running it." },
      "@kw": { flag: '"options"', label: "/F parsing options", slotColor: "var(--c-details)", what: "The /F settings in one quoted string: eol, skip, tokens, usebackq and delims.", effect: "delims= goes last, so a delimiter that includes a space still works." },
    }[id];
  },

  // The same loop in PowerShell
  powershell(ctx) {
    const o = ctx.o, f = ctx.f, P = forParts({ ...ctx, dry: false }), v = P.v;
    const q = s => "'" + String(s).replace(/'/g, "''") + "'";
    let item = "$_", loopOpen = "", mapVar = {};
    const fileMap = { f: "$_.FullName", d: "$_.FullName.Substring(0,2)", p: "(Split-Path $_.FullName -Parent)", n: "$_.BaseName", x: "$_.Extension", nx: "$_.Name", dp: "($_.DirectoryName + '\\')", z: "$_.Length", t: "$_.LastWriteTime", a: "$_.Attributes", "": "$_.Name" };
    const set = (f.set || "*").trim();
    if (!o.kind || o.kind === "/D") {
      loopOpen = `Get-ChildItem ${o.kind === "/D" ? "-Directory" : "-File"} -Path ${set.split(/\s+/).map(q).join(",")} | ForEach-Object {`;
      mapVar = fileMap;
    } else if (o.kind === "/R") {
      loopOpen = `Get-ChildItem -File -Recurse -Path ${q(o.rpath || ".")} -Include ${set.split(/\s+/).map(q).join(",")} | ForEach-Object {`;
      mapVar = { ...fileMap, "": "$_.FullName" };
    } else if (o.kind === "/L") {
      const s = Number(o.lstep || 1);
      loopOpen = `for ($${v} = ${o.lstart || 1}; $${v} ${s < 0 ? "-ge" : "-le"} ${o.lend || 5}; $${v} += ${s}) {`;
      mapVar = { "": "$" + v };
    } else {
      const src = o.fsrc || "file", raw = set.replace(/^["'`]|["'`]$/g, "");
      const reader = src === "file" ? `Get-Content -Path ${q(raw)}` : src === "string" ? `@(${q(raw)})` : `cmd /c ${q(raw)}`;
      const skip = o.skip ? ` | Select-Object -Skip ${o.skip}` : "";
      const delim = o.whole ? null : (o.delims || " \t");
      loopOpen = `${reader}${skip} | ForEach-Object {` + (delim === null ? "" : `\n    $t = $_ -split '[${delim.replace(/[\]\\^-]/g, "\\$&").replace(/'/g, "''")}]+'`);
      const vars = forTokenVars(o.tokens, v), nums = (o.tokens || "1").split(",").map(x => parseInt(x)).filter(n => !isNaN(n));
      mapVar = { "": delim === null ? "$_" : `$t[${(nums[0] || 1) - 1}]` };
      vars.slice(1).forEach((x, i) => { mapVar["@" + x] = `$t[${(nums[i + 1] || nums[0] + i + 1) - 1}]`; });
    }
    // translate the DO command
    let d = (f.do || "").trim().replace(/^@/, "");
    d = d.replace(new RegExp("%(~([fdpnxsatz]*))?" + v.replace(/[^A-Za-z]/g, "") + "(?![A-Za-z0-9_]*%)", "g"), (m, t, mods) => {
      const e = mapVar[mods || ""] || mapVar[""];
      return "$(" + e + ")";
    });
    for (const k of Object.keys(mapVar)) if (k[0] === "@") d = d.replace(new RegExp("%" + k.slice(1) + "(?![A-Za-z])", "g"), "$(" + mapVar[k] + ")");
    const [verb, ...rest] = d.split(/\s+/), args = rest.join(" ");
    const ps = { echo: `Write-Output "${args}"`, del: `Remove-Item -LiteralPath "${args.replace(/^"|"$/g, "")}" -WhatIf`, erase: `Remove-Item -LiteralPath "${args.replace(/^"|"$/g, "")}" -WhatIf`,
      copy: `Copy-Item ${args}`, move: `Move-Item ${args} -WhatIf`, type: `Get-Content ${args}`, md: `New-Item -ItemType Directory ${args}`, mkdir: `New-Item -ItemType Directory ${args}`,
      ren: `Rename-Item ${args} -WhatIf` }[(verb || "").toLowerCase()];
    const body = ps || `cmd /c "${d.replace(/"/g, '`"')}"    # not translated: check this line`;
    const code = `${loopOpen}\n    ${body}\n}`;
    return { code, notes: "PowerShell works with objects: $_ is the current item, and its properties (FullName, BaseName, Extension, Length) replace FOR's %~ modifiers. " +
      (ps && /WhatIf/.test(ps) ? "-WhatIf makes PowerShell show what it would do without doing it; remove it to run for real. " : "") +
      (ps ? "" : "Only common commands (echo, del, copy, move, ren, type, md) are translated automatically. ") + "PowerShell runs these lines in a PowerShell window, not the Command Prompt." };
  },

  help: info => [
    { id: "for-basics", title: "How FOR works", html: `
      <h2>How FOR works</h2>
      <pre>for %I in (*.txt) do echo %I</pre>
      <p>FOR takes a <b>set</b> in brackets and runs the command after <b>do</b> once for each item, with <code>%I</code> replaced by the item. The switch in front changes what the set means:</p>
      <table><tr><td><i>(none)</i></td><td>files matching the set in the current folder</td></tr>
        <tr><td><code>/D</code></td><td>folders matching the set</td></tr>
        <tr><td><code>/R path</code></td><td>files in the folder tree below <i>path</i>; %I is the full path</td></tr>
        <tr><td><code>/L</code></td><td>numbers: <code>(start,step,end)</code>, e.g. (1,1,5) or (5,-1,1)</td></tr>
        <tr><td><code>/F</code></td><td>lines of a file, a "string", or a 'command''s output</td></tr></table>` },
    { id: "for-percent", title: "%I or %%I?", html: `
      <h2>%I or %%I?</h2>
      <p>This is FOR's most common stumbling block. At the Command Prompt you write <code>%I</code>. In a <b>.bat or .cmd file</b> every one must be doubled to <code>%%I</code>, otherwise Windows ignores the variable and shows an error. The <i>Where will you use it?</i> switch shows both forms.</p>
      <p>Variables are case sensitive (<code>%i</code> and <code>%I</code> differ) and must be a letter, not 0–9, which are batch parameters. Microsoft suggests capitals like <code>%I</code>, so they're not mixed up with modifiers.</p>` },
    { id: "for-mods", title: "Modifiers (%~nI and friends)", html: `
      <h2>Modifiers</h2>
      <p>Put letters between <code>%~</code> and the variable to take part of a file name. They can be combined, e.g. <code>%~dpI</code> or <code>%~nxI</code>.</p>
      <table>${MODS.map(([, ex, w]) => `<tr><td><code>${ex}</code></td><td>${escH(w)}</td></tr>`).join("")}</table>
      <p>The cards in the <i>Variables in DO</i> tab insert these into your DO command.</p>` },
    { id: "for-f", title: "/F: reading lines", html: `
      <h2>/F: reading lines</h2>
      <p>By default /F passes the first word (up to a space or tab) of each line and skips blank lines. The options go in one quoted string:</p>
      <table><tr><td><code>tokens=2,3*</code></td><td>which pieces; * adds one more variable with the rest of the line</td></tr>
        <tr><td><code>delims=,</code></td><td>what separates pieces (replaces space and tab)</td></tr>
        <tr><td><code>skip=1</code></td><td>lines to skip at the top</td></tr>
        <tr><td><code>eol=#</code></td><td>lines starting with this character are ignored (default ;)</td></tr>
        <tr><td><code>usebackq</code></td><td>changes the quotes (below)</td></tr></table>
      <table><tr><th></th><th>without usebackq</th><th>with usebackq</th></tr>
        <tr><td>a file</td><td><code>(data.csv)</code></td><td><code>("my data.csv")</code></td></tr>
        <tr><td>a string</td><td><code>("some text")</code></td><td><code>('some text')</code></td></tr>
        <tr><td>a command</td><td><code>('dir /b')</code></td><td><code>(\`dir /b\`)</code></td></tr></table>
      <p>Extra tokens go into the next letters: with <code>%I</code> and <code>tokens=1,2</code>, the second piece is <code>%J</code>.</p>` },
    { id: "for-safe", title: "Dry runs and PowerShell", html: `
      <h2>Dry runs and the PowerShell way</h2>
      <p><b>Dry run</b> puts <code>echo</code> in front of the DO command, an old batch-file habit: every command is printed instead of run, so you can check what <code>del</code> would delete before it does.</p>
      <p>The <b>PowerShell way</b> panel shows the same loop in PowerShell, where <code>$_</code> is the current item and its properties (<code>FullName</code>, <code>BaseName</code>, <code>Extension</code>, <code>Length</code>) replace the % modifiers. Destructive commands get <code>-WhatIf</code>, PowerShell's built-in dry run.</p>` },
  ],
});
