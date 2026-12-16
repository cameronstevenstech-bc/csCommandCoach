// COPY & XCOPY (Windows edition): the classic copy commands, beside Robocopy.
// From Microsoft's copy and xcopy references (learn.microsoft.com, windows-commands):
//   COPY: if the destination folder doesn't exist, the file is copied into a FILE of
//   that name; several source files (wildcards or +) are COMBINED into one destination
//   file; combined files are treated as text (ASCII, stopping at Ctrl+Z) unless /B;
//   /Y, /-Y overwrite prompts (prompted by default at the command line); /V verify;
//   /Z restartable; "copy /b file +,," gives a file the current date and time.
//   XCOPY: /S sub-folders (not empty ones), /E with empty ones, /T structure only,
//   /I treat the destination as a folder (else it asks "F = file, D = directory"),
//   /H hidden & system files (skipped by default), /K keep read-only (removed by
//   default), /C ignore errors, /D[:MM-DD-YYYY] newer / changed since, /U only files
//   that already exist there, /L list only, /EXCLUDE:file (strings matched anywhere in
//   the path), /Q /F, /V /Z /J; exit codes 0 copied, 1 none found, 2 Ctrl+C,
//   4 initialisation error, 5 disk write error; paths over 255 characters can fail
//   with "insufficient memory".
// Both run through cmd exactly as shown. Prompts can't be answered when
// csCommandCoach runs them, so running here needs /Y (and /I for XCOPY).
"use strict";

const wcTool = f => (f && f.tool) || "xcopy";
const wcTask = f => (f && f.task) || "copy";
const wcLooksFolder = p => /\\$/.test(p) || (!/\.[A-Za-z0-9]{1,5}$/.test(p) && !/[*?]/.test(p));
const wcLines = s => (s || "").split("\n").map(x => x.trim()).filter(Boolean);

registerCommand({
  id: "wincopy", name: "COPY & XCOPY", title: "Copy files and folders the classic way", os: "windows", engine: "xcopy", mode: "args",
  quote: cmdQuote,
  prog: ctx => ctx.dry && wcTool(ctx.f) === "copy" ? "dir" : wcTool(ctx.f),
  runLabel: ctx => wcTool(ctx.f) === "copy" && wcTask(ctx.f) === "join" ? "Join" : wcTool(ctx.f) === "copy" && wcTask(ctx.f) === "touch" ? "Update the date" : "Copy",
  dryLabel: ctx => wcTool(ctx.f) === "copy" ? "List the source files" : "List what it would copy (/L)",
  noDry: ctx => wcTool(ctx.f) === "copy" && wcTask(ctx.f) === "touch",
  confirmTitle: "This can replace files without asking",
  about: "COPY copies files (and can join several into one). XCOPY copies whole folder trees, with options for hidden files, only-newer files and more. For big or important jobs, Robocopy (also in this edition) is the stronger tool.",
  layout: "copy [/Y] [/V] [/B] SOURCE DESTINATION   ·   copy /B A + B JOINED   ·   xcopy SOURCE DESTINATION [/S /E] [/I] [/Y] [/D] [/H] [/C] [/L]",
  groups: [
    { id: "what", name: "What to copy", short: "What", slot: "which", when: (o, f) => wcTool(f) === "xcopy" },
    { id: "join", name: "Joining", short: "Join", slot: "which", when: (o, f) => wcTool(f) === "copy" && wcTask(f) === "join" },
    { id: "how", name: "How", short: "How", slot: "mode", when: (o, f) => !(wcTool(f) === "copy" && wcTask(f) === "touch") },
    { id: "out", name: "Output", short: "Output", slot: "output", when: (o, f) => wcTool(f) === "xcopy" },
  ],
  fields: [
    { id: "tool", kind: "seg", label: "Which command?", choices: [["xcopy", "XCOPY (folders and trees)"], ["copy", "COPY (files)"]] },
    { id: "task", kind: "seg", label: "What do you want to do?", choices: [["copy", "Copy files"], ["join", "Join files into one"], ["touch", "Update a file's date"]], show: fc => wcTool(fc.f) === "copy" },
    { id: "src", kind: "text", dot: "src", label: fc => wcTool(fc.f) === "copy" && wcTask(fc.f) === "touch" ? "File to update" : "Copy from (a file, a folder, or a wildcard like C:\\Data\\*.txt)", ph: "C:\\Users\\cameron\\Documents",
      show: fc => !(wcTool(fc.f) === "copy" && wcTask(fc.f) === "join") },
    { id: "parts", kind: "lines", dot: "src", label: "Files to join, one per line, in order", rows: 4, ph: "C:\\Logs\\part1.log\nC:\\Logs\\part2.log", show: fc => wcTool(fc.f) === "copy" && wcTask(fc.f) === "join" },
    { id: "dst", kind: "text", dot: "dst", label: fc => wcTool(fc.f) === "copy" && wcTask(fc.f) === "join" ? "Joined file to create" : "Copy to (end a folder with \\)", ph: fc => wcTool(fc.f) === "copy" && wcTask(fc.f) === "join" ? "C:\\Logs\\all.log" : "D:\\Backup\\Documents\\",
      show: fc => !(wcTool(fc.f) === "copy" && wcTask(fc.f) === "touch") },
  ],
  defaults: { tool: "xcopy", task: "copy", src: "", parts: "", dst: "" },
  legend: [["src", "source", "var(--c-src)"], ["dst", "destination", "var(--c-dst)"]],
  options: [
    { id: "sub", g: "what", flag: "/S /E", label: "Sub-folders", type: "choice", risk: "info",
      choices: [
        { v: "", label: "No: only the files in that folder", what: "XCOPY works within the one folder." },
        { v: "s", label: "/S  sub-folders (skips empty ones)", what: "Copies folders and sub-folders, unless they're empty." },
        { v: "se", label: "/S /E  sub-folders, empty ones too", what: "Copies every sub-folder, even empty ones." },
        { v: "t", label: "/T /E  folder structure only, no files", what: "Recreates the folders (empty ones too) without copying any files." },
      ],
      what: "Whether XCOPY goes into sub-folders.", effect: "/E only works together with /S or /T." },
    { id: "H", g: "what", flag: "/H", label: "Include hidden and system files", type: "flag", risk: "info", what: "Copies files marked hidden or system.", effect: "XCOPY skips them by default, so a 'complete' copy can silently miss files." },
    { id: "newer", g: "what", flag: "/D", label: "Only files that are newer", type: "choice", risk: "info",
      choices: [
        { v: "", label: "All files", what: "Copies everything that matches." },
        { v: "d", label: "/D  newer than the copy already there", what: "Skips files whose copy at the destination is the same age or newer. Handy for updating a backup." },
        { v: "date", label: "/D:date  changed on or after a date", what: "Only files changed on or after the date you type." },
      ],
      what: "Copy only files that changed.", effect: "With /D, run the same command again later and only the changes are copied." },
    { id: "ddate", g: "what", flag: "MM-DD-YYYY", label: "Date (month-day-year)", type: "text", risk: "caution", ph: "12-01-2026", sugg: "12-01-2026", arg: v => [v],
      when: o => o.newer === "date", whenText: "Used with 'changed on or after a date'", what: "The date, written month-day-year with dashes, as in Microsoft's reference.", effect: "" },
    { id: "U", g: "what", flag: "/U", label: "Only files that already exist there", type: "flag", risk: "info", what: "Updates files that are already at the destination; doesn't add new ones.", effect: "" },
    { id: "excl", g: "what", flag: "/EXCLUDE:", label: "Skip names listed in this file", type: "text", risk: "caution", ph: "C:\\Scripts\\skip.txt", sugg: "C:\\Scripts\\skip.txt", arg: v => [v],
      what: "A text file with one piece of text per line; any file whose full path contains one of them is skipped.", effect: "It matches anywhere in the path: 'obj' skips the obj folder AND every .obj file." },

    { id: "ow", g: "how", flag: "/Y", label: "If a file is already there", type: "choice", risk: "caution", show: (o, f) => !(wcTool(f) === "copy" && wcTask(f) === "touch"),
      choices: [
        { v: "", label: "Ask me (run it in a Command Prompt)", what: "COPY and XCOPY ask before replacing each file. Nobody can answer that when csCommandCoach runs it, so copy the command into a Command Prompt." },
        { v: "y", label: "/Y  replace without asking", what: "Overwrites existing files with the same names, silently." },
      ],
      what: "What happens when a file with the same name is already at the destination.", effect: "Run here, a question can't be answered, so this needs /Y. Use List first to see what it will touch." },
    { id: "I", g: "how", flag: "/I", label: "The destination is a folder (create it if needed)", type: "flag", risk: "safe", show: (o, f) => wcTool(f) === "xcopy",
      what: "If the destination doesn't exist, XCOPY creates it as a folder.", effect: "Without it, XCOPY stops to ask 'Does … specify a file name or directory name on the target (F = file, D = directory)?'" },
    { id: "C", g: "how", flag: "/C", label: "Keep going after errors", type: "flag", risk: "info", show: (o, f) => wcTool(f) === "xcopy", what: "Carries on when a file can't be copied.", effect: "Without it, XCOPY stops at the first error." },
    { id: "K", g: "how", flag: "/K", label: "Keep read-only marks", type: "flag", risk: "safe", show: (o, f) => wcTool(f) === "xcopy", what: "Keeps the read-only attribute on copied files.", effect: "By default XCOPY removes it." },
    { id: "R", g: "how", flag: "/R", label: "Replace read-only files too", type: "flag", risk: "caution", show: (o, f) => wcTool(f) === "xcopy", what: "Allows overwriting files marked read-only at the destination.", effect: "" },
    { id: "bin", g: "join", flag: "/B or /A", label: "What kind of files are they?", type: "choice", risk: "info",
      choices: [
        { v: "b", label: "/B  any files (binary: safest)", what: "Joins every byte exactly." },
        { v: "a", label: "/A  plain text", what: "Treats them as text: stops reading each file at a Ctrl+Z character, and adds one at the end." },
      ],
      what: "COPY assumes joined files are text unless you add /B.", effect: "Text mode can cut a non-text file short at its first Ctrl+Z byte. And joined programs, pictures or documents may not work afterwards." },
    { id: "V", g: "how", flag: "/V", label: "Check each file after writing", type: "flag", risk: "safe", show: (o, f) => !(wcTool(f) === "copy" && wcTask(f) === "touch"), what: "Verifies the copies were written correctly.", effect: "Slower." },
    { id: "Z", g: "how", flag: "/Z", label: "Restartable over a network", type: "flag", risk: "safe", show: (o, f) => !(wcTool(f) === "copy" && wcTask(f) !== "copy"), what: "If the network drops, the copy can resume; also shows each file's percentage.", effect: "" },
    { id: "J", g: "how", flag: "/J", label: "No buffering (very large files)", type: "flag", risk: "safe", show: (o, f) => wcTool(f) === "xcopy", what: "Copies without buffering, which Microsoft recommends for very large files.", effect: "" },

    { id: "F", g: "out", flag: "/F", label: "Show both names for each file", type: "flag", risk: "safe", what: "Prints the source and destination name of every file.", effect: "" },
    { id: "Q", g: "out", flag: "/Q", label: "Quiet", type: "flag", risk: "safe", what: "Doesn't list the files as they're copied.", effect: "" },
  ],
  presets: [
    { id: "tree", name: "Copy a folder and everything in it", desc: "XCOPY /S /E /I, hidden files too.", fields: { tool: "xcopy" }, set: { sub: "se", I: true, H: true, ow: "y", C: true } },
    { id: "update", name: "Update a backup copy", desc: "Only newer files: /D.", fields: { tool: "xcopy" }, set: { sub: "se", I: true, H: true, newer: "d", ow: "y", C: true } },
    { id: "skeleton", name: "Copy just the folder structure", desc: "/T /E: folders, no files.", fields: { tool: "xcopy" }, set: { sub: "t", I: true } },
    { id: "files", name: "Copy some files", desc: "COPY with a wildcard, into a folder.", fields: { tool: "copy", task: "copy" }, set: { ow: "y", V: true } },
    { id: "join", name: "Join files into one", desc: "COPY /B part1 + part2 all.", fields: { tool: "copy", task: "join" }, set: { bin: "b", ow: "y" } },
    { id: "touch", name: "Update a file's date", desc: "The old trick: copy /b file +,,", fields: { tool: "copy", task: "touch" }, set: {} },
  ],
  ready: ctx => {
    const f = ctx.f, o = ctx.o, tool = wcTool(f), task = wcTask(f);
    if (tool === "copy" && task === "touch") return !!(f.src || "").trim();
    if (tool === "copy" && task === "join") return wcLines(f.parts).length >= 2 && !!(f.dst || "").trim() && o.ow === "y";
    if (!(f.src || "").trim() || !(f.dst || "").trim()) return false;
    if (o.ow !== "y") return false;
    if (tool === "xcopy" && !o.I) return false;
    if (tool === "xcopy" && o.newer === "date" && !/^\d{1,2}-\d{1,2}-\d{4}$/.test((o.ddate || "").trim())) return false;
    return true;
  },
  dryReady: ctx => {
    const f = ctx.f, tool = wcTool(f), task = wcTask(f);
    if (tool === "copy" && task === "join") return wcLines(f.parts).length >= 1;
    if (tool === "copy") return !!(f.src || "").trim();
    return !!(f.src || "").trim() && !!(f.dst || "").trim() && !!ctx.o.I;
  },
  needsText: ctx => {
    const f = ctx.f, o = ctx.o, tool = wcTool(f), task = wcTask(f);
    if (tool === "copy" && task === "join" && wcLines(f.parts).length < 2) return "List at least two files to join, one per line.";
    if (!(tool === "copy" && task === "touch") && (!(f.dst || "").trim() || (task !== "join" && !(f.src || "").trim()))) return "Fill in where to copy from and to.";
    if (tool === "xcopy" && !o.I) return "Without /I, XCOPY stops to ask 'file or directory?'. Tick /I to run it here, or copy the command into a Command Prompt.";
    if (o.ow !== "y") return "COPY and XCOPY ask before replacing files, and nobody can answer here. Choose /Y (replace without asking), or copy the command into a Command Prompt.";
    if (o.newer === "date") return "Type the date as month-day-year, e.g. 12-01-2026.";
    return "";
  },

  build(ctx) {
    const f = ctx.f, o = ctx.o, tool = wcTool(f), task = wcTask(f), dry = ctx.dry;
    const put = (v, cls, id, label) => v ? ctx.t(cmdQuote(v), cls, id) : ctx.t(label, cls + " missing", id);
    const src = (f.src || "").trim(), dst = (f.dst || "").trim();
    if (tool === "copy") {
      ctx.engine = "wincopy";
      if (dry) { // COPY has no dry run: list the sources with DIR /B
        const list = task === "join" ? wcLines(f.parts) : [src];
        ctx.t("/B", "output", "@dirb");
        list.forEach(p => put(p, "src", "@src", "SOURCE"));
      } else if (task === "touch") {
        ctx.t("/B", "mode", "@touchb"); put(src, "src", "@src", "FILE"); ctx.t("+,,", "dst", "@touch");
      } else if (task === "join") {
        if (o.ow === "y") ctx.t("/Y", "delete", "ow");
        if (o.V) ctx.t("/V", "mode", "V");
        ctx.t(o.bin === "a" ? "/A" : "/B", "which", "bin");
        const parts = wcLines(f.parts);
        (parts.length ? parts : ["PART1", "PART2"]).forEach((p, i) => { if (i) ctx.t("+", "which", "@plus"); put(parts.length ? p : "", "src", "@src", p); });
        put(dst, "dst", "@dst", "JOINED_FILE");
      } else {
        if (o.ow === "y") ctx.t("/Y", "delete", "ow");
        if (o.V) ctx.t("/V", "mode", "V");
        if (o.Z) ctx.t("/Z", "mode", "Z");
        put(src, "src", "@src", "SOURCE"); put(dst, "dst", "@dst", "DESTINATION");
      }
    } else {
      ctx.engine = "xcopy";
      put(src, "src", "@src", "SOURCE"); put(dst, "dst", "@dst", "DESTINATION");
      if (o.sub === "s") ctx.t("/S", "which", "sub");
      if (o.sub === "se") ctx.t("/S", "which", "sub"), ctx.t("/E", "which", "sub");
      if (o.sub === "t") ctx.t("/T", "which", "sub"), ctx.t("/E", "which", "sub");
      if (o.H) ctx.t("/H", "which", "H");
      if (o.newer === "d") ctx.t("/D", "which", "newer");
      if (o.newer === "date") ctx.t("/D:" + ((o.ddate || "").trim() || "MM-DD-YYYY"), "which", "ddate");
      if (o.U) ctx.t("/U", "which", "U");
      if ((o.excl || "").trim()) ctx.t("/EXCLUDE:" + o.excl.trim(), "which", "excl");
      if (o.I) ctx.t("/I", "mode", "I");
      if (o.ow === "y") ctx.t("/Y", "delete", "ow");
      for (const k of ["C", "K", "R", "V", "Z", "J"]) if (o[k]) ctx.t("/" + k, "mode", k);
      for (const k of ["F", "Q"]) if (o[k]) ctx.t("/" + k, "output", k);
      if (dry) ctx.t("/L", "output", "@L");
    }
    ctx.setLine(ctx.toks.map(t => t.text).filter(Boolean).join(" "));
  },

  danger(ctx) {
    const f = ctx.f, o = ctx.o, tool = wcTool(f), task = wcTask(f);
    if (task === "touch" && tool === "copy") return [];
    if (o.ow === "y") return [["/Y", `Files with the same names at ${(f.dst || "the destination").trim()} are replaced without asking.`]];
    return [];
  },

  summary(ctx) {
    const f = ctx.f, o = ctx.o, L = [], W = [], tool = wcTool(f), task = wcTask(f);
    const src = (f.src || "").trim(), dst = (f.dst || "").trim();
    if (tool === "copy" && task === "touch") {
      L.push(`Gives <code>${escH(src || "the file")}</code> today's date and time, without changing what's in it: COPY joins the file to nothing and writes it back. The two commas stand for 'no destination'.`);
      L.push("It's the Windows cousin of Linux's <code>touch</code>.");
      return { L, W };
    }
    if (tool === "copy" && task === "join") {
      const parts = wcLines(f.parts);
      L.push(`Joins ${parts.length ? parts.map(p => `<code>${escH(p)}</code>`).join(" + ") : "the files"}, in that order, into <code>${escH(dst || "one file")}</code>${o.bin === "a" ? ", as text" : ", byte for byte"}.`);
      L.push("The joined file gets today's date and time.");
      if (o.bin === "a") W.push(["caution", "/A (text) stops reading each file at a Ctrl+Z character. Use /B unless they're plain text files."]);
      W.push(["info", "Joining works well for text and log files. Joined programs, pictures and documents usually won't open properly afterwards."]);
    } else if (tool === "copy") {
      L.push(`Copies <code>${escH(src || "SOURCE")}</code> to <code>${escH(dst || "DESTINATION")}</code>. COPY doesn't go into sub-folders; for that, use XCOPY or Robocopy.`);
      if (dst && !/\\$/.test(dst) && wcLooksFolder(dst)) W.push(["caution", `If there's no folder called <code>${escH(dst)}</code>, COPY creates a <b>file</b> with that name instead (Microsoft's own example warns about this). End the folder with <code>\\</code>, e.g. <code>${escH(dst)}\\</code>, so it's clearly a folder.`]);
      if (/[*?]/.test(src) && dst && !/\\$/.test(dst)) W.push(["danger", `With a wildcard and a destination that isn't an existing folder, COPY <b>joins all the matching files into one file</b> called <code>${escH(dst)}</code>. End the destination with <code>\\</code> if you meant a folder.`]);
      L.push("<b>List the source files</b> runs <code>dir /b</code> on the source, so you see exactly what will be copied.");
    } else {
      L.push(`Copies <code>${escH(src || "SOURCE")}</code> to <code>${escH(dst || "DESTINATION")}</code>${{ "": ", files in that one folder only", s: ", with its sub-folders (not empty ones)", se: ", with every sub-folder, empty ones too", t: ": just the folder structure, no files" }[o.sub || ""]}.`);
      if (!o.H && o.sub !== "t") L.push("Hidden and system files are <b>skipped</b> (add /H to include them).");
      if (o.newer === "d") L.push("Only files newer than the copy already at the destination are copied: run it again later and just the changes go across.");
      if (o.newer === "date") L.push(`Only files changed on or after ${escH((o.ddate || "MM-DD-YYYY").trim())}.`);
      if (!o.K) L.push("Copied files lose any read-only mark (add /K to keep it).");
      L.push("<b>List what it would copy</b> adds <code>/L</code>, which lists the files without copying any.");
      if (!o.I) W.push(["caution", "Without /I, XCOPY asks whether the destination is a file or a folder, and waits for F or D."]);
      if ((src + dst).length > 200) W.push(["info", "XCOPY can fail with 'insufficient memory' when a path is longer than 255 characters. Robocopy handles long paths."]);
      W.push(["info", "For large or important copies, Robocopy (in this edition) is the stronger choice: it retries, resumes, mirrors, logs and shows progress."]);
    }
    if (o.ow !== "y") W.push(["info", "COPY and XCOPY ask before replacing a file. That works in a Command Prompt window, but not here: choose /Y to run it in csCommandCoach."]);
    return { L, W };
  },

  explain(id) {
    return {
      "@src": { flag: "SOURCE", label: "What to copy", slotColor: "var(--c-src)", what: "A file, a folder, or a wildcard pattern such as C:\\Data\\*.txt.", effect: "In quotes when it has spaces." },
      "@dst": { flag: "DESTINATION", label: "Where it goes", slotColor: "var(--c-dst)", what: "A folder (end it with \\) or a file name.", effect: "COPY: a folder that doesn't exist becomes a file of that name. XCOPY: /I makes it a folder." },
      "@plus": { flag: "+", label: "Join", slotColor: "var(--c-src)", what: "COPY's + joins files, in order, into the destination.", effect: "" },
      "@touch": { flag: "+,,", label: "Join with nothing", slotColor: "var(--c-dst)", what: "The + with nothing after it, and two commas for 'no destination', rewrite the file in place with today's date.", effect: "Nothing inside the file changes." },
      "@L": { flag: "/L", label: "List only", slotColor: "var(--c-output)", what: "Lists the files XCOPY would copy, without copying any.", effect: "Added for the dry run." },
    }[id];
  },

  powershell(ctx) {
    const f = ctx.f, o = ctx.o, tool = wcTool(f), task = wcTask(f), q = s => "'" + String(s || "").replace(/'/g, "''") + "'";
    const src = (f.src || "").trim() || "C:\\Data", dst = (f.dst || "").trim() || "D:\\Backup\\";
    if (tool === "copy" && task === "touch") return { code: `(Get-Item ${q(src)}).LastWriteTime = Get-Date`, notes: "Sets the file's 'date modified' to now, without touching its contents." };
    if (tool === "copy" && task === "join") {
      const parts = wcLines(f.parts);
      return { code: `Get-Content ${(parts.length ? parts : ["part1.log", "part2.log"]).map(q).join(", ")} | Set-Content ${q((f.dst || "all.log").trim())}`,
        notes: "Get-Content reads text files in order and Set-Content writes them out as one. That's for text; for other files, COPY /B is the simplest tool." };
    }
    let code = `Copy-Item -Path ${q(src)} -Destination ${q(dst)}`;
    if (tool === "xcopy" && o.sub) code += " -Recurse";
    if (o.ow === "y") code += " -Force";
    code += " -WhatIf";
    let notes = "Copy-Item copies files and (with -Recurse) whole folders, and replaces files of the same name without asking. -WhatIf shows what it would do; remove it to copy. -Force also lets it replace read-only files.";
    if (tool === "xcopy" && (o.newer || o.U)) notes += " There's no single switch for 'only newer files'; Robocopy does that best (it skips unchanged files by default).";
    return { code, notes };
  },

  help: info => [
    { id: "wc-which", title: "COPY, XCOPY or Robocopy?", html: `
      <h2>COPY, XCOPY or Robocopy?</h2>
      <ul><li><b>COPY</b>: one file or a handful, within one folder. Also joins files (<code>+</code>) and can update a file's date (<code>copy /b file +,,</code>).</li>
      <li><b>XCOPY</b>: a folder with its sub-folders (<code>/S /E</code>), only newer files (<code>/D</code>), hidden files (<code>/H</code>), or just the folder structure (<code>/T /E</code>).</li>
      <li><b>Robocopy</b>: big or important jobs. It retries on errors, resumes, mirrors (with care), logs, copies permissions and handles long paths.</li></ul>
      <p>All three are in this edition; Robocopy is next to COPY &amp; XCOPY in the list.</p>` },
    { id: "wc-traps", title: "The traps", html: `
      <h2>The traps</h2>
      <ul>
        <li><b>The folder that wasn't there:</b> <code>copy report.txt C:\\Archive</code> with no Archive folder creates a <i>file</i> called Archive. End folders with a backslash: <code>C:\\Archive\\</code>.</li>
        <li><b>The accidental join:</b> <code>copy *.txt C:\\Archive</code> with no Archive folder joins every .txt file into one file called Archive.</li>
        <li><b>"File or directory?":</b> XCOPY asks this when the destination doesn't exist. <code>/I</code> answers "directory" for you.</li>
        <li><b>Missing files:</b> XCOPY skips hidden and system files unless you add <code>/H</code>, and drops read-only marks unless you add <code>/K</code>.</li>
        <li><b>Overwrite questions:</b> both ask before replacing a file at the command line (<code>/Y</code> to skip the question, <code>/-Y</code> to force it). The COPYCMD environment variable can change the default.</li>
        <li><b>Joining text vs other files:</b> COPY treats joined files as text unless you add <code>/B</code>; text mode stops at a Ctrl+Z character.</li>
        <li><b>Long paths:</b> XCOPY can fail with "insufficient memory" on paths over 255 characters. Use Robocopy.</li>
      </ul>
      <p>XCOPY's exit codes: 0 copied, 1 nothing found to copy, 2 stopped with Ctrl+C, 4 couldn't start (memory, disk space, drive name or syntax), 5 disk write error.</p>` },
  ],
});
