// grep (Linux edition): search inside files for lines that match a pattern, with the
// pattern helper and a live test on sample lines (commands/pattern.js).
// Checked with GNU grep 3.11: plain grep uses basic patterns (+ ? | ( ) { } need a
// backslash), -E extended, -P Perl, -F plain text; exit 0 = found, 1 = nothing
// found, 2 = an error (even if some lines were found).
"use strict";

const grepFlavour = o => o.ptype || "ere";
// fgrep = grep -F and egrep = grep -E: the old names, still installed. Upstream GNU grep
// (3.8+) prints an "obsolescent" warning for them; Debian/Ubuntu removed that warning.
const grepOld = o => !!o.oldname && (grepFlavour(o) === "fixed" || grepFlavour(o) === "ere");
const grepProg = o => grepOld(o) ? (grepFlavour(o) === "fixed" ? "fgrep" : "egrep") : "grep";

registerCommand({
  id: "grep", name: "grep", title: "Find lines that match a pattern, inside files (and fgrep, egrep)", os: "linux", engine: "grep", mode: "args",
  prog: ctx => grepProg(ctx.o),
  quote: shQuote,
  runLabel: "Search", noDry: true,
  about: "grep reads files line by line and prints the lines that match a pattern: a word, a phrase, or a regular expression. It's the everyday way to search logs, settings and code.",
  layout: "grep [OPTIONS] 'PATTERN' FILE-or-FOLDER…",
  groups: [
    { id: "match", name: "How to match", short: "Match", slot: "which" },
    { id: "where", name: "Where to look", short: "Where", slot: "mode" },
    { id: "out", name: "What to show", short: "Show", slot: "output" },
    { id: "help", name: "Pattern helper", short: "Helper", slot: "details", when: o => grepFlavour(o) !== "fixed" },
  ],
  fields: [
    { id: "pattern", kind: "text", dot: "src", label: "Pattern to find", ph: "error|warning" },
    { id: "path", kind: "path", dot: "dst", label: "Search in (a file, or a folder with 'sub-folders' ticked)", browse: "Choose a folder", ph: "/var/log/syslog  or  /home/cameron/Documents" },
    { id: "sample", kind: "lines", label: "Sample lines to test your pattern on (optional; nothing is searched)", rows: 4, ph: "Paste a few lines here to see which ones match, before you search." },
  ],
  defaults: { pattern: "", path: "", sample: "" },
  legend: [["src", "pattern", "var(--c-src)"], ["dst", "where", "var(--c-dst)"]],
  options: [
    { id: "ptype", g: "match", flag: "-E / -P / -F", label: "Pattern type", type: "choice", risk: "info",
      choices: [
        { v: "ere", label: "-E  extended (recommended; the old egrep)", what: "+ ? | ( ) { } work as you'd expect. The old egrep command is the same thing." },
        { v: "bre", label: "(none)  basic: plain grep", what: "+ ? | ( ) { } are ordinary characters unless you put \\ before them." },
        { v: "pcre", label: "-P  Perl-style", what: "Adds \\d (digit), \\s (space), lookarounds and more. The style most websites use." },
        { v: "fixed", label: "-F  plain text, no pattern (the old fgrep)", what: "Every character means itself. Fastest, and safest for text with dots or brackets in it. The old fgrep command is the same thing." },
      ],
      what: "How grep reads your pattern.", effect: "The classic trap: plain grep 'ca+t' looks for the text 'ca+t'. grep -E 'ca+t' finds cat, caat, caaat." },
    { id: "oldname", g: "match", flag: o => grepFlavour(o) === "fixed" ? "fgrep" : "egrep", label: "Write it the old way (fgrep / egrep)", type: "flag", risk: "caution",
      show: o => grepFlavour(o) === "fixed" || grepFlavour(o) === "ere",
      what: "fgrep is the old name for grep -F, and egrep for grep -E. You'll meet them in older scripts and websites.",
      effect: "They work, but upstream GNU grep has called them obsolescent since 2007 and, from version 3.8, prints a warning each time (Fedora shows it; Debian and Ubuntu removed it). Prefer grep -F / grep -E in anything you keep." },
    { id: "i", g: "match", flag: "-i", label: "Ignore upper/lower case", type: "flag", risk: "safe", what: "Error, ERROR and error all match.", effect: "grep is case-sensitive without it." },
    { id: "w", g: "match", flag: "-w", label: "Whole words only", type: "flag", risk: "safe", what: "cat matches 'cat' but not 'scatter' or 'category'.", effect: "A 'word' is letters, digits and underscores." },
    { id: "x", g: "match", flag: "-x", label: "Whole line must match", type: "flag", risk: "safe", what: "The entire line has to match the pattern, not just part of it.", effect: "Like putting ^ at the start and $ at the end." },
    { id: "v", g: "match", flag: "-v", label: "Show lines that DON'T match", type: "flag", risk: "info", what: "Inverts the search: prints every line that doesn't match.", effect: "Handy for hiding noise, e.g. grep -v '^#' to skip comment lines." },

    { id: "r", g: "where", flag: "-r", label: "Search folders and sub-folders", type: "flag", risk: "safe", what: "Reads every file in the folder and every folder below it.", effect: "Without it, grep says 'Is a directory' for a folder. -R also follows symbolic links." },
    { id: "include", g: "where", flag: "--include", label: "Only files named like", type: "text", risk: "info", ph: "*.log", sugg: "*.log", arg: v => ["--include=" + v],
      when: o => !!o.r, whenText: "Used with sub-folders (-r)", what: "Only search files whose names match this wildcard, e.g. *.log or *.conf.", effect: "This is a file-name wildcard (* = anything), not a pattern." },
    { id: "exdir", g: "where", flag: "--exclude-dir", label: "Skip folders named", type: "text", risk: "info", ph: ".git", sugg: ".git", arg: v => ["--exclude-dir=" + v],
      when: o => !!o.r, whenText: "Used with sub-folders (-r)", what: "Don't go into folders with this name, e.g. .git or node_modules.", effect: "Speeds up searches in projects." },
    { id: "I", g: "where", flag: "-I", label: "Skip binary files", type: "flag", risk: "safe", what: "Ignores pictures, programs and other non-text files.", effect: "Otherwise grep prints 'binary file matches'." },
    { id: "s", g: "where", flag: "-s", label: "Hide 'Permission denied' messages", type: "flag", risk: "safe", what: "Doesn't print errors for files that can't be read.", effect: "grep still finishes with code 2 if it met errors, even when it found lines." },

    { id: "n", g: "out", flag: "-n", label: "Line numbers", type: "flag", risk: "safe", what: "Shows each line's number in its file.", effect: "Useful for opening the file at that line." },
    { id: "c", g: "out", flag: "-c", label: "Just count the matching lines", type: "flag", risk: "safe", what: "Prints how many lines match (per file) instead of the lines.", effect: "Counts lines, not matches: a line with three matches counts once." },
    { id: "l", g: "out", flag: "-l", label: "Just list the files that match", type: "flag", risk: "safe", what: "Prints only the names of files with at least one match.", effect: "Great with -r: 'which of my files mention this?'" },
    { id: "o", g: "out", flag: "-o", label: "Only the matching part", type: "flag", risk: "safe", what: "Prints just the text that matched, each on its own line, not the whole line.", effect: "Handy for pulling out numbers, addresses or codes." },
    { id: "ctx", g: "out", flag: "-C", label: "Lines of context around each match", type: "text", risk: "info", ph: "2", sugg: "2", arg: v => ["-C", v],
      what: "Also shows this many lines before and after each match.", effect: "-B only before, -A only after." },
    { id: "m", g: "out", flag: "-m", label: "Stop after this many matches", type: "text", risk: "info", ph: "10", sugg: "10", arg: v => ["-m", v],
      what: "Stops reading each file after this many matching lines.", effect: "Quick 'is it there?' checks on huge files." },

    ...patBlocks("help", "pattern", grepFlavour),
  ],
  presets: [
    { id: "errors", name: "Errors in a log", desc: "error or warning, any case, with line numbers.", fields: { pattern: "error|warn" }, set: { ptype: "ere", i: true, n: true } },
    { id: "which", name: "Which files mention…", desc: "Search a folder and list the files.", set: { ptype: "fixed", r: true, l: true, I: true, i: true } },
    { id: "settings", name: "Settings without comments", desc: "Hide comment and blank lines.", fields: { pattern: "^(#|$)" }, set: { ptype: "ere", v: true } },
    { id: "word", name: "A whole word, in code", desc: "Sub-folders, line numbers, skipping .git.", set: { ptype: "fixed", w: true, r: true, n: true, I: true, exdir: ".git" } },
    { id: "ips", name: "Pull out IP addresses", desc: "-o prints just the matching part.", fields: { pattern: "[0-9]+(\\.[0-9]+){3}" }, set: { ptype: "ere", o: true } },
  ],
  ready: ctx => !!(ctx.f.pattern || "") && !!(ctx.f.path || "").trim(),
  needsText: "Type a pattern and choose where to search.",

  build(ctx) {
    const o = ctx.o, f = ctx.f, t = grepFlavour(o);
    const tflag = { ere: "-E", pcre: "-P", fixed: "-F" }[t];
    if (grepOld(o)) ctx.engine = grepProg(o);           // fgrep / egrep already imply -F / -E
    else if (tflag) ctx.a(tflag, "which", "ptype");
    for (const k of ["i", "w", "x", "v"]) if (o[k]) ctx.a("-" + k, "which", k);
    if (o.r) ctx.a("-r", "mode", "r");
    if (o.r && (o.include || "").trim()) ctx.a("--include=" + o.include.trim(), "mode", "include");
    if (o.r && (o.exdir || "").trim()) ctx.a("--exclude-dir=" + o.exdir.trim(), "mode", "exdir");
    if (o.I) ctx.a("-I", "mode", "I");
    if (o.s) ctx.a("-s", "mode", "s");
    for (const k of ["n", "c", "l", "o"]) if (o[k]) ctx.a("-" + k, "output", k);
    if (/^\d+$/.test((o.ctx || "").trim())) ctx.a("-C", "output", "ctx"), ctx.a(o.ctx.trim(), "output", "ctx");
    if (/^\d+$/.test((o.m || "").trim())) ctx.a("-m", "output", "m"), ctx.a(o.m.trim(), "output", "m");
    const p = f.pattern || "";
    if (p.startsWith("-")) ctx.a("--", "which", "@dd");
    p ? ctx.a(p, "src", "@pattern") : ctx.t("PATTERN", "src missing", "@pattern");
    ctx.pathTok((f.path || "").trim(), "dst", "@path", "FILE-or-FOLDER");
  },

  danger: () => [],

  summary(ctx) {
    const o = ctx.o, f = ctx.f, L = [], W = [], t = grepFlavour(o), p = f.pattern || "";
    const where = (f.path || "").trim() || "the file";
    L.push(`${o.v ? "Prints the lines that <b>don't</b> match" : o.c ? "Counts the lines that match" : o.l ? "Lists the files that have a line matching" : o.o ? "Prints just the matching text of" : "Prints the lines that match"} <code>${escH(p || "PATTERN")}</code> (${PAT_FLAVOUR_NAMES[t]}${o.i ? ", any case" : ""}${o.w ? ", whole words" : ""}${o.x ? ", whole lines" : ""}) in <b>${escH(where)}</b>${o.r ? " and every folder below it" : ""}.`);
    L.push(`${grepOld(o) ? grepProg(o) : "grep"} only reads; it never changes files.`);
    if (grepOld(o)) W.push(["caution", `<code>${grepProg(o)}</code> is the old name for <code>grep ${t === "fixed" ? "-F" : "-E"}</code>. It works, but upstream GNU grep calls it obsolescent and prints <i>"${grepProg(o)}: warning: ${grepProg(o)} is obsolescent"</i> each time (Fedora shows this; Ubuntu and Debian removed the warning). In scripts you keep, write <code>grep ${t === "fixed" ? "-F" : "-E"}</code>.`]);
    else if (t === "fixed") L.push("<code>grep -F</code> is what the old <code>fgrep</code> command does.");
    else if (t === "ere") L.push("<code>grep -E</code> is what the old <code>egrep</code> command does.");
    const test = patTestHTML(p, f.sample, { flavour: t, ignoreCase: !!o.i, word: !!o.w, line: !!o.x, invert: !!o.v });
    if (test) L.push(test); else if (p) L.push("Paste a few sample lines in the box above to test the pattern before searching.");
    if (t === "bre" && /[+?|{}()]/.test(p.replace(/\\./g, ""))) W.push(["caution", "Basic patterns treat + ? | ( ) { } as ordinary characters, so they'll be looked for literally. Choose <b>-E extended</b> if you meant them as pattern symbols."]);
    if (t === "fixed" && /[.*^$[\]|+?\\]/.test(p)) L.push("With -F, characters like . * [ ] mean themselves: that's what you want for text such as <code>v2.1</code> or <code>[error]</code>.");
    if (/(^|[^.\\\]])\*/.test(p) && t !== "fixed" && !/\.\*/.test(p)) W.push(["info", "In a pattern, * means 'the thing before me, any number of times', not 'anything'. For 'anything', write <code>.*</code>."]);
    if (/^\*\.\w+$/.test(p)) W.push(["caution", `<code>${escH(p)}</code> looks like a file-name wildcard. To search only *.log files, tick sub-folders and use <i>Only files named like</i>; the pattern is what to look for <b>inside</b> them.`]);
    if (!o.r && /\/$/.test(where)) W.push(["info", "That looks like a folder. Tick <i>Search folders and sub-folders</i> (-r), or grep will say 'Is a directory'."]);
    if (o.c && o.l) W.push(["info", "-c and -l together: -l wins, and only file names are printed."]);
    return { L, W };
  },

  explain(id, ctx) {
    return {
      "@pattern": { flag: "PATTERN", label: "What to look for", slotColor: "var(--c-src)", what: "A word, a phrase, or a pattern. In single quotes so the shell doesn't change it.", effect: "Use the Pattern helper tab to build one, and test it on sample lines first." },
      "@path": { flag: "FILE / FOLDER", label: "Where to look", slotColor: "var(--c-dst)", what: "A file, several files, or (with -r) a folder.", effect: "With no file at all, grep would wait to read typed text." },
      "@dd": { flag: "--", label: "End of options", slotColor: "var(--c-src)", what: "Tells grep the pattern that follows isn't an option, even though it starts with -.", effect: "Needed for patterns like -v or --help." },
    }[id];
  },

  alt: () => null,

  help: info => [
    { id: "grep-patterns", title: "Patterns (and their traps)", html: PAT_HELP },
    { id: "grep-old", title: "fgrep and egrep", html: `
      <h2>fgrep and egrep</h2>
      <p><code>fgrep</code> is the old name for <code>grep -F</code> (plain text, no pattern symbols), and <code>egrep</code> for <code>grep -E</code> (extended patterns). They date from when these were separate programs; today they just run grep with that option. You'll still meet them in older scripts, books and websites.</p>
      <ul><li>Upstream GNU grep has called them obsolescent since 2007, and since version 3.8 (2022) they print a warning, e.g. <code>fgrep: warning: fgrep is obsolescent; using grep -F</code>.</li>
      <li>Debian and Ubuntu (so Kubuntu) removed that warning and still ship both. Fedora shows it.</li>
      <li>They're not part of the POSIX standard, so for anything you keep, write <code>grep -F</code> and <code>grep -E</code>.</li></ul>
      <p>In csCommandCoach, choose <i>-F plain text</i> or <i>-E extended</i> as the pattern type, then tick <i>Write it the old way</i> to see (and run) the fgrep / egrep form.</p>` },
    { id: "grep-recipes", title: "Everyday grep", html: `
      <h2>Everyday grep</h2>
      <table>
        <tr><td><code>grep -i error app.log</code></td><td>lines mentioning error, any case</td></tr>
        <tr><td><code>grep -rnI 'TODO' ~/project</code></td><td>every TODO in a project, with file and line</td></tr>
        <tr><td><code>grep -rl 'hostname' /etc</code></td><td>which settings files mention hostname</td></tr>
        <tr><td><code>grep -vE '^(#|$)' file.conf</code></td><td>the settings, without comments and blank lines</td></tr>
        <tr><td><code>dmesg | grep -i usb</code></td><td>search another command's output (a pipe)</td></tr>
        <tr><td><code>grep -c . file</code></td><td>count the non-empty lines</td></tr>
      </table>
      <p>Exit codes: 0 found something, 1 found nothing, 2 there was an error (even if something was found). Scripts use <code>grep -q</code> to just test whether something is there.</p>` },
  ],
});
