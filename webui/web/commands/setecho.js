// SET & ECHO (Windows edition): variables and messages in the Command Prompt and in
// batch files, with the traps: quotes and spaces, %% in .bat/.cmd files, delayed
// expansion, .bat vs .cmd ERRORLEVEL, setx's 1024-character limit, and ECHO's escapes.
// Checked against Microsoft's set, setx and echo references (Dec 2026).
// Runs here only in "Command Prompt" form (one cmd /c line); batch-file forms are for copying.
"use strict";

const SE_TASKS = [["show", "Show variables"], ["set", "Set a variable"], ["math", "Arithmetic"], ["ask", "Ask the user"], ["cut", "Cut or replace text"], ["echo", "Print a message (ECHO)"]];
const seTask = f => (f && f.task) || "show";
const seIs = (f, ...t) => t.includes(seTask(f));
const seWhere = f => (f && f.where) || "prompt";
const seBatch = f => seWhere(f) !== "prompt";
const seName = f => ((f && f.name) || "").trim();
// In a batch file a literal % must be written %% (variable references like %NAME% stay single)
const sePct = (s, batch) => batch ? s.replace(/%/g, "%%") : s;
// ECHO: characters cmd treats specially, escaped with ^ (Microsoft's echo reference)
const seEsc = s => s.replace(/[\^&|<>]/g, m => "^" + m);

registerCommand({
  id: "setecho", name: "SET & ECHO", title: "Variables and messages, at the prompt and in batch files", os: "windows", engine: "cmd",
  mode: "line",
  runLabel: ctx => ({ show: "Show", echo: "Print" })[seTask(ctx.f)] || "Run",
  noDry: () => true,
  about: "SET creates, changes and shows environment variables: named pieces of text that commands and batch files can use as %NAME%. ECHO prints a message, or switches the echoing of commands on and off in a batch file. Both behave differently at the prompt and inside .bat and .cmd files.",
  layout: "set \"NAME=value\" · set /a \"X=1+2\" · set /p \"NAME=Question? \" · echo %NAME:~0,4% · echo Message · setx NAME \"value\"",
  groups: [
    { id: "how",   name: "How to set it",  short: "How",     slot: "mode",    when: (o, f) => seIs(f, "set") },
    { id: "keep",  name: "How long it lasts", short: "Lasts", slot: "details", when: (o, f) => seIs(f, "set") },
    { id: "msg",   name: "The message",    short: "Message", slot: "which",   when: (o, f) => seIs(f, "echo") },
    { id: "out",   name: "Where it goes",  short: "Output",  slot: "output",  when: (o, f) => seIs(f, "echo", "math") || (seIs(f, "set") && !o.setx) },
  ],
  fields: [
    { id: "task", kind: "seg", label: "What do you want to do?", choices: SE_TASKS },
    { id: "where", kind: "seg", label: "Where will this run?", choices: [["prompt", "Command Prompt"], ["bat", "In a .bat file"], ["cmd", "In a .cmd file"]] },
    { id: "name", kind: "text", dot: "dst", label: fc => seIs(fc.f, "show") ? "Variables starting with (blank = all)" : seIs(fc.f, "math") ? "Put the result in (variable name)" : "Variable name",
      ph: fc => seIs(fc.f, "cut") ? "USERNAME" : seIs(fc.f, "math") ? "TOTAL" : seIs(fc.f, "show") ? "USER" : "BACKUP_DIR", show: fc => !seIs(fc.f, "echo") },
    { id: "value", kind: "text", dot: "src", label: fc => ({ set: "Value", math: "Expression (numbers, + - * / %, parentheses)", ask: "Question to show", echo: "Message" })[seTask(fc.f)] || "Value",
      ph: fc => ({ set: "D:\\Backup\\Documents", math: "(7 + 3) * 2", ask: "Which drive? ", echo: "Backup finished: 3 files copied & checked" })[seTask(fc.f)] || "",
      show: fc => seIs(fc.f, "set", "math", "ask", "echo") },
    { id: "cut", kind: "seg", label: "Cut or replace?", choices: [["sub", "Take part of it"], ["rep", "Replace text in it"]], show: fc => seIs(fc.f, "cut") },
    { id: "start", kind: "text", dot: "src", label: "Start at (0 = first character; negative counts from the end)", ph: "0", inline: true, show: fc => seIs(fc.f, "cut") && fc.f.cut !== "rep" },
    { id: "len", kind: "text", dot: "src", label: "How many characters (blank = to the end)", ph: "4", inline: true, show: fc => seIs(fc.f, "cut") && fc.f.cut !== "rep" },
    { id: "old", kind: "text", dot: "src", label: "Replace this", ph: "C:", inline: true, show: fc => seIs(fc.f, "cut") && fc.f.cut === "rep" },
    { id: "new", kind: "text", dot: "src", label: "With this (blank = remove it)", ph: "D:", inline: true, show: fc => seIs(fc.f, "cut") && fc.f.cut === "rep" },
    { id: "file", kind: "text", dot: "dst", label: "File", ph: "C:\\Logs\\backup.log", show: fc => seIs(fc.f, "echo") && (fc.o && fc.o.redir) },
  ],
  defaults: { task: "show", where: "prompt", name: "", value: "", cut: "sub", start: "", len: "", old: "", new: "", file: "" },
  legend: [["dst", "the variable", "var(--c-dst)"], ["src", "the value", "var(--c-src)"]],
  options: [
    { id: "quote", g: "how", flag: "set \"NAME=value\"", label: "Quote the whole assignment", type: "flag", risk: "safe",
      what: "Writes set \"NAME=value\". The quotes aren't stored, and stray spaces at the end of the line can't sneak into the value.",
      effect: "Without them, set NAME=value keeps every space exactly as typed, including any after the value; quoting only the value (set NAME=\"value\") stores the quotes too." },
    { id: "setx", g: "keep", flag: "setx", label: "Keep it permanently (setx)", type: "flag", risk: "caution",
      what: "Uses setx, which saves the variable for you, for every new window.",
      effect: "It does NOT change the current window, and values longer than 1024 characters are cut off (Microsoft's setx reference)." },
    { id: "m", g: "keep", flag: "/m", label: "For everyone on this PC (/m, administrator)", type: "flag", risk: "caution", show: o => o.setx,
      what: "Saves it in the system environment instead of yours.", effect: "Needs a Command Prompt opened as administrator." },
    { id: "after", g: "out", flag: "& set NAME", label: "Show the result afterwards", type: "flag", risk: "safe", show: (o, f) => seIs(f, "set", "math") && !o.setx,
      what: "Adds & set NAME, which prints the variable after setting it.", effect: "Handy here, because each run is a new window: the variable is gone when it finishes." },
    { id: "blank", g: "msg", flag: "echo:", label: "Print an empty line instead", type: "flag", risk: "safe",
      what: "echo: prints a blank line. echo with nothing after it shows \"ECHO is on\" instead.", effect: "Microsoft's reference suggests echo: (or echo.) for this; echo: also copes with an empty %variable%." },
    { id: "esc", g: "msg", flag: "^", label: "Escape & | < > ^ in the message", type: "flag", risk: "safe",
      what: "Puts ^ before each character cmd would otherwise treat as a command: & runs a second command, | pipes, < > redirect.",
      effect: "Without it, \"copied & checked\" would try to run a command called checked." },
    { id: "redir", g: "out", flag: "> / >>", label: "Write it to a file", type: "choice", risk: "caution", show: (o, f) => seIs(f, "echo"),
      choices: [
        { v: "", label: "No, show it on screen", what: "" },
        { v: ">>", label: "Add to the end of the file (>>)", what: "Appends a line; creates the file if it's missing." },
        { v: ">", label: "Replace the file (>)", what: "Empties the file first, then writes the line." },
      ],
      what: "Sends the message into a file instead of the screen.", effect: "The redirect is written first (>>file echo …), so a number at the end of the message can't be mistaken for a handle, and no trailing space is added." },
  ],
  presets: [
    { id: "list", name: "Show my variables", desc: "set (or set NAME to filter)", fields: { task: "show", name: "", where: "prompt" }, set: {} },
    { id: "folder", name: "Set a folder path", desc: "set \"BACKUP_DIR=D:\\Backup\"", fields: { task: "set", name: "BACKUP_DIR", value: "D:\\Backup\\Documents", where: "prompt" }, set: { quote: true, setx: false, m: false, after: true } },
    { id: "perm", name: "Make it permanent", desc: "setx for new windows", fields: { task: "set", name: "BACKUP_DIR", value: "D:\\Backup\\Documents", where: "prompt" }, set: { quote: true, setx: true, m: false } },
    { id: "add", name: "Add up numbers", desc: "set /a", fields: { task: "math", name: "TOTAL", value: "(7 + 3) * 2", where: "prompt" }, set: { after: true } },
    { id: "part", name: "Part of a variable", desc: "First 3 letters of your user name", fields: { task: "cut", name: "USERNAME", cut: "sub", start: "0", len: "3", where: "prompt" }, set: {} },
    { id: "log", name: "Log a line from a batch file", desc: ">>log echo …", fields: { task: "echo", value: "Backup finished: 3 files copied & checked", file: "C:\\Logs\\backup.log", where: "bat" }, set: { esc: true, redir: ">>", blank: false } },
  ],

  ready: ctx => {
    const f = ctx.f;
    if (seBatch(f)) return false;
    if (seIs(f, "ask")) return false;
    if (seIs(f, "set", "math", "cut") && !seName(f)) return false;
    if (seIs(f, "math") && !(f.value || "").trim()) return false;
    if (seIs(f, "cut") && f.cut === "rep" && !(f.old || "")) return false;
    if (seIs(f, "echo") && ctx.o.redir && !(f.file || "").trim()) return false;
    if (seIs(f, "set") && ctx.o.m) return false;
    return true;
  },
  needsText: ctx => {
    const f = ctx.f;
    if (seBatch(f)) return `Written for a ${seWhere(f) === "bat" ? ".bat" : ".cmd"} file: copy it into your file. Run here, cmd would treat % differently.`;
    if (seIs(f, "ask")) return "SET /P waits for someone to type an answer, so copy it into a Command Prompt or a batch file.";
    if (seIs(f, "set") && ctx.o.m) return "/m needs a Command Prompt opened as administrator: copy it there.";
    if (!seName(f) && !seIs(f, "echo", "show")) return "Type the variable's name.";
    if (seIs(f, "echo") && ctx.o.redir) return "Type the file to write to.";
    return "Fill in the missing parts.";
  },

  build(ctx) {
    const f = ctx.f, o = ctx.o, t = seTask(f), b = seBatch(f), n = seName(f), v = f.value || "";
    const parts = [];  // [text, class, explain id]
    const P = (x, c, id) => parts.push([x, c, id]);
    const N = () => n ? P(n, "dst", "@name") : P("NAME", "dst missing", "@name");
    switch (t) {
      case "show": P("set", "prog", "@set"); if (n) P(n, "dst", "@prefix"); break;
      case "set":
        if (o.setx) { P("setx", "prog", "@setx"); N(); P(`"${sePct(v, b)}"`, "src", "@value"); if (o.m) P("/m", "details", "m"); break; }
        P("set", "prog", "@set");
        if (o.quote) P(`"${n || "NAME"}=${sePct(v, b)}"`, n ? "src" : "src missing", "@assign");
        else P(`${n || "NAME"}=${sePct(v, b)}`, n ? "src" : "src missing", "@assign");
        if (o.after && n) { P("&", "output", "after"); P("set", "output", "after"); P(n, "output", "after"); }
        break;
      case "math":
        P("set", "prog", "@set"); P("/a", "mode", "@a");
        P(`"${n || "NAME"}=${sePct(v.trim() || "EXPRESSION", b)}"`, n && v.trim() ? "src" : "src missing", "@expr");
        if (o.after && n) { P("&", "output", "after"); P("set", "output", "after"); P(n, "output", "after"); }
        break;
      case "ask":
        P("set", "prog", "@set"); P("/p", "mode", "@p"); P(`"${n || "NAME"}=${v || "Your answer? "}"`, n ? "src" : "src missing", "@ask");
        break;
      case "cut": {
        P("echo", "prog", "@echo");
        let ref;
        if (f.cut === "rep") ref = `%${n || "NAME"}:${f.old || "OLD"}=${f.new || ""}%`;
        else { const s = (f.start || "0").trim() || "0", l = (f.len || "").trim(); ref = `%${n || "NAME"}:~${s}${l ? "," + l : ""}%`; }
        P(ref, n ? "dst" : "dst missing", f.cut === "rep" ? "@rep" : "@sub");
        break;
      }
      case "echo": {
        if (o.redir) { const fl = (f.file || "").trim(); P(o.redir + (/\s/.test(fl) ? `"${fl}"` : fl || "FILE"), fl ? "output" : "output missing", "redir"); }
        if (o.blank) { P("echo:", "prog", "blank"); break; }
        P("echo", "prog", "@echo");
        let msg = v || "Hello";
        msg = sePct(msg, b);
        if (o.esc) msg = seEsc(msg);
        P(msg, "which", "@msg");
        break;
      }
    }
    // display tokens and the exact line cmd runs
    parts.forEach(([x, c, id]) => ctx.t(x, c, id));
    ctx.setLine(parts.map(p => p[0]).join(" "));
  },

  danger(ctx) {
    const f = ctx.f, o = ctx.o;
    if (seIs(f, "set") && o.setx && /^path$/i.test(seName(f))) return [["setx PATH", "Rewrites your saved PATH. If the value is %PATH%… it also copies the system PATH into yours, and anything over 1024 characters is cut off for good."]];
    if (seIs(f, "echo") && o.redir === ">") return [["> file", `Replaces everything in ${(f.file || "the file").trim()} with this one line.`]];
    return [];
  },

  summary(ctx) {
    const f = ctx.f, o = ctx.o, t = seTask(f), n = seName(f) || "NAME", L = [], W = [], b = seBatch(f), v = f.value || "";
    switch (t) {
      case "show":
        L.push(seName(f) ? `Lists every variable whose name starts with <b>${escH(n)}</b>, with its value. It changes nothing.` : "Lists every variable in this window, with its value. It changes nothing.");
        break;
      case "set":
        if (o.setx) {
          L.push(`Saves <b>${escH(n)}</b> = <code>${escH(v)}</code> ${o.m ? "for everyone on this PC" : "for you"}, for every <b>new</b> window.`);
          W.push(["caution", "setx doesn't change the window you run it in: open a new one to see it. Values over 1024 characters are cut off, which can lose data in an existing variable."]);
          if (/^path$/i.test(n)) W.push(["danger", "Don't use setx on PATH: <code>setx PATH \"%PATH%;C:\\Tools\"</code> copies the system PATH into your own, and can cut it off at 1024 characters. Use Settings → System → About → Advanced system settings → Environment Variables instead."]);
        } else {
          L.push(`Sets <b>${escH(n)}</b> to <code>${escH(v)}</code> for this window${b ? " or batch file" : ""}. It disappears when the window closes.`);
          if (!o.quote && /\s$/.test(v)) W.push(["caution", "The value ends with a space, and without quotes it's kept. Tick <b>Quote the whole assignment</b>."]);
          if (!o.quote && /[&|<>^]/.test(v)) W.push(["caution", "The value contains &amp; | &lt; &gt; or ^, which cmd treats as commands. Quote the whole assignment."]);
          L.push(`Use it as <code>%${escH(n)}%</code>${b ? " (single %, even in a batch file)" : ""}.`);
        }
        break;
      case "math":
        L.push(`Works out <code>${escH(v || "the expression")}</code> and puts the whole-number result in <b>${escH(n)}</b>.`);
        W.push(["info", "SET /A only does whole numbers: 7 / 2 is 3. A number starting with 0 is read as octal and 0x as hexadecimal, so 08 is an error and 010 is 8 (Microsoft's set reference)."]);
        if (b && /%/.test(v)) W.push(["info", "In a batch file the % (remainder) operator is written %%; this command already does that."]);
        break;
      case "ask":
        L.push(`Shows <i>${escH(v || "Your answer? ")}</i> and waits; whatever is typed goes into <b>${escH(n)}</b>.`);
        W.push(["info", "If someone just presses Enter, the variable keeps its old value (or stays undefined). Set it to a default first if that matters."]);
        break;
      case "cut":
        if (f.cut === "rep") L.push(`Prints <b>${escH(n)}</b> with every <code>${escH(f.old || "OLD")}</code> replaced by <code>${escH(f.new || "")}</code>${f.new ? "" : " (removed)"}. The variable itself doesn't change: assign the result with SET to keep it.`);
        else L.push(`Prints part of <b>${escH(n)}</b>: ${(f.len || "").trim() ? `${escH(f.len.trim())} characters` : "everything"} from position ${escH((f.start || "0").trim() || "0")} (0 is the first character; a negative start counts from the end).`);
        W.push(["info", "Inside a FOR loop or a ( ) block, %NAME:~…% shows the value from before the block started. Use delayed expansion: !NAME:~0,4!. See Help → Delayed expansion."]);
        break;
      case "echo":
        if (o.blank) L.push(`Prints an empty line${o.redir ? " into the file" : ""}.`);
        else L.push(`Prints <i>${escH(v || "Hello")}</i>${o.redir ? (o.redir === ">>" ? ` at the end of <code>${escH((f.file || "FILE").trim())}</code>` : ` into <code>${escH((f.file || "FILE").trim())}</code>, replacing what was there`) : ""}.`);
        if (!o.esc && /[&|<>^]/.test(v)) W.push(["caution", "The message contains &amp; | &lt; &gt; or ^. Without escaping, cmd treats them as commands. Tick <b>Escape</b>."]);
        if (b) L.push("In a batch file, start it with <code>@echo off</code> so each command isn't printed before it runs.");
        break;
    }
    if (b && seWhere(f) === "cmd" && seIs(f, "set", "math")) W.push(["info", "In a <b>.cmd</b> file, SET resets ERRORLEVEL to 0 when it succeeds; in a <b>.bat</b> file it only changes ERRORLEVEL on an error. Check ERRORLEVEL right after the command you care about."]);
    return { L, W };
  },

  explain(id) {
    return {
      "@set": { flag: "set", label: "SET", slotColor: "var(--c-dst)", what: "Creates, changes or lists environment variables.", effect: "On its own, it lists them all." },
      "@prefix": { flag: "NAME", label: "Starting with", slotColor: "var(--c-dst)", what: "Lists only the variables whose names start with this.", effect: "" },
      "@name": { flag: "NAME", label: "Variable name", slotColor: "var(--c-dst)", what: "Letters, digits and _ are safest. Names aren't case-sensitive.", effect: "" },
      "@assign": { flag: "NAME=value", label: "The assignment", slotColor: "var(--c-src)", what: "Everything after = is the value, spaces included.", effect: "NAME= with nothing after it deletes the variable." },
      "@value": { flag: "\"value\"", label: "The value", slotColor: "var(--c-src)", what: "setx takes the name and value separately, with no =.", effect: "" },
      "@setx": { flag: "setx", label: "Save permanently", slotColor: "var(--c-dst)", what: "Saves the variable for new windows (your user, or /m for everyone).", effect: "Not for the current window. Values over 1024 characters are cut off." },
      "@a": { flag: "/a", label: "Arithmetic", slotColor: "var(--c-dst)", what: "Evaluates a whole-number expression: + - * / % ( ), and more.", effect: "Variables inside it don't need %…%." },
      "@expr": { flag: "\"NAME=expression\"", label: "The sum", slotColor: "var(--c-src)", what: "Microsoft's reference: quote the expression when it uses % (remainder), && or ||.", effect: "" },
      "@p": { flag: "/p", label: "Prompt", slotColor: "var(--c-dst)", what: "Shows the question and waits for a line of input.", effect: "" },
      "@ask": { flag: "\"NAME=Question\"", label: "The question", slotColor: "var(--c-src)", what: "The text after = is shown as the question.", effect: "" },
      "@echo": { flag: "echo", label: "ECHO", slotColor: "var(--c-dst)", what: "Prints the rest of the line.", effect: "echo on / echo off switch command echoing in a batch file; echo alone shows which it is." },
      "@msg": { flag: "MESSAGE", label: "The message", slotColor: "var(--c-dst)", what: "Printed as is, after the escapes are applied.", effect: "" },
      "@sub": { flag: "%NAME:~start,length%", label: "Part of a variable", slotColor: "var(--c-dst)", what: "~0,4 is the first 4 characters; ~-4 is the last 4; ~2 is everything from the third.", effect: "From cmd's own help (set /?)." },
      "@rep": { flag: "%NAME:old=new%", label: "Replace in a variable", slotColor: "var(--c-dst)", what: "Every match of old is replaced (case doesn't matter). Leave new empty to remove old.", effect: "From cmd's own help (set /?)." },
    }[id];
  },

  powershell(ctx) {
    const f = ctx.f, o = ctx.o, n = seName(f) || "NAME", v = (f.value || "").replace(/'/g, "''");
    switch (seTask(f)) {
      case "show": return { code: seName(f) ? `Get-ChildItem Env:${n}*` : "Get-ChildItem Env:", notes: "$env:NAME reads one variable. Environment variables are shared with programs you start; PowerShell's own $variables aren't." };
      case "set": return o.setx
        ? { code: `[Environment]::SetEnvironmentVariable('${n}', '${v}', '${o.m ? "Machine" : "User"}')`, notes: `Saves it for new windows${o.m ? " for everyone (run PowerShell as administrator)" : ""}. Add $env:${n} = '${v}' to use it in this window too.` }
        : { code: `$env:${n} = '${v}'`, notes: "Lasts until this PowerShell window closes, like SET." };
      case "math": return { code: `$${n} = ${(f.value || "0").trim()}`, notes: "PowerShell does decimals: 7 / 2 is 3.5. Use [math]::Floor() for SET /A's whole numbers. % is the remainder, with no doubling." };
      case "ask": return { code: `$${n} = Read-Host '${(f.value || "Your answer?").replace(/'/g, "''").replace(/[?:]\s*$/, "")}'`, notes: "Read-Host adds \": \" after the question itself." };
      case "cut": return f.cut === "rep"
        ? { code: `$env:${n}.Replace('${(f.old || "OLD").replace(/'/g, "''")}', '${(f.new || "").replace(/'/g, "''")}')`, notes: ".Replace() matches case exactly; use -ireplace for cmd's case-insensitive replace (it takes a regular expression)." }
        : { code: `$env:${n}.Substring(${(f.start || "0").trim() || 0}${(f.len || "").trim() ? ", " + f.len.trim() : ""})`, notes: "Substring() fails if the text is shorter than asked, where cmd just stops at the end. A negative start isn't allowed: use .Substring($env:NAME.Length - 4) for the last 4." };
      case "echo": return o.redir
        ? { code: `${o.redir === ">>" ? "Add-Content" : "Set-Content"} -Path '${(f.file || "FILE").trim()}' -Value '${v}'`, notes: "No escaping needed inside single quotes." }
        : { code: `Write-Output '${o.blank ? "" : v}'`, notes: "Inside single quotes nothing is special, so & | < > ^ need no escaping." };
    }
  },

  simulate(ctx) {
    const f = ctx.f, o = ctx.o, n = seName(f) || "NAME", v = f.value || "";
    switch (seTask(f)) {
      case "show": return seName(f) ? [`${n.toUpperCase()}=C:\\Users\\Deck\\${n}`] : ["ALLUSERSPROFILE=C:\\ProgramData", "APPDATA=C:\\Users\\Deck\\AppData\\Roaming", "COMPUTERNAME=DESKTOP-1", "OS=Windows_NT", "PATH=C:\\Windows\\system32;C:\\Windows;…", "USERNAME=Deck", "USERPROFILE=C:\\Users\\Deck"];
      case "set": return o.setx ? ["", "SUCCESS: Specified value was saved.", `(open a new window to see %${n}%)`] : o.after ? [`${n}=${v}`] : ["(SET prints nothing when it works)"];
      case "math": { let r = "?"; try { const e = (f.value || "").replace(/[^0-9+\-*/%() ]/g, ""); if (e.trim()) r = String(Math.trunc(Function(`"use strict";return (${e})`)())); } catch (e) { r = "?"; } return o.after ? [`${n}=${r}`] : [r]; }
      case "ask": return [`${v || "Your answer? "}D:`, `(what was typed, "D:", is now in %${n}%)`];
      case "cut": {
        const sample = { USERNAME: "Deck", COMPUTERNAME: "DESKTOP-1", OS: "Windows_NT", USERPROFILE: "C:\\Users\\Deck" }[n.toUpperCase()] || "C:\\Users\\Deck\\Documents";
        if (f.cut === "rep") return [sample.split(new RegExp((f.old || "OLD").replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi")).join(f.new || "")];
        let s = parseInt((f.start || "0").trim() || "0", 10) || 0; const l = (f.len || "").trim(); if (s < 0) s = Math.max(0, sample.length + s);
        return [l ? sample.substr(s, parseInt(l, 10) || 0) : sample.slice(s)];
      }
      case "echo": return o.redir ? [`(nothing on screen: the line went ${o.redir === ">>" ? "to the end of" : "into"} ${(f.file || "FILE").trim()})`] : [o.blank ? "" : v || "Hello"];
    }
  },

  help: () => [
    { id: "se-basics", title: "Variables with SET", html: `
      <h2>Variables with SET</h2>
      <ul><li><code>set NAME=value</code> keeps everything after <code>=</code>, spaces included, even trailing ones you can't see. <code>set "NAME=value"</code> (quotes around the whole thing) avoids that; the quotes aren't stored.</li>
      <li><code>set NAME="value"</code> (quotes around the value only) stores the quotes as part of the value.</li>
      <li><code>set NAME</code> lists every variable starting with NAME; <code>set NAME=</code> with nothing after it deletes the variable.</li>
      <li>Special characters <code>&amp; | &lt; &gt; ^</code> need a <code>^</code> before them, or quotes (Microsoft's set reference).</li>
      <li>Use a variable as <code>%NAME%</code>. Variables last until the window (or a <code>setlocal</code> block) ends; <b>setx</b> saves them for new windows.</li></ul>
      <p><b>SET /A</b> does whole-number arithmetic. Numbers starting with <code>0</code> are octal and <code>0x</code> hexadecimal, so <code>08</code> is an error. A variable that doesn't exist counts as 0.</p>` },
    { id: "se-percent", title: "% vs %% and .bat vs .cmd", html: `
      <h2>% vs %%, and .bat vs .cmd</h2>
      <ul><li>In a batch file, a <b>literal</b> % is written <code>%%</code>: <code>set /a "R=7 %% 3"</code>, <code>echo 100%% done</code>. At the prompt it's a single %.</li>
      <li>Variable references stay single: <code>%NAME%</code>, <code>%NAME:~0,4%</code>, even in a batch file. Only FOR's loop variables double (<code>%%I</code>).</li>
      <li><b>.bat vs .cmd:</b> in a <code>.cmd</code> file, SET (and PATH, PROMPT, ASSOC, FTYPE, APPEND/DPATH) set ERRORLEVEL to 0 when they succeed. In a <code>.bat</code> file they only change it on an error, so an earlier error stays visible.</li>
      <li>Never <code>set ERRORLEVEL=…</code>: it creates a variable that hides the real error level.</li></ul>` },
    { id: "se-delayed", title: "Delayed expansion (!VAR!)", html: `
      <h2>Delayed expansion: why %VAR% shows the old value</h2>
      <p>cmd replaces <code>%VAR%</code> when it <b>reads</b> a line, and a whole <code>( … )</code> block (an IF or FOR body) is read at once. Inside the block, <code>%COUNT%</code> keeps the value it had before the block started.</p>
      <pre>@echo off
setlocal EnableDelayedExpansion
set "COUNT=0"
for %%F in (*.txt) do (
  set /a COUNT+=1
  echo !COUNT! %%F
)
endlocal</pre>
      <p><code>!COUNT!</code> is replaced when the line <b>runs</b>, so it counts up. Turn it on with <code>setlocal EnableDelayedExpansion</code> in a batch file, or <code>cmd /v:on</code> at the prompt. The catch: with it on, a <code>!</code> in your data (a file named <i>Hi!.txt</i>) gets eaten, so turn it on only where you need it.</p>` },
    { id: "se-echo", title: "ECHO traps", html: `
      <h2>ECHO traps</h2>
      <ul><li><code>@echo off</code> at the top of a batch file stops every command being printed; <code>@</code> hides just one line.</li>
      <li><code>echo</code> alone prints <i>ECHO is on</i> (or off), not a blank line. For a blank line, or a variable that might be empty, use <code>echo:</code> (Microsoft's echo reference).</li>
      <li>To print <code>&amp; | &lt; &gt;</code> put <code>^</code> before each; to print <code>^</code>, type <code>^^</code>.</li>
      <li><code>echo hi &gt; file.txt</code> writes "hi " with a trailing space; <code>echo 1&gt;file.txt</code> writes "ECHO is on." instead of 1, because <code>1&gt;</code> means "send output stream 1". Put the redirect first: <code>&gt;file.txt echo 1</code>.</li></ul>` },
    { id: "se-setx", title: "Permanent variables (setx)", html: `
      <h2>Permanent variables: setx</h2>
      <ul><li><code>setx NAME "value"</code> saves it for you; <code>/m</code> for everyone (as administrator). No <code>=</code>.</li>
      <li>It only affects <b>new</b> windows, not the one you're in.</li>
      <li>Values over 1024 characters are cut off, and the cut-off value replaces what was there (Microsoft's setx reference).</li>
      <li><b>Don't edit PATH with setx.</b> <code>%PATH%</code> is your PATH and the system PATH joined together, so writing it back copies the system part into yours and risks the 1024-character cut. Use <i>Environment Variables</i> in Windows settings, or PowerShell's <code>[Environment]::SetEnvironmentVariable</code> with care.</li></ul>` },
  ],
});
