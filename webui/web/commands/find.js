// find (Linux edition): search for files by name, type, size and age, and act on them.
// Behaviour checked against GNU findutils 4.9 (the find in Kubuntu/Ubuntu).
"use strict";

const findSplit = s => [...String(s || "").matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]);
const DANGER_VERBS = /^(rm|mv|shred|truncate|chmod|chown|dd|unlink|rmdir|srm|wipe)$/;

registerCommand({
  id: "find", name: "find", title: "Search for files and act on them", os: "linux", engine: "find", mode: "args",
  quote: findQuote,
  about: "find walks through a folder and everything below it, testing each file and folder against your rules, then prints or acts on the ones that match. It's part of GNU findutils, installed on every Linux system.",
  layout: "find [-L] START-FOLDER [global options] [tests] [action] — the order matters: tests are checked left to right, and the action runs only on what passes them.",
  groups: [
    { id: "where",  name: "Where to look",   short: "Where",  slot: "mode" },
    { id: "match",  name: "What to match",   short: "Match",  slot: "which" },
    { id: "time",   name: "Size & age",      short: "Size",   slot: "details" },
    { id: "action", name: "Action",          short: "Action", slot: "delete" },
    { id: "output", name: "Output",          short: "Output", slot: "output" },
  ],
  fields: [
    { id: "start", kind: "path", dot: "src", label: "Start in (the folder to search)", browse: "Choose the folder to search",
      ph: info => info.home || "/home/you" },
  ],
  legend: [["src", "start folder", "var(--c-src)"]],
  defaults: {},
  options: [
    // ---- Where to look
    { id: "L", g: "where", flag: "-L", label: "Follow symbolic links", type: "flag", risk: "caution",
      what: "Goes into folders that symbolic links point to, as if they were real folders. It's written before the start folder.",
      effect: "Can search far more than you expect, for example a link to a whole drive. find spots link loops and reports them." },
    { id: "maxdepth", g: "where", flag: "-maxdepth", label: "Only go this many levels deep", type: "num", risk: "safe", ph: "2", sugg: "1",
      arg: v => ["-maxdepth", v],
      what: "Limits how far down the folder tree find goes. 1 means only what's directly inside the start folder; 0 means only the start folder itself.",
      effect: "Faster and more focused. It's a global option: GNU find applies it to the whole search wherever it's written, so csCommandCoach puts it straight after the start folder." },
    { id: "mindepth", g: "where", flag: "-mindepth", label: "Skip the first levels", type: "num", risk: "safe", ph: "1", sugg: "1",
      arg: v => ["-mindepth", v],
      what: "Ignores matches above this depth. 1 skips the start folder itself.",
      effect: "Useful with -delete or -exec so the start folder itself is never acted on." },
    { id: "xdev", g: "where", flag: "-xdev", label: "Stay on this drive", type: "flag", risk: "safe",
      what: "Doesn't go into other drives, network shares or system areas mounted inside the start folder.",
      effect: "Essential when searching / or your home folder: it keeps find out of USB drives, network mounts and /proc." },
    { id: "skipdir", g: "where", flag: "-prune", label: "Skip folders named", type: "list", risk: "safe", ph: "node_modules, .git, .cache",
      what: "Leaves out every folder with one of these names, and everything inside it. Built as  \\( -name A -o -name B \\) -type d -prune -o  in front of your tests.",
      effect: "Much faster than searching inside them and throwing the results away. Because of the -o (OR), the action must be written out at the end; csCommandCoach adds -print for you." },

    // ---- What to match
    { id: "name", g: "match", flag: "-name", label: "Name matches", type: "list", risk: "info", ph: "*.jpg, *.png",
      what: "Matches the file or folder name (not the path) against a pattern: * means any characters, ? one character, [abc] one of those letters. Several names are joined with -o (OR) inside brackets.",
      effect: "Patterns are quoted so the shell can't expand *.jpg before find sees it, which is a classic mistake when typing find by hand." },
    { id: "iname", g: "match", flag: "-iname", label: "Ignore upper/lower case in names", type: "flag", risk: "safe",
      what: "Uses -iname instead of -name, so *.jpg also matches PHOTO.JPG.",
      effect: "Catches files from cameras and Windows that use capital letters." },
    { id: "type", g: "match", flag: "-type", label: "Kind of item", type: "choice", risk: "safe",
      choices: [
        { v: "", label: "Anything", what: "Files, folders and links all count." },
        { v: "f", label: "-type f — files only", what: "Only regular files." },
        { v: "d", label: "-type d — folders only", what: "Only folders (directories)." },
        { v: "l", label: "-type l — symbolic links only", what: "Only symbolic links." },
      ],
      what: "Limits matches to files, folders or links.", effect: "Without it, folders whose names match are included too." },
    { id: "empty", g: "match", flag: "-empty", label: "Empty files or folders", type: "flag", risk: "safe",
      what: "Matches files with no content and folders with nothing in them.", effect: "Combine with -type d to find empty folders." },
    { id: "path", g: "match", flag: "-path", label: "Full path matches", type: "text", risk: "info", ph: "*/Downloads/*",
      arg: v => ["-path", v],
      what: "Like -name, but checks the whole path from the start folder, so it can match folder names along the way.",
      effect: "The pattern must match the entire path, so it usually starts and ends with *." },
    { id: "user", g: "match", flag: "-user", label: "Owned by user", type: "text", risk: "safe", ph: "cameron",
      arg: v => ["-user", v], what: "Only items owned by this user.", effect: "Useful on shared computers and servers." },

    // ---- Size & age
    { id: "size", g: "time", flag: "-size", label: "Size", type: "text", risk: "info", ph: "+100M", sugg: "+100M",
      arg: v => ["-size", v],
      what: "+ means bigger than, - means smaller than, no sign means exactly. Units: c bytes, k KiB, M MiB, G GiB.",
      effect: "Trap: sizes are rounded UP to whole units first, so -size -1M only matches empty files (a 5 KB file counts as 1 MiB, which isn't less than 1). Use -size -1024k instead." },
    { id: "mtime", g: "time", flag: "-mtime", label: "Modified (days ago)", type: "text", risk: "info", ph: "-7", sugg: "-7",
      arg: v => ["-mtime", v],
      what: "Counts whole 24-hour periods since the last change, ignoring the leftover hours. -7 means within the last 7 days; +30 means more than 30 whole days ago.",
      effect: "Trap: because part-days are dropped, +1 means at least 2 days old, not just over 1 day." },
    { id: "mmin", g: "time", flag: "-mmin", label: "Modified (minutes ago)", type: "text", risk: "info", ph: "-60", sugg: "-60",
      arg: v => ["-mmin", v], what: "Like -mtime, in minutes. -60 means within the last hour.", effect: "Handy for finding what just changed." },
    { id: "newer", g: "time", flag: "-newer", label: "Changed more recently than this file", type: "text", risk: "info", ph: "/home/you/last-backup.txt",
      arg: v => ["-newer", v], what: "Matches items modified after the reference file was.", effect: "Touch a marker file after each backup, then find what's changed since." },

    // ---- Action
    { id: "act", g: "action", flag: "action", label: "What to do with each match", type: "choice", risk: "info",
      choices: [
        { v: "", label: "Print the path (default)", what: "Prints each match's path. This is what find does if no action is given." },
        { v: "-ls", label: "-ls — list with details", what: "Prints each match like ls -l: permissions, owner, size and date." },
        { v: "-print0", label: "-print0 — for xargs -0", what: "Separates results with a null character, so names with spaces are safe when piped to xargs -0." },
        { v: "-printf", label: "-printf — your own format", what: "Prints each match using the format in the Output tab (GNU find only; not on macOS)." },
        { v: "-exec;", label: "-exec … {} \\; — run a command per match", what: "Runs your command once for each match, with {} replaced by its path." },
        { v: "-exec+", label: "-exec … {} + — run a command in batches", what: "Runs your command with many matches at once, which is much faster. {} must come last." },
        { v: "-ok", label: "-ok … {} \\; — ask before each", what: "Like -exec, but asks y/n before each one. csCommandCoach can't answer for you, so copy it to a terminal." },
        { v: "-delete", label: "-delete — delete each match", what: "Deletes every match. There's no undo and no Trash." },
      ],
      what: "find does exactly one thing with each match. The action always goes last, after all the tests.",
      effect: "Trap: actions are evaluated in order like tests, so find . -delete -name '*.tmp' deletes EVERYTHING, because -delete comes before -name. csCommandCoach always puts the action last." },
    { id: "cmd", g: "action", flag: "-exec", label: "Command for -exec / -ok", type: "text", risk: "caution", ph: "ls -l {}", sugg: "ls -l {}",
      when: o => /^(-exec|-ok)/.test(o.act || ""), whenText: "Used when the action is -exec or -ok",
      arg: v => [v],
      what: "The command to run on each match. {} stands for the match's path; if you leave it out, csCommandCoach adds it at the end.",
      effect: "The command runs directly, not through a shell, so pipes (|) and > don't work inside it. Commands like rm, mv or chmod make this a destructive action." },

    // ---- Output
    { id: "fmt", g: "output", flag: "-printf", label: "Format for -printf", type: "text", risk: "safe", ph: "%p  %s bytes\\n", sugg: "%p  %s bytes\\n",
      when: o => o.act === "-printf", whenText: "Used when the action is -printf",
      arg: v => [v],
      what: "%p path, %f name, %s size in bytes, %TY-%Tm-%Td date modified, %u owner, \\n new line. Used when the action is -printf.",
      effect: "Without \\n everything prints on one line. -printf is GNU only; macOS's find doesn't have it." },
    { id: "depth", g: "output", flag: "-depth", label: "Contents before their folder", type: "flag", risk: "safe",
      what: "Lists what's inside each folder before the folder itself.", effect: "-delete turns this on automatically, so folders are emptied before they're removed." },
  ],
  presets: [
    { id: "big", name: "Big files", desc: "Files over 500 MB, with details.", set: { type: "f", size: "+500M", act: "-ls" } },
    { id: "week", name: "Changed this week", desc: "Files modified in the last 7 days.", set: { type: "f", mtime: "-7" } },
    { id: "photos", name: "All photos", desc: "JPG and PNG files, any capitalisation.", set: { type: "f", name: ["*.jpg", "*.jpeg", "*.png"], iname: true } },
    { id: "emptydirs", name: "Empty folders", desc: "Folders with nothing in them.", set: { type: "d", empty: true, mindepth: "1" } },
    { id: "oldtmp", name: "Delete old .tmp files", desc: "Deletes .tmp files over 30 days old. Deletes files!", danger: true,
      set: { type: "f", name: ["*.tmp"], mtime: "+30", act: "-delete" } },
  ],
  ready: ctx => !!ctx.f.start,
  needsText: "Choose a folder to search.",

  build(ctx) {
    const o = ctx.o, on = ctx.on;
    if (on("L")) ctx.a("-L", "mode", "L");
    ctx.pathTok(ctx.f.start, "src", "@start", "START-FOLDER");
    for (const id of ["maxdepth", "mindepth"]) if (on(id)) ctx.a(id === "maxdepth" ? "-maxdepth" : "-mindepth", "mode", id), ctx.a(String(o[id]).trim(), "mode", id, "val");
    if (on("xdev")) ctx.a("-xdev", "mode", "xdev");
    if (on("depth")) ctx.a("-depth", "output", "depth");
    const skip = o.skipdir || [];
    if (skip.length) {
      if (skip.length > 1) ctx.a("(", "mode", "@paren");
      skip.forEach((n, i) => { if (i) ctx.a("-o", "mode", "@or"); ctx.a("-name", "mode", "skipdir"); ctx.a(n, "mode", "skipdir", "val"); });
      if (skip.length > 1) ctx.a(")", "mode", "@paren");
      ctx.a("-type", "mode", "skipdir"); ctx.a("d", "mode", "skipdir", "val");
      ctx.a("-prune", "mode", "@prune"); ctx.a("-o", "mode", "@or");
    }
    const names = o.name || [], nflag = on("iname") ? "-iname" : "-name";
    if (names.length > 1) ctx.a("(", "which", "@paren");
    names.forEach((n, i) => { if (i) ctx.a("-o", "which", "@or"); ctx.a(nflag, "which", "name"); ctx.a(n, "which", "name", "val"); });
    if (names.length > 1) ctx.a(")", "which", "@paren");
    if (on("type")) ctx.a("-type", "which", "type"), ctx.a(o.type, "which", "type", "val");
    if (on("empty")) ctx.a("-empty", "which", "empty");
    for (const id of ["path", "user"]) if (on(id)) ctx.a("-" + id, "which", id), ctx.a(String(o[id]).trim(), "which", id, "val");
    for (const id of ["size", "mtime", "mmin", "newer"]) if (on(id)) ctx.a("-" + id, "details", id), ctx.a(String(o[id]).trim(), "details", id, "val");
    // the action, always last
    let act = o.act || "";
    if (ctx.dry && /^(-delete|-exec|-ok)/.test(act)) { ctx.a("-print", "output", "@dryprint", "added"); return; }
    if (act === "-exec;" || act === "-exec+" || act === "-ok") {
      const words = findSplit(o.cmd || "ls -l {}");
      if (!words.includes("{}")) words.push("{}");
      if (act === "-exec+" && words[words.length - 1] !== "{}") { words.splice(words.indexOf("{}"), 1); words.push("{}"); }
      const dangerous = DANGER_VERBS.test(words[0] || "");
      ctx.a(act === "-ok" ? "-ok" : "-exec", dangerous ? "delete" : "output", "act");
      words.forEach(w => ctx.a(w, dangerous ? "delete" : "output", "cmd", w === "{}" ? "" : "val"));
      ctx.a(act === "-exec+" ? "+" : ";", dangerous ? "delete" : "output", "@term");
    } else if (act === "-printf") {
      ctx.a("-printf", "output", "act"); ctx.a(o.fmt || "%p\\n", "output", "fmt", "val");
    } else if (act) {
      ctx.a(act, act === "-delete" ? "delete" : "output", "act");
    } else if (skip.length) {
      ctx.a("-print", "output", "@print", "added");
    }
  },

  danger(ctx) {
    const o = ctx.o, act = o.act || "";
    if (act === "-delete") return [["-delete", "Deletes every match permanently. There's no undo and no Trash.", "destroy"]];
    if ((act === "-exec;" || act === "-exec+" || act === "-ok") && DANGER_VERBS.test(findSplit(o.cmd || "")[0] || ""))
      return [["-exec " + findSplit(o.cmd)[0], "Runs " + findSplit(o.cmd)[0] + " on every match, which changes or removes files.", "destroy"]];
    return [];
  },

  summary(ctx) {
    const o = ctx.o, on = ctx.on, f = ctx.f, L = [], W = [], act = o.act || "";
    const start = f.start || "the start folder";
    const md = on("maxdepth") ? Number(o.maxdepth) : null;
    L.push(`Searches <b>${escH(start)}</b>` + (md === 0 ? " itself only." : md === 1 ? " (only what's directly inside it)." : md ? `, going at most ${md} levels down.` : " and every folder below it."));
    if ((o.skipdir || []).length) L.push("Skips folders named " + o.skipdir.map(x => `<code>${escH(x)}</code>`).join(", ") + " and everything inside them.");
    const what = { f: "files", d: "folders", l: "symbolic links" }[o.type] || "files and folders";
    const tests = [];
    if ((o.name || []).length) tests.push("named " + o.name.map(x => `<code>${escH(x)}</code>`).join(" or ") + (on("iname") ? " (any case)" : ""));
    if (on("empty")) tests.push("that are empty");
    if (on("size")) {
      const m = /^([+-]?)(\d+)([ckMGbw]?)$/.exec(String(o.size).trim());
      const unit = { c: "bytes", k: "KiB", M: "MiB", G: "GiB", b: "512-byte blocks", w: "2-byte words", "": "512-byte blocks" };
      if (m) tests.push(`${m[1] === "+" ? "bigger than" : m[1] === "-" ? "smaller than" : "exactly"} ${m[2]} ${unit[m[3]]}`);
      else W.push(["danger", `"${escH(o.size)}" isn't a size find understands. Use a number with an optional + or - and a unit, e.g. +100M or -500k.`]);
      if (m && m[1] === "-" && m[3] && m[3] !== "c") W.push(["caution", `Sizes are rounded up to whole ${unit[m[3]]} before comparing, so -size -${m[2]}${m[3]} only matches files of ${Number(m[2]) - 1 === 0 ? "0 bytes (empty files)" : "at most " + (Number(m[2]) - 1) + " " + unit[m[3]]}. For "under ${m[2]} ${unit[m[3]]}", use a smaller unit, e.g. -size -${Number(m[2]) * 1024}${m[3] === "M" ? "k" : m[3] === "G" ? "M" : "c"}.`]);
      if (m && !m[3]) W.push(["info", "No unit given, so find counts in 512-byte blocks. Add c, k, M or G."]);
    }
    if (on("mtime")) {
      const m = /^([+-]?)(\d+)$/.exec(String(o.mtime).trim());
      if (m) tests.push(m[1] === "-" ? `changed within the last ${m[2]} days` : m[1] === "+" ? `last changed at least ${Number(m[2]) + 1} days ago (more than ${m[2]} whole days)` : `last changed between ${m[2]} and ${Number(m[2]) + 1} days ago`);
      else W.push(["danger", `"${escH(o.mtime)}" isn't a number of days. Use e.g. -7, +30 or 2.`]);
    }
    if (on("mmin")) tests.push(`changed ${String(o.mmin).trim().startsWith("-") ? "within the last " + String(o.mmin).trim().slice(1) : "more than " + String(o.mmin).trim().replace("+", "")} minutes ago`);
    if (on("newer")) tests.push(`changed after <code>${escH(o.newer)}</code>`);
    if (on("path")) tests.push(`whose path matches <code>${escH(o.path)}</code>`);
    if (on("user")) tests.push(`owned by ${escH(o.user)}`);
    L.push(`Finds ${what}` + (tests.length ? " " + tests.join(", ") : "") + ".");
    const acts = { "": "Prints the path of each match.", "-ls": "Lists each match with its size, owner and date.", "-print0": "Prints matches separated by null characters, ready for xargs -0.",
      "-printf": `Prints each match using the format <code>${escH(o.fmt || "%p\\n")}</code>.`, "-delete": `<span class="bad">Deletes every match.</span>`,
      "-exec;": `Runs <code>${escH(o.cmd || "ls -l {}")}</code> once for each match.`, "-exec+": `Runs <code>${escH(o.cmd || "ls -l {}")}</code> on matches in batches.`, "-ok": `Asks before running <code>${escH(o.cmd || "ls -l {}")}</code> on each match.` };
    L.push(acts[act] || acts[""]);
    // safety
    const destructive = this.danger(ctx).length > 0;
    if (destructive && !tests.length && !(o.type)) W.push(["danger", "There are no tests, so EVERY file and folder under the start folder matches. Add a name, type, size or age first."]);
    if (destructive && looksLikeRoot(f.start)) W.push(["danger", "The start folder is the top of a drive or your home folder. A mistake here affects everything in it."]);
    if (destructive) W.push(["danger", "This changes or deletes files. Do a Dry run first: it lists the matches without acting on them."]);
    if (act === "-ok") W.push(["info", "-ok asks y/n for every match, and csCommandCoach can't answer for you. Copy the command and run it in a terminal."]);
    if (/^\/$/.test(f.start || "") && !on("xdev")) W.push(["info", "Searching / also goes into /proc, other drives and network mounts. Add -xdev to stay on the system drive."]);
    if (on("L")) W.push(["info", "-L follows links into other folders, which can make a search much bigger than expected."]);
    if (act === "-printf" && ctx.info.os === "darwin") W.push(["caution", "macOS's find doesn't have -printf (it's GNU only)."]);
    if (act === "-exec+" && o.cmd && findSplit(o.cmd).indexOf("{}") > -1 && findSplit(o.cmd).indexOf("{}") !== findSplit(o.cmd).length - 1) W.push(["info", "With -exec … +, {} has to be last, so csCommandCoach moved it to the end."]);
    W.push(["info", "Folders you aren't allowed to read show 'Permission denied' and make find finish with exit code 1. The other results are still correct."]);
    return { L, W };
  },

  explain(id, ctx) {
    const ex = {
      "@start": { flag: "START-FOLDER", label: "Where the search begins", slotColor: "var(--c-src)", what: "find looks here and in every folder below it (unless you limit the depth). You can give a full path, or . for the current folder.", effect: "The start folder itself can match too; use -mindepth 1 to leave it out." },
      "@paren": { flag: "\\( … \\)", label: "Brackets (grouping)", what: "Groups tests together, like brackets in maths. They're written \\( and \\) because a bare ( has a special meaning to the shell.", effect: "Without them, -name a -o -name b -type f would mean 'a, or (b and a file)', not '(a or b) and a file'." },
      "@or": { flag: "-o", label: "OR", what: "Matches if either side matches. Tests written one after another without -o must ALL match (AND).", effect: "OR binds more loosely than AND, which is why it usually needs brackets." },
      "@prune": { flag: "-prune", label: "Don't go inside", what: "Tells find not to look inside the folder that just matched.", effect: "Combined with -o, everything after it applies only to what wasn't pruned." },
      "@term": { flag: "\\;  or  +", label: "End of the -exec command", what: "\\; runs the command once per match. + collects many matches and runs the command fewer times.", effect: "; is written \\; so the shell passes it to find instead of treating it as the end of the line." },
      "@print": { flag: "-print", label: "Print (added)", what: "Prints the path of each match. It's normally implied, but once -prune and -o are used it has to be written out, or the skipped folders would be printed too.", effect: "Output only." },
      "@dryprint": { flag: "-print", label: "Dry run: list instead of act", what: "For the dry run, csCommandCoach swaps the action for -print, so you see exactly which items the real action would touch.", effect: "Nothing is changed." },
    };
    return ex[id];
  },

  help: info => [
    { id: "find-basics", title: "How find reads a command", html: `
      <h2>How find reads a command</h2>
      <p><code>find</code> takes a start folder, then a list of <b>tests</b> and one <b>action</b>, read left to right for every file and folder it visits:</p>
      <pre>find ~/Pictures  -type f  -name '*.jpg'  -size +5M  -ls</pre>
      <p>Tests written one after another must <i>all</i> pass (AND). <code>-o</code> means OR, and <code>\\( … \\)</code> groups tests. The brackets and <code>;</code> get a backslash so the shell passes them to find untouched. Patterns like <code>'*.jpg'</code> are quoted so the shell doesn't expand them first.</p>
      <p>Global options such as <code>-maxdepth</code> and <code>-xdev</code> affect the whole search, so they're written straight after the start folder.</p>` },
    { id: "find-traps", title: "Size & age traps", html: `
      <h2>Size and age traps</h2>
      <p><b>Sizes round up.</b> <code>-size -1M</code> only matches empty files, because a 5 KB file counts as 1 MiB, which isn't less than 1. For "under 1 MB" use <code>-size -1024k</code>. With no unit, find counts 512-byte blocks.</p>
      <p><b>Days are whole days.</b> <code>-mtime</code> drops part-days, so <code>-mtime +1</code> means at least 2 days old, <code>-mtime -7</code> means within the last 7 days, and <code>-mtime 0</code> means within the last 24 hours.</p>
      <p>We checked both against GNU find 4.9, the version in Kubuntu.</p>` },
    { id: "find-acting", title: "Acting on matches safely", html: `
      <h2>Acting on matches safely</h2>
      <ul>
        <li><b>The action goes last.</b> <code>find . -delete -name '*.tmp'</code> deletes everything, because <code>-delete</code> runs before <code>-name</code> is checked. csCommandCoach always puts the action at the end.</li>
        <li><b>Dry run first.</b> The Dry run button replaces <code>-delete</code> or <code>-exec</code> with <code>-print</code>, so you see the exact list.</li>
        <li><b><code>-exec … {} \\;</code></b> runs the command once per match; <b><code>-exec … {} +</code></b> runs it with many matches at once, which is much faster.</li>
        <li><b><code>-ok</code></b> asks before each one, which is safest, but needs a real terminal to answer.</li>
        <li><b>Names with spaces:</b> use <code>-print0</code> with <code>xargs -0</code>, or <code>-exec</code>, which handles spaces correctly.</li>
      </ul>` },
    { id: "find-prune", title: "Skipping folders (-prune)", html: `
      <h2>Skipping folders with -prune</h2>
      <pre>find ~ \\( -name node_modules -o -name .git \\) -type d -prune -o -name '*.js' -print</pre>
      <p>Read it as: "if it's a folder called node_modules or .git, don't go inside; <b>otherwise</b> (-o), if it's named *.js, print it". Because of the -o, <code>-print</code> must be written out; without it, the skipped folders would be printed too.</p>` },
    { id: "find-errors", title: "Errors & macOS", html: `
      <h2>Errors, and find on macOS</h2>
      <p>Folders you aren't allowed to read print <code>Permission denied</code>, and find finishes with exit code 1. Everything else it found is still valid. In a terminal you can hide those messages by adding <code>2&gt;/dev/null</code> to the end of the command.</p>
      <p>macOS uses BSD find, which has most of these options but not <code>-printf</code>.</p>` },
  ],
});
