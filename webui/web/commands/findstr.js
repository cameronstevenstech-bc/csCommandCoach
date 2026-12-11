// FINDSTR & FIND (Windows edition): search inside files for lines with some text or
// a (small) pattern, with the shared pattern helper and the PowerShell way.
// From Microsoft's findstr reference: /R regex is the default, /L literal; spaces
// separate several search strings (any of them matches) unless /C: is used; the only
// pattern symbols are . * ^ $ [class] [^class] [x-y] \x \< \>. All options must come
// before the search strings and file names.
// FIND searches for one literal string, which must be in double quotes.
// Both run through cmd exactly as shown, so the quoting is what you see.
"use strict";

const fsFlavour = o => o.ptype === "literal" ? "literal" : "findstr";
const fsTool = f => (f && f.tool) || "findstr";

registerCommand({
  id: "findstr", name: "FINDSTR & FIND", title: "Find lines with some text, inside files", os: "windows", engine: "cmd", mode: "args",
  quote: cmdQuote,
  prog: ctx => fsTool(ctx.f),
  runLabel: "Search", noDry: true,
  about: "FINDSTR searches files for lines containing text or a simple pattern, in one folder or a whole tree. FIND is its older, simpler cousin: one piece of text, no patterns.",
  layout: "findstr [/S] [/I] [/N] [/R | /L] [/C:\"text\"] \"words…\" FILES   ·   find [/I] [/N] [/C] [/V] \"text\" FILES",
  groups: [
    { id: "match", name: "How to match", short: "Match", slot: "which" },
    { id: "where", name: "Where to look", short: "Where", slot: "mode", when: (o, f) => fsTool(f) === "findstr" },
    { id: "out", name: "What to show", short: "Show", slot: "output" },
    { id: "help", name: "Pattern helper", short: "Helper", slot: "details", when: (o, f) => fsTool(f) === "findstr" && o.ptype !== "literal" },
  ],
  fields: [
    { id: "tool", kind: "seg", label: "Which command?", choices: [["findstr", "FINDSTR (patterns, sub-folders)"], ["find", "FIND (plain text only)"]] },
    { id: "pattern", kind: "text", dot: "src", label: fc => fsTool(fc.f) === "find" ? "Text to find" : (fc.o.phrase ? "Text to find (spaces are part of it)" : "Words to find (any of them; spaces separate them)"), ph: "error" },
    { id: "path", kind: "text", dot: "dst", label: "Files to search (wildcards allowed)", ph: "C:\\Logs\\*.log" },
    { id: "sample", kind: "lines", label: "Sample lines to test on (optional; nothing is searched)", rows: 4, ph: "Paste a few lines here to see which ones match, before you search." },
  ],
  defaults: { tool: "findstr", pattern: "", path: "", sample: "" },
  legend: [["src", "what", "var(--c-src)"], ["dst", "where", "var(--c-dst)"]],
  options: [
    { id: "ptype", g: "match", flag: "/R or /L", label: "Pattern or plain text", type: "choice", risk: "info", show: (o, f) => fsTool(f) === "findstr",
      choices: [
        { v: "", label: "/R  pattern (FINDSTR's small set: . * ^ $ [ ] \\< \\>)", what: "The default. A dot means any character, * repeats." },
        { v: "literal", label: "/L  plain text", what: "Every character means itself; safest for text with dots in it, like file names or versions." },
      ],
      what: "Whether FINDSTR treats your text as a pattern (/R, the default) or literally (/L).", effect: "csCommandCoach always writes /R or /L, so nobody has to remember which is the default." },
    { id: "phrase", g: "match", flag: "/C:", label: "Search for the whole phrase (spaces included)", type: "flag", risk: "info", show: (o, f) => fsTool(f) === "findstr",
      what: "Without /C:, FINDSTR splits your text at spaces and finds lines with ANY of the words. With /C:, the spaces are part of what it looks for.",
      effect: "The classic surprise: findstr \"hello there\" also finds lines with just 'hello'." },
    { id: "I", g: "match", flag: "/I", label: "Ignore upper/lower case", type: "flag", risk: "safe", what: "Error, ERROR and error all match.", effect: "Both commands are case-sensitive without it." },
    { id: "V", g: "match", flag: "/V", label: "Show lines that DON'T match", type: "flag", risk: "info", what: "Prints every line that doesn't contain the text.", effect: "Handy for hiding noise." },
    { id: "X", g: "match", flag: "/X", label: "Whole line must match", type: "flag", risk: "safe", show: (o, f) => fsTool(f) === "findstr", what: "Only lines that match exactly, start to end.", effect: "" },
    { id: "B", g: "match", flag: "/B", label: "Only at the start of a line", type: "flag", risk: "safe", show: (o, f) => fsTool(f) === "findstr", what: "The text must be at the beginning of the line.", effect: "Like ^ in a pattern." },
    { id: "E", g: "match", flag: "/E", label: "Only at the end of a line", type: "flag", risk: "safe", show: (o, f) => fsTool(f) === "findstr", what: "The text must be at the end of the line.", effect: "Like $ in a pattern." },

    { id: "S", g: "where", flag: "/S", label: "Search sub-folders too", type: "flag", risk: "safe", what: "Searches the folder in the file pattern and every folder below it.", effect: "C:\\Logs\\*.log with /S finds .log files anywhere under C:\\Logs." },
    { id: "P", g: "where", flag: "/P", label: "Skip binary files", type: "flag", risk: "safe", what: "Skips files with non-printable characters (programs, pictures).", effect: "Avoids screens of garbage." },

    { id: "N", g: "out", flag: "/N", label: "Line numbers", type: "flag", risk: "safe", what: "Shows each line's number.", effect: "" },
    { id: "M", g: "out", flag: "/M", label: "Just list the files that match", type: "flag", risk: "safe", show: (o, f) => fsTool(f) === "findstr", what: "Prints only the names of files containing a match.", effect: "Great with /S." },
    { id: "C", g: "out", flag: "/C", label: "Just count the matching lines", type: "flag", risk: "safe", show: (o, f) => fsTool(f) === "find", what: "FIND prints how many lines match in each file.", effect: "Note FIND's /C is a count; FINDSTR's /C: is a phrase. Same letter, different jobs." },

    ...patBlocks("help", "pattern", fsFlavour),
  ],
  presets: [
    { id: "errors", name: "Errors in logs", desc: "error or warning, any case, line numbers.", fields: { tool: "findstr", pattern: "error warning", path: "C:\\Logs\\*.log" }, set: { I: true, N: true } },
    { id: "phrase", name: "An exact phrase", desc: "/C: keeps the spaces.", fields: { tool: "findstr", pattern: "access denied" }, set: { phrase: true, ptype: "literal", I: true, N: true } },
    { id: "which", name: "Which files mention…", desc: "Every sub-folder, file names only.", fields: { tool: "findstr" }, set: { S: true, M: true, I: true, P: true, ptype: "literal" } },
    { id: "count", name: "Count with FIND", desc: "How many lines mention it.", fields: { tool: "find" }, set: { C: true, I: true } },
  ],
  ready: ctx => !!(ctx.f.pattern || "") && !!(ctx.f.path || "").trim() && !(fsTool(ctx.f) === "find" && /"/.test(ctx.f.pattern)),
  needsText: ctx => fsTool(ctx.f) === "find" && /"/.test(ctx.f.pattern || "") ? "FIND can't search for a quote mark: write it as two quote marks (\"\") in a Command Prompt, or use FINDSTR." : "Type what to find and which files to search.",

  build(ctx) {
    const o = ctx.o, f = ctx.f, tool = fsTool(f), p = f.pattern || "", path = (f.path || "").trim();
    const fq = s => `"${s}"`; // the search text always in quotes; FIND requires it
    if (tool === "find") {
      for (const k of ["V", "C", "N", "I"]) if (o[k]) ctx.a("/" + k, k === "C" || k === "N" ? "output" : "which", k);
      p ? ctx.t(fq(p), "src", "@pattern") : ctx.t('"TEXT"', "src missing", "@pattern");
    } else {
      if (o.S) ctx.a("/S", "mode", "S");
      if (o.P) ctx.a("/P", "mode", "P");
      for (const k of ["I", "V", "X", "B", "E"]) if (o[k]) ctx.a("/" + k, "which", k);
      for (const k of ["N", "M"]) if (o[k]) ctx.a("/" + k, "output", k);
      ctx.a(o.ptype === "literal" ? "/L" : "/R", "which", "ptype");
      if (o.phrase) p ? ctx.t("/C:" + fq(p), "src", "@pattern") : ctx.t('/C:"TEXT"', "src missing", "@pattern");
      else p ? ctx.t(fq(p), "src", "@pattern") : ctx.t('"WORDS"', "src missing", "@pattern");
    }
    path ? ctx.t(cmdQuote(path), "dst", "@path") : ctx.t("FILES", "dst missing", "@path");
    ctx.setLine(ctx.toks.map(t => t.text).filter(Boolean).join(" "));
  },

  danger: () => [],

  summary(ctx) {
    const o = ctx.o, f = ctx.f, L = [], W = [], tool = fsTool(f), p = f.pattern || "", where = (f.path || "").trim() || "the files";
    if (tool === "find") {
      L.push(`${o.C ? "Counts the lines" : o.V ? "Prints the lines that <b>don't</b> contain" : "Prints the lines containing"} the text <code>${escH(p || "TEXT")}</code>${o.I ? " (any case)" : " (exact case)"} in <b>${escH(where)}</b>.`);
      L.push("FIND looks for plain text only: no patterns, no sub-folders. For those, switch to FINDSTR.");
    } else {
      const words = o.phrase ? [p] : p.split(/ +/).filter(Boolean);
      const what = o.phrase || words.length < 2 ? `<code>${escH(p || "TEXT")}</code>` : `<b>any</b> of: ${words.map(w => `<code>${escH(w)}</code>`).join(", ")}`;
      L.push(`${o.M ? "Lists the files with lines containing" : o.V ? "Prints the lines that <b>don't</b> contain" : "Prints the lines containing"} ${what}${o.ptype === "literal" ? " (as plain text)" : " (as FINDSTR patterns)"}${o.I ? ", any case" : ""}, in <b>${escH(where)}</b>${o.S ? " and every folder below it" : ""}.`);
      if (!o.phrase && words.length > 1) W.push(["info", `Spaces separate words, and a line with <b>any one</b> of them matches. To find the words together, tick <i>Search for the whole phrase</i> (/C:).`]);
      if (o.ptype !== "literal" && /[+?|(){}]/.test(p)) W.push(["caution", "FINDSTR patterns have no + ? | ( ) { }: they're looked for as ordinary characters. Use * (zero or more) or separate words with spaces, or the PowerShell way below, which understands full patterns."]);
      if (o.ptype !== "literal" && /\.\w{2,4}\b/.test(p) && !/\\\./.test(p)) W.push(["info", "In a pattern, a dot means 'any character'. To search for text with a real dot (a file name, a version), choose /L plain text, or write \\."]);
    }
    L.push(tool === "find" ? "FIND only reads; it never changes files." : "FINDSTR only reads; it never changes files.");
    const test = patTestHTML(p, f.sample, tool === "find" ? { flavour: "literal", ignoreCase: !!o.I, invert: !!o.V }
      : { flavour: fsFlavour(o), ignoreCase: !!o.I, invert: !!o.V, line: !!o.X, begin: !!o.B, end: !!o.E, anyOf: !o.phrase });
    if (test) L.push(test); else if (p) L.push("Paste a few sample lines in the box above to test before searching.");
    if (!/[*?]/.test(where) && !/\.\w+$/.test(where) && where !== "the files") W.push(["info", "That looks like a folder. Add a file pattern, e.g. <code>" + escH(where.replace(/\\$/, "")) + "\\*.txt</code>; FINDSTR and FIND search files, not folders."]);
    return { L, W };
  },

  explain(id) {
    return {
      "@pattern": { flag: "\"TEXT\"", label: "What to look for", slotColor: "var(--c-src)", what: "In quotes. For FINDSTR without /C:, spaces separate several words, any of which matches.", effect: "FIND always needs the quotes." },
      "@path": { flag: "FILES", label: "Which files", slotColor: "var(--c-dst)", what: "A file, or a wildcard like C:\\Logs\\*.log.", effect: "With FINDSTR /S, the wildcard is searched in every sub-folder too." },
    }[id];
  },

  powershell(ctx) {
    const o = ctx.o, f = ctx.f, q = s => "'" + String(s || "").replace(/'/g, "''") + "'", tool = fsTool(f);
    const path = (f.path || "C:\\Logs\\*.log").trim(), p = f.pattern || "error";
    const m = path.match(/^(.*)\\([^\\]*[*?][^\\]*)$/);
    const lit = tool === "find" || o.ptype === "literal";
    const pats = tool === "findstr" && !o.phrase ? p.split(/ +/).filter(Boolean) : [p];
    let src = m ? `Get-ChildItem -Path ${q(m[1])} -Filter ${q(m[2])} -File${o.S && tool === "findstr" ? " -Recurse" : ""} | ` : "";
    let cmd = `${src}Select-String ${m ? "" : `-Path ${q(path)} `}-Pattern ${pats.map(q).join(", ")}`;
    if (lit) cmd += " -SimpleMatch";
    if (!o.I) cmd += " -CaseSensitive";
    if (o.V) cmd += " -NotMatch";
    if (o.M && tool === "findstr") cmd += " -List | Select-Object -ExpandProperty Path";
    if (o.C && tool === "find") cmd = `(${cmd} | Measure-Object).Count`;
    return { code: cmd, notes: "Select-String understands full patterns (+ ? | ( ) \\d and more), unlike FINDSTR. It ignores case unless you add -CaseSensitive: the opposite of FINDSTR and FIND. -SimpleMatch means plain text; several -Pattern values match any of them." };
  },

  help: info => [
    { id: "fs-patterns", title: "Patterns (and their traps)", html: PAT_HELP },
    { id: "fs-which", title: "FINDSTR, FIND or Select-String?", html: `
      <h2>FINDSTR, FIND or Select-String?</h2>
      <ul><li><b>FIND</b>: one piece of plain text, in quotes; can count lines (/C). No patterns, no sub-folders.</li>
      <li><b>FINDSTR</b>: several words, simple patterns, sub-folders (/S), file names only (/M). Spaces separate words unless /C:.</li>
      <li><b>Select-String</b> (PowerShell): full patterns, context lines, and it works on objects. Ignores case by default.</li></ul>
      <p>All three only read files; none of them changes anything.</p>` },
  ],
});
