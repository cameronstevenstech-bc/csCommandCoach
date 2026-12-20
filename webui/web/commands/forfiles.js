// FORFILES (Windows edition): find files by name and age, and run a command on each.
// From Microsoft's forfiles reference (learn.microsoft.com, windows-commands/forfiles):
//   /D with days: "+" = modified on or after today PLUS the days, "-" = on or before
//   today MINUS the days; no sign means "+". Days 0–32,768. A date must be in the
//   PC's regional format (MM/DD/YYYY for English (United States)).
//   Default /M is *, default /C is "cmd /c echo @file". 0xHH inserts special characters.
// @path, @file, @fname, @ext and @relpath come back in double quotes; a quote inside
// /C is \" or 0x22; /P doesn't accept UNC paths; /M *.* only matches names with a
// dot (Wikipedia's forfiles article).
"use strict";

const FF_VARS = [
  ["@path", "Full path, in quotes", "The full path, e.g. \"C:\\Logs\\app.log\". The safest one to hand to del, move or copy."],
  ["@file", "Name, in quotes", "The file name with its extension, e.g. \"app.log\"."],
  ["@fname", "Name without extension, in quotes", "e.g. \"app\"."],
  ["@ext", "Extension, in quotes", "e.g. \"log\" (no dot)."],
  ["@relpath", "Path from the start folder", "e.g. \".\\2024\\app.log\"."],
  ["@isdir", "TRUE for folders", "TRUE or FALSE. Use it to skip folders: if @isdir==FALSE …"],
  ["@fsize", "Size in bytes", "The size in bytes."],
  ["@fdate", "Date modified", "In the PC's date format."],
  ["@ftime", "Time modified", "In the PC's time format."],
];

function ffAction(o, f, dry) {
  const dest = (f.dest || "").trim().replace(/\\+$/, "") || "D:\\Archive";
  const q = s => /[\s&()^]/.test(s) ? `\\"${s}\\"` : s; // a quote inside /C is written \" (or 0x22)
  const echo = dry ? "echo " : "";
  switch (o.act || "") {
    case "": return "cmd /c echo @path";
    case "details": return "cmd /c echo @fdate @ftime @fsize @path";
    case "del": return `cmd /c if @isdir==FALSE ${echo}del /q @path`;
    case "rd": return `cmd /c if @isdir==TRUE ${echo}rd @path`;
    case "move": return `cmd /c if @isdir==FALSE ${echo}move /-y @path ${q(dest)}`;
    case "custom": { const c = (f.cmd || "").trim() || "echo @path"; return dry ? "cmd /c echo " + c : "cmd /c " + c; }
  }
  return "cmd /c echo @path";
}

registerCommand({
  id: "forfiles", name: "FORFILES", title: "Find files by age and act on each", os: "windows", engine: "forfiles", mode: "args",
  quote: s => /^[+-][\d/.-]+$/.test(s) ? s : cmdQuote(s), // /D +01/15/2026 needs no quotes
  dryLabel: "List what it would touch",
  confirmTitle: "This changes or deletes files",
  about: "FORFILES finds files in a folder (and, with /S, its sub-folders) by name and by date, and runs a command on each one. It's the built-in way to clean up old logs, downloads and backups.",
  layout: "forfiles [/P folder] [/M pattern] [/S] [/D [+|-]{date|days}] [/C \"cmd /c …\"]",
  groups: [
    { id: "which", name: "Which files",       short: "Files",   slot: "which" },
    { id: "age",   name: "Age",               short: "Age",     slot: "details" },
    { id: "act",   name: "What to do",        short: "Action",  slot: "delete" },
    { id: "vars",  name: "Variables (@path…)", short: "@vars",  slot: "output" },
  ],
  fields: [
    { id: "path", kind: "path", dot: "src", label: "Start in this folder (/P)", browse: "Choose the folder", ph: "C:\\Users\\cameron\\Downloads" },
    { id: "mask", kind: "text", dot: "src", label: "Name pattern (/M)", ph: "*  (everything)   or   *.log", inline: true },
    { id: "dest", kind: "text", dot: "dst", label: "Move them to", ph: "D:\\Archive", inline: true, show: fc => fc.o.act === "move" },
    { id: "cmd", kind: "text", dot: "dst", label: "Your command, run for each file (use the @variables)", ph: "copy @path D:\\Backup", show: fc => fc.o.act === "custom" },
  ],
  defaults: { path: "", mask: "", dest: "", cmd: "" },
  legend: [["src", "where and which", "var(--c-src)"], ["dst", "command", "var(--c-dst)"]],
  options: [
    { id: "S", g: "which", flag: "/S", label: "Include sub-folders", type: "flag", risk: "caution",
      what: "Searches every folder below the start folder too, like DIR /S.", effect: "With a delete action, this reaches everything underneath. Check the list first." },

    { id: "dmode", g: "age", flag: "/D", label: "Age", type: "choice", risk: "info",
      choices: [
        { v: "", label: "Any age", what: "No date filter." },
        { v: "older", label: "Older than … days  (/D -N)", what: "Last modified on or before today minus N days." },
        { v: "since", label: "Changed on or after a date  (/D +date)", what: "Last modified on or after the date you type." },
        { v: "before", label: "Changed on or before a date  (/D -date)", what: "Last modified on or before the date you type." },
      ],
      what: "Filters by the date each file was last modified (whole days; the time is ignored).",
      effect: "The trap: with a number of days, /D +7 means 'modified on or after today PLUS 7 days', so it finds nothing. FORFILES can't count 'the last 7 days'; use a date with + instead." },
    { id: "days", g: "age", flag: "-N", label: "Days", type: "text", risk: "info", ph: "30", sugg: "30", arg: v => [v],
      when: o => o.dmode === "older", whenText: "Used with 'Older than … days'",
      what: "How many days old. 0 to 32,768.", effect: "-30 picks files last changed on or before the date 30 days ago." },
    { id: "date", g: "age", flag: "date", label: "Date (in this PC's date format)", type: "text", risk: "caution", ph: "12/31/2025", sugg: "01/01/2026", arg: v => [v],
      when: o => o.dmode === "since" || o.dmode === "before", whenText: "Used with a date",
      what: "A date, written the way this PC writes dates: MM/DD/YYYY on English (United States) Windows, DD/MM/YYYY on many others.",
      effect: "In the wrong order, 03/04 means 3 April on one PC and 4 March on another. Check the format in Windows' clock settings." },

    { id: "act", g: "act", flag: "/C", label: "For each file", type: "choice", risk: "caution",
      choices: [
        { v: "", label: "List them (path)", what: "Prints each full path. Changes nothing." },
        { v: "details", label: "List with date, time and size", what: "Prints date, time, size in bytes and path. Changes nothing." },
        { v: "del", label: "Delete files (skips folders)", what: "Deletes each matching file; there's no Recycle Bin from the command line." },
        { v: "rd", label: "Remove empty folders", what: "Removes each matching folder if it's empty; rd without /s refuses folders that still have files." },
        { v: "move", label: "Move files to another folder", what: "Moves each matching file; /-y makes move ask before replacing a file of the same name." },
        { v: "custom", label: "Run my own command", what: "Your command, with @path and the other variables." },
      ],
      what: "The command FORFILES runs once for every match. It's run through cmd /c, which built-in commands like echo, del and copy need.",
      effect: "A list first is always a good idea: List what it would touch shows each command with echo in front instead of running it." },

    ...FF_VARS.map(([v, short, what]) => ({ id: "v" + v.slice(1), g: "vars", flag: v, label: short, type: "insert", insText: v, into: "cmd", risk: "safe",
      what, effect: "Click Insert to add it to your own command. Variables are replaced for each file." })),
  ],
  presets: [
    { id: "oldlist", name: "List files older than 30 days", desc: "Changes nothing.", fields: { mask: "*" }, set: { dmode: "older", days: "30", act: "details" } },
    { id: "logs", name: "Delete logs older than 30 days", desc: "*.log, with sub-folders.", danger: true, fields: { mask: "*.log" }, set: { dmode: "older", days: "30", act: "del", S: true } },
    { id: "downloads", name: "Archive old downloads", desc: "Move files older than 90 days to another folder.", danger: true, fields: { mask: "*", dest: "D:\\Archive" }, set: { dmode: "older", days: "90", act: "move" } },
    { id: "empty", name: "Remove empty folders", desc: "rd only removes folders that are empty.", danger: true, fields: { mask: "*" }, set: { act: "rd", S: true } },
  ],
  ready: ctx => !!(ctx.f.path || "").trim() && (ctx.o.dmode !== "older" || /^\d+$/.test((ctx.o.days || "").trim())) && (!/^(since|before)$/.test(ctx.o.dmode || "") || !!(ctx.o.date || "").trim()),
  needsText: "Choose a folder (and fill in the age, if you chose one).",

  build(ctx) {
    const o = ctx.o, f = ctx.f;
    let p = (f.path || "").trim();
    if (/^[A-Za-z]:\\?$/.test(p)) p = p.slice(0, 2) + "\\"; else p = p.replace(/\\+$/, ""); // "C:\Folder\" in quotes confuses FORFILES
    ctx.a("/P", "src", "@path"); ctx.pathTok(p, "src", "@path", "FOLDER");
    const m = (f.mask || "").trim();
    if (m && m !== "*") { ctx.a("/M", "src", "@mask"); ctx.a(m, "src", "@mask"); }
    if (o.S) ctx.a("/S", "which", "S");
    if (o.dmode === "older") { ctx.a("/D", "details", "dmode"); ctx.a("-" + ((o.days || "").trim() || "N"), "details", "days"); }
    if (o.dmode === "since" || o.dmode === "before") { ctx.a("/D", "details", "dmode"); ctx.a((o.dmode === "since" ? "+" : "-") + ((o.date || "").trim() || "DATE"), "details", "date"); }
    ctx.a("/C", "delete", "act"); ctx.a(ffAction(o, f, ctx.dry), "dst", "@cmd", ctx.dry && o.act ? "added" : "");
  },

  danger(ctx) {
    const o = ctx.o, f = ctx.f, act = o.act || "", c = (f.cmd || "").toLowerCase();
    const where = `${(f.mask || "*").trim() || "*"} in ${(f.path || "the folder").trim()}${o.S ? " and every folder below it" : ""}`;
    if (act === "del") return [["del /q", `Deletes every matching file (${where}), with no Recycle Bin.`, "destroy"]];
    if (act === "move") return [["move", `Moves every matching file (${where}) to ${(f.dest || "the other folder").trim()}.`]];
    if (act === "rd") return [["rd", `Removes every matching empty folder (${where}).`, "destroy"]];
    if (act === "custom" && /\b(del|erase|rd|rmdir|move|ren|rename|format|icacls|takeown)\b/.test(c)) return [["your command", `Runs "${f.cmd.trim()}" on every match (${where}).`]];
    return [];
  },

  summary(ctx) {
    const o = ctx.o, f = ctx.f, L = [], W = [];
    const path = (f.path || "").trim() || "the folder", m = (f.mask || "").trim() || "*";
    L.push(`Looks in <b>${escH(path)}</b>${o.S ? " <b>and every folder below it</b>" : " (not its sub-folders)"} for <code>${escH(m)}</code>${m === "*" ? " (everything, folders included)" : ""}.`);
    if (o.dmode === "older") L.push(`Only items last changed on or before the date <b>${escH((o.days || "N").trim())} days ago</b>.`);
    if (o.dmode === "since") L.push(`Only items last changed on or after <b>${escH((o.date || "DATE").trim())}</b>.`);
    if (o.dmode === "before") L.push(`Only items last changed on or before <b>${escH((o.date || "DATE").trim())}</b>.`);
    const act = o.act || "";
    L.push({ "": "Prints each full path. Nothing is changed.", details: "Prints date, time, size and path for each. Nothing is changed.",
      del: "<b>Deletes</b> each matching file. Folders are skipped (@isdir==FALSE), because del on a folder would empty it.",
      rd: "Removes each matching folder <b>if it's empty</b>. Folders that still hold files are left alone (rd prints an error for them).",
      move: `Moves each matching file to <code>${escH((f.dest || "the folder").trim())}</code>. With <code>/-y</code>, move asks before replacing a file with the same name there, so if names might clash, run it in a Command Prompt window where you can answer.`,
      custom: `Runs <code>${escH((f.cmd || "your command").trim())}</code> once for every match.` }[act]);
    if (act && act !== "details") L.push("<b>List what it would touch</b> shows every command with <code>echo</code> in front, so nothing happens.");
    if (/^\\\\/.test((f.path || "").trim())) W.push(["danger", "FORFILES doesn't accept network (UNC) paths like \\\\server\\share. Map it to a drive letter first (net use Z: \\\\server\\share), or use the PowerShell way below."]);
    if (o.dmode === "since" || o.dmode === "before") W.push(["caution", "The date must be in this PC's format. MM/DD/YYYY is only right on English (United States) Windows."]);
    if (act === "custom" && /"@(path|file|relpath|fname|ext)"/i.test(f.cmd || "")) W.push(["info", "@path, @file, @fname, @ext and @relpath already come with quotes around them, so don't add your own."]);
    if (m === "*.*") W.push(["info", "In FORFILES, *.* only matches names that contain a dot (unlike DIR). Use * for everything."]);
    if (act === "custom" && /"/.test((f.cmd || "").replace(/"@\w+"/g, ""))) W.push(["info", "Inside /C, a quote mark is written \\\" or 0x22, because the /C text is itself in quotes."]);
    if (o.S && /^[A-Za-z]:\\?$/.test((f.path || "").trim()) && act && act !== "details") W.push(["danger", "This starts at the root of a whole drive and includes every folder. Choose a specific folder."]);
    if (act === "del" || act === "move" || act === "rd" || act === "custom") W.push(["caution", "Run <b>List what it would touch</b> first and read the list."]);
    return { L, W };
  },

  explain(id, ctx) {
    return {
      "@path": { flag: "/P FOLDER", label: "Where to start", slotColor: "var(--c-src)", what: "The folder FORFILES searches. Default: the current folder.", effect: "No network (\\\\server) paths; a trailing backslash is left off, because \"C:\\Folder\\\" in quotes confuses it." },
      "@mask": { flag: "/M PATTERN", label: "Which names", slotColor: "var(--c-src)", what: "A wildcard pattern: * any characters, ? one character. Default *.", effect: "It matches folders as well as files, and *.* only matches names that contain a dot." },
      "@cmd": { flag: "\"cmd /c …\"", label: "The command for each match", slotColor: "var(--c-dst)", what: "Run once per match, through cmd /c so built-in commands (echo, del, copy, move) work.", effect: "@path and friends are replaced for each file." },
    }[id];
  },

  powershell(ctx) {
    const o = ctx.o, f = ctx.f, q = s => "'" + String(s || "").replace(/'/g, "''") + "'";
    const parts = [`Get-ChildItem -Path ${q((f.path || "C:\\Folder").trim())}`];
    const m = (f.mask || "").trim();
    if (m && m !== "*") parts[0] += ` -Filter ${q(m)}`;
    if (o.S) parts[0] += " -Recurse";
    const act = o.act || "";
    if (act === "del" || act === "move") parts[0] += " -File";
    if (act === "rd") parts[0] += " -Directory";
    if (o.dmode === "older") parts.push(`Where-Object { $_.LastWriteTime.Date -le (Get-Date).Date.AddDays(-${(o.days || "30").trim()}) }`);
    if (o.dmode === "since") parts.push(`Where-Object { $_.LastWriteTime.Date -ge [datetime]${q((o.date || "2026-01-01").trim())} }`);
    if (o.dmode === "before") parts.push(`Where-Object { $_.LastWriteTime.Date -le [datetime]${q((o.date || "2026-01-01").trim())} }`);
    if (act === "rd") parts.push("Where-Object { -not ($_ | Get-ChildItem -Force) }");
    parts.push({ "": "Select-Object -ExpandProperty FullName", details: "Select-Object LastWriteTime, Length, FullName",
      del: "Remove-Item -WhatIf", rd: "Remove-Item -WhatIf", move: `Move-Item -Destination ${q((f.dest || "D:\\Archive").trim())} -WhatIf`,
      custom: "ForEach-Object { <# your command, using $_.FullName #> }" }[act]);
    return { code: parts.join(" |\n    "),
      notes: "Get-ChildItem finds the files and Where-Object filters by date. -WhatIf shows what would happen; remove it to do it. In PowerShell, a date in [datetime]'2026-01-01' form is read the same way on every PC, and network paths work." };
  },

  help: info => [
    { id: "ff-dates", title: "FORFILES and dates", html: `
      <h2>FORFILES and dates</h2>
      <p><code>/D</code> compares each file's <i>last modified date</i> (whole days):</p>
      <table><tr><td><code>/D -30</code></td><td>on or before the date 30 days ago: <b>older than 30 days</b></td></tr>
      <tr><td><code>/D +30</code></td><td>on or after the date 30 days <i>from now</i>: normally <b>nothing</b></td></tr>
      <tr><td><code>/D 30</code></td><td>the same as +30 (no sign means +)</td></tr>
      <tr><td><code>/D +01/15/2026</code></td><td>on or after that date (in this PC's date format)</td></tr>
      <tr><td><code>/D -01/15/2026</code></td><td>on or before that date</td></tr></table>
      <p>To find files from "the last 7 days", use a date with + (e.g. a week ago), or the PowerShell way.</p>` },
    { id: "ff-quotes", title: "Variables and quotes", html: `
      <h2>Variables and quotes</h2>
      <p>${FF_VARS.map(([v, s]) => `<code>${v}</code> ${escH(s.toLowerCase())}`).join(" · ")}.</p>
      <p>@path, @file, @fname, @ext and @relpath arrive <b>already in quotes</b>, so <code>del @path</code> works with spaces. The /C command is itself in quotes; to put a quote mark inside it, write <code>\\"</code> or <code>0x22</code> (any character can be written as 0x followed by its hex code, e.g. 0x09 for a tab).</p>
      <p><code>/M *.*</code> only matches names with a dot in them; <code>/M *</code> (the default) matches everything.</p>` },
    { id: "ff-safe", title: "Cleaning up safely", html: `
      <h2>Cleaning up safely</h2>
      <ol><li>Start with <b>List with date, time and size</b> and check the list.</li>
      <li>Then switch to the action and use <b>List what it would touch</b>: every command is shown with echo in front.</li>
      <li>Skip folders when deleting (<code>if @isdir==FALSE</code>): <code>del</code> on a folder deletes the files inside it.</li>
      <li>There's no Recycle Bin from the command line. For anything important, move to an archive folder instead of deleting.</li></ol>` },
  ],
});
