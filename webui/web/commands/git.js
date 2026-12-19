// git (Linux edition; git itself also runs on Windows): see what changed, stage,
// commit, push & pull, branches, "undo that", tags (including moving a tag put
// on the wrong commit) and clone.
// Every command uses git -C FOLDER, so the folder is part of the command you copy.
// When csCommandCoach runs git it sets GIT_TERMINAL_PROMPT=0, GIT_EDITOR=true and
// GIT_PAGER=cat (core/git.go), so git never waits for a password, an editor or a pager.
"use strict";

const GIT_TASKS = [
  ["status", "What's changed?"], ["log", "History"], ["add", "Stage"], ["commit", "Commit"],
  ["sync", "Push & pull"], ["branch", "Branches"], ["undo", "Undo"], ["tag", "Tags"], ["clone", "Clone"],
];
const gitTask = f => (f && f.task) || "status";
const gitIs = (f, ...t) => t.includes(gitTask(f));
const gitUndo = f => (f && f.undo) || "unstage";
const gitTag = f => (f && f.tact) || "list";
const gitBr = f => (f && f.bact) || "list";
const gitRemote = o => ((o.remote || "").trim() || "origin");
const gitTrim = (f, k) => ((f[k] || "").trim());
// file names typed with spaces between them; a name containing spaces can be "quoted"
const gitFiles = f => (gitTrim(f, "files").match(/"[^"]*"|'[^']*'|\S+/g) || []).map(s => s.replace(/^["']|["']$/g, ""));

function gitRepo(ctx) {
  const r = gitTrim(ctx.f, "repo");
  ctx.a("-C", "src", "@repo");
  r ? ctx.a(r, "src", "@repo") : ctx.t("FOLDER", "src missing", "@repo");
}
const gitSub = (ctx, s, extra) => ctx.a(s, "prog", "@sub", extra);
const gitFileToks = (ctx, cls) => { const fl = gitFiles(ctx.f); ctx.a("--", "which", "@dd"); fl.forEach(x => ctx.a(x, cls || "dst", "@files")); };

registerCommand({
  id: "git", name: "git", title: "Save, share and undo work in a project", os: "linux", engine: "git", mode: "args",
  quote: shQuote,
  runLabel: ctx => ({ add: "Stage", commit: "Commit", clone: "Clone", status: "Show", log: "Show" })[gitTask(ctx.f)]
    || (gitIs(ctx.f, "sync") ? (ctx.f.way === "push" ? "Push" : "Pull") : "Run"),
  dryLabel: ctx => gitIs(ctx.f, "sync") && ctx.f.way !== "push" ? "Check (fetch --dry-run)" : gitIs(ctx.f, "clone") ? "Check access" : "Preview",
  noDry: ctx => gitIs(ctx.f, "status", "log", "branch") || (gitIs(ctx.f, "tag") && gitTag(ctx.f) === "list"),
  confirmTitle: "This changes your project's history or files",
  about: "git keeps the history of a project folder (a repository): every saved version (commit), who made it and why. It lets you go back, work on branches, and share work with a copy on GitHub or another server (a remote) by pushing and pulling.",
  layout: "git -C FOLDER status · add FILES · commit -m MESSAGE · push / pull · switch BRANCH · restore / reset / revert · tag NAME · clone URL",
  groups: [
    { id: "show",  name: "What to show",     short: "Show",   slot: "output",  when: (o, f) => gitIs(f, "status", "log") },
    { id: "stage", name: "Which changes",    short: "Files",  slot: "which",   when: (o, f) => gitIs(f, "add", "commit") },
    { id: "where", name: "Remote & branch",  short: "Remote", slot: "mode",    when: (o, f) => gitIs(f, "sync") || (gitIs(f, "tag") && ["push", "rdel"].includes(gitTag(f))) },
    { id: "how",   name: "How to pull",      short: "Pull",   slot: "details", when: (o, f) => gitIs(f, "sync") && f.way !== "push" },
    { id: "risky", name: "Risky",            short: "Risky",  slot: "delete",  when: (o, f) => gitIs(f, "sync") && f.way === "push" },
    { id: "cl",    name: "Clone options",    short: "Clone",  slot: "speed",   when: (o, f) => gitIs(f, "clone") },
  ],
  fields: [
    { id: "task", kind: "seg", label: "What do you want to do?", choices: GIT_TASKS },
    { id: "repo", kind: "path", dot: "src", label: "Your project folder (where the .git folder is)", browse: "Choose the project folder", ph: "/home/cameron/projects/csCommandCoach", show: fc => !gitIs(fc.f, "clone") },
    { id: "way", kind: "seg", label: "Which way?", choices: [["pull", "Pull (get the remote's changes)"], ["push", "Push (send my commits)"]], show: fc => gitIs(fc.f, "sync") },
    { id: "bact", kind: "seg", label: "Branches", choices: [["list", "List"], ["new", "New branch"], ["switch", "Switch to"], ["del", "Delete"]], show: fc => gitIs(fc.f, "branch") },
    { id: "bname", kind: "text", dot: "dst", label: "Branch name", ph: "fix-footer", show: fc => gitIs(fc.f, "branch") && gitBr(fc.f) !== "list" },
    { id: "undo", kind: "seg", label: "Undo what?", choices: [["unstage", "Unstage files"], ["discard", "Throw away my edits"], ["fix", "Fix the last commit"], ["uncommit", "Undo last commit (keep work)"], ["revert", "Undo a pushed commit"]], show: fc => gitIs(fc.f, "undo") },
    { id: "rev", kind: "text", dot: "dst", label: "Which commit (HEAD = the latest; or an ID from History)", ph: "HEAD", show: fc => gitIs(fc.f, "undo") && gitUndo(fc.f) === "revert" },
    { id: "tact", kind: "seg", label: "Tags", choices: [["list", "List"], ["make", "Make"], ["push", "Push"], ["del", "Delete here"], ["rdel", "Delete on the remote"]], show: fc => gitIs(fc.f, "tag") },
    { id: "tname", kind: "text", dot: "dst", label: "Tag name", ph: "v0.8.0", show: fc => gitIs(fc.f, "tag") && gitTag(fc.f) !== "list" },
    { id: "files", kind: "text", dot: "dst", label: fc => gitIs(fc.f, "add") ? "Files to stage (blank = all changes)" : gitUndo(fc.f) === "discard" ? "Files to throw away edits in (type . for everything)" : "Files to unstage (blank = all)",
      ph: "README.md core/app.go", show: fc => gitIs(fc.f, "add") || (gitIs(fc.f, "undo") && ["unstage", "discard"].includes(gitUndo(fc.f))) },
    { id: "msg", kind: "text", dot: "dst", label: "Commit message (what and why)", ph: "Fix the footer on narrow windows", show: fc => gitIs(fc.f, "commit") },
    { id: "amsg", kind: "text", dot: "dst", label: "New message (blank = keep the old one)", ph: "Fix the footer on narrow windows", show: fc => gitIs(fc.f, "undo") && gitUndo(fc.f) === "fix" },
    { id: "tmsg", kind: "text", dot: "dst", label: "Tag message (optional; makes an annotated tag)", ph: "Release 0.8.0", show: fc => gitIs(fc.f, "tag") && gitTag(fc.f) === "make" },
    { id: "url", kind: "text", dot: "dst", label: "Repository address", ph: "https://github.com/cameronstevenstech-bc/csCommandCoach.git", show: fc => gitIs(fc.f, "clone") },
    { id: "parent", kind: "path", dot: "src", label: "Put it inside this folder", browse: "Choose where the copy goes", ph: "/home/cameron/projects", show: fc => gitIs(fc.f, "clone") },
    { id: "cname", kind: "text", dot: "src", label: "New folder's name (blank = the repository's name)", ph: "csCommandCoach", inline: true, show: fc => gitIs(fc.f, "clone") },
  ],
  defaults: { task: "status", repo: "", way: "pull", bact: "list", bname: "", undo: "unstage", rev: "", tact: "list", tname: "", files: "", msg: "", amsg: "", tmsg: "", url: "", parent: "", cname: "" },
  legend: [["src", "your folder", "var(--c-src)"], ["dst", "what it works on", "var(--c-dst)"]],
  options: [
    { id: "short", g: "show", flag: "-s -b", label: "Short list (one line per file)", type: "flag", risk: "safe", show: (o, f) => gitIs(f, "status"),
      what: "One line per file, with a two-letter code (M modified, A added, D deleted, ?? not tracked), plus the branch line.",
      effect: "The left letter is what's staged for the next commit, the right letter what isn't yet." },
    { id: "oneline", g: "show", flag: "--oneline", label: "One line per commit", type: "flag", risk: "safe", show: (o, f) => gitIs(f, "log"),
      what: "Each commit as its short ID and first line of message.", effect: "The short ID is what Undo and Tags ask for." },
    { id: "graph", g: "show", flag: "--graph", label: "Draw the branches", type: "flag", risk: "safe", show: (o, f) => gitIs(f, "log"),
      what: "Draws lines showing where branches split and merge.", effect: "Most useful with --all and --oneline." },
    { id: "all", g: "show", flag: "--all", label: "All branches (and tags)", type: "flag", risk: "safe", show: (o, f) => gitIs(f, "log"),
      what: "Shows every branch and tag, not just the one you're on.", effect: "Also shows the remote branches as git last saw them (origin/main)." },
    { id: "stat", g: "show", flag: "--stat", label: "Which files each commit changed", type: "flag", risk: "safe", show: (o, f) => gitIs(f, "log"),
      what: "Lists the files each commit touched, with a count of lines added and removed.", effect: "" },
    { id: "count", g: "show", flag: "-n", label: "How many commits", type: "text", risk: "info", ph: "20", sugg: "20", arg: v => [v], show: (o, f) => gitIs(f, "log"),
      what: "Only the newest N commits.", effect: "Run here, git prints everything at once (no pager), so a limit keeps the output short." },

    { id: "upd", g: "stage", flag: "-u", label: "Only files git already tracks", type: "flag", risk: "safe", show: (o, f) => gitIs(f, "add"),
      what: "Stages changes and deletions of files already in the project, but not new files.", effect: "Without it (and with no files named), csCommandCoach writes -A: everything, new files included." },
    { id: "ca", g: "stage", flag: "-a", label: "Include every changed file (skip staging)", type: "flag", risk: "info", show: (o, f) => gitIs(f, "commit"),
      what: "Stages every modified or deleted tracked file, then commits.", effect: "New files are NOT included: stage those first (Stage)." },

    { id: "remote", g: "where", flag: "REMOTE", label: "Remote name", type: "text", risk: "info", ph: "origin", sugg: "origin", arg: v => [v],
      what: "Which copy to talk to. A clone calls the place it came from 'origin'.", effect: "Leave it blank for origin." },
    { id: "branch", g: "where", flag: "BRANCH", label: "Branch (blank = the one you're on)", type: "text", risk: "info", ph: "main", sugg: "main", arg: v => [v], show: (o, f) => gitIs(f, "sync"),
      what: "Which branch to send or get.", effect: "Needed the first time you push a new branch, together with -u." },
    { id: "pu", g: "where", flag: "-u", label: "Remember this as the branch's remote (first push)", type: "flag", risk: "safe", show: (o, f) => gitIs(f, "sync") && f.way === "push",
      what: "Links your branch to the remote branch, so later a plain git push or git pull knows where to go.", effect: "Only needed once per new branch." },
    { id: "ptags", g: "where", flag: "--follow-tags", label: "Also send tags on these commits", type: "flag", risk: "safe", show: (o, f) => gitIs(f, "sync") && f.way === "push",
      what: "Pushes annotated tags that point at the commits being pushed.", effect: "Plain (lightweight) tags still need Tags → Push." },

    { id: "pull", g: "how", flag: "--ff-only / --rebase / --no-rebase", label: "If both sides have new commits", type: "choice", risk: "info",
      choices: [
        { v: "", label: "Use my settings (git asks if none are set)", what: "Recent git versions stop and ask you to choose when both sides have new commits and no pull.rebase setting exists." },
        { v: "--ff-only", label: "Only if mine has nothing new (--ff-only)", what: "Moves your branch forward to the remote's. If you have commits the remote lacks, it stops instead of mixing them." },
        { v: "--rebase", label: "Put my commits on top (--rebase)", what: "Replays your new local commits after the remote's: a straight-line history." },
        { v: "--no-rebase", label: "Join them with a merge commit (--no-rebase)", what: "Keeps both lines of history and adds a merge commit." },
      ],
      what: "What pull does when your branch and the remote's have both moved on.", effect: "--ff-only is the safe choice: it never changes your commits, and tells you when there's something to sort out." },

    { id: "lease", g: "risky", flag: "--force-with-lease", label: "Replace the remote's history (careful force push)", type: "flag", risk: "danger",
      what: "Overwrites the branch on the remote with yours, but only if it's still where you last saw it.",
      effect: "Only for your own branch after changing commits you already pushed (Fix the last commit, rebase). Never on a shared main. Plain --force isn't offered: it overwrites whatever is there." },

    { id: "depth", g: "cl", flag: "--depth 1", label: "Latest version only (no history)", type: "flag", risk: "info",
      what: "Downloads only the newest commit: much faster for big projects.", effect: "Fine for building or reading; for real work on the project, clone it in full." },
  ],
  presets: [
    { id: "st", name: "What's changed?", desc: "git status", fields: { task: "status" }, set: { short: false } },
    { id: "hist", name: "Recent history", desc: "The last 20 commits, one line each, with branches.", fields: { task: "log" }, set: { oneline: true, graph: true, all: true, count: "20" } },
    { id: "save", name: "Stage all and commit", desc: "Stage everything, then Commit with a message.", fields: { task: "add", files: "" }, set: { upd: false } },
    { id: "pull", name: "Get the latest (safe pull)", desc: "git pull --ff-only", fields: { task: "sync", way: "pull" }, set: { pull: "--ff-only" } },
    { id: "push", name: "Send my commits", desc: "git push", fields: { task: "sync", way: "push" }, set: { lease: false } },
    { id: "uncommit", name: "Undo my last commit", desc: "Keeps the changes, so you can fix and commit again.", fields: { task: "undo", undo: "uncommit" }, set: {} },
    { id: "tag", name: "Tag a release", desc: "Pull first, then make the tag and push it.", fields: { task: "tag", tact: "make" }, set: {} },
  ],

  ready: ctx => {
    const f = ctx.f, t = gitTask(f);
    if (t === "clone") return !!gitTrim(f, "url") && !!gitTrim(f, "parent");
    if (!gitTrim(f, "repo")) return false;
    if (t === "commit") return !!gitTrim(f, "msg");
    if (t === "branch") return gitBr(f) === "list" || !!gitTrim(f, "bname");
    if (t === "tag") return gitTag(f) === "list" || !!gitTrim(f, "tname");
    if (t === "undo" && gitUndo(f) === "discard") return gitFiles(f).length > 0;
    return true;
  },
  dryReady: ctx => ctx.cmd.ready(ctx),
  needsText: ctx => {
    const f = ctx.f, t = gitTask(f);
    if (t === "clone") return !gitTrim(f, "url") ? "Paste the repository's address (from its Code button on GitHub)." : "Choose the folder to put the copy in.";
    if (!gitTrim(f, "repo")) return "Choose your project folder.";
    if (t === "commit") return "Write a commit message: what changed, and why.";
    if (t === "branch") return "Type the branch name.";
    if (t === "tag") return "Type the tag name, e.g. v0.8.0.";
    if (t === "undo") return "Name the files whose edits you want to throw away (or . for all of them).";
    return "";
  },

  build(ctx) {
    const f = ctx.f, o = ctx.o, t = gitTask(f), dry = ctx.dry;
    if (t === "clone") {
      const url = gitTrim(f, "url"), parent = gitTrim(f, "parent").replace(/\/+$/, "");
      if (dry) { gitSub(ctx, "ls-remote", "added"); ctx.a("--heads", "output", "@heads", "added"); ctx.pathTok(url, "dst", "@url", "URL"); return; }
      gitSub(ctx, "clone");
      if (o.depth) ctx.a("--depth", "speed", "depth"), ctx.a("1", "speed", "depth");
      ctx.pathTok(url, "dst", "@url", "URL");
      const name = gitTrim(f, "cname") || (url.replace(/\.git\/?$/, "").split(/[/:]/).pop() || "");
      ctx.pathTok(parent && name ? parent + "/" + name : "", "src", "@into", "FOLDER");
      return;
    }
    gitRepo(ctx);
    switch (t) {
      case "status":
        gitSub(ctx, "status");
        if (o.short) ctx.a("-s", "output", "short"), ctx.a("-b", "output", "short");
        return;
      case "log":
        gitSub(ctx, "log");
        if (o.oneline) ctx.a("--oneline", "output", "oneline");
        if (o.graph) ctx.a("--graph", "output", "graph");
        if (o.all) ctx.a("--all", "output", "all");
        if (o.stat) ctx.a("--stat", "output", "stat");
        if ((o.count || "").trim()) ctx.a("-n", "output", "count"), ctx.a(o.count.trim(), "output", "count");
        return;
      case "add": {
        gitSub(ctx, "add");
        if (dry) ctx.a("-n", "mode", "@n", "added");
        const fl = gitFiles(f);
        if (!fl.length) ctx.a(o.upd ? "-u" : "-A", "which", o.upd ? "upd" : "@A");
        else { if (o.upd) ctx.a("-u", "which", "upd"); gitFileToks(ctx); }
        return;
      }
      case "commit":
        gitSub(ctx, "commit");
        if (dry) ctx.a("--dry-run", "mode", "@n", "added");
        if (o.ca) ctx.a("-a", "which", "ca");
        ctx.a("-m", "dst", "@msg"); ctx.pathTok(gitTrim(f, "msg"), "dst", "@msg", "MESSAGE");
        return;
      case "sync": {
        const br = (o.branch || "").trim();
        if (f.way === "push") {
          gitSub(ctx, "push");
          if (dry) ctx.a("--dry-run", "mode", "@n", "added");
          if (o.pu) ctx.a("-u", "mode", "pu");
          if (o.ptags) ctx.a("--follow-tags", "mode", "ptags");
          if (o.lease) ctx.a("--force-with-lease", "delete", "lease");
          if (br || o.pu || (o.remote || "").trim()) ctx.a(gitRemote(o), "dst", "remote");
          if (br) ctx.a(br, "dst", "branch"); else if (o.pu) ctx.a("HEAD", "dst", "@head");
          return;
        }
        if (dry) { gitSub(ctx, "fetch", "added"); ctx.a("--dry-run", "mode", "@n", "added"); ctx.a(gitRemote(o), "dst", "remote"); return; }
        gitSub(ctx, "pull");
        if (o.pull) ctx.a(o.pull, "details", "pull");
        if (br || (o.remote || "").trim()) ctx.a(gitRemote(o), "dst", "remote");
        if (br) ctx.a(br, "dst", "branch");
        return;
      }
      case "branch": {
        const b = gitTrim(f, "bname"), act = gitBr(f);
        if (act === "list") { gitSub(ctx, "branch"); ctx.a("-a", "output", "@ba"); ctx.a("-vv", "output", "@bv"); return; }
        if (act === "del") { gitSub(ctx, "branch"); ctx.a("-d", "mode", "@bd"); }
        else { gitSub(ctx, "switch"); if (act === "new") ctx.a("-c", "mode", "@bc"); }
        ctx.pathTok(b, "dst", "@bname", "BRANCH");
        return;
      }
      case "undo": {
        const u = gitUndo(f);
        if (u === "unstage" || u === "discard") {
          if (dry) {
            gitSub(ctx, "diff", "added");
            if (u === "unstage") ctx.a("--cached", "mode", "@cached", "added");
            ctx.a("--stat", "output", "@dstat", "added");
            if (gitFiles(f).length) gitFileToks(ctx);
            return;
          }
          gitSub(ctx, "restore");
          if (u === "unstage") ctx.a("--staged", "mode", "@staged");
          if (gitFiles(f).length) gitFileToks(ctx); else if (u === "unstage") ctx.a(".", "dst", "@files"); else ctx.t("FILES", "dst missing", "@files");
          return;
        }
        if (u === "revert") {
          const r = gitTrim(f, "rev") || "HEAD";
          if (dry) { gitSub(ctx, "show", "added"); ctx.a("--stat", "output", "@dstat", "added"); ctx.a(r, "dst", "@rev"); return; }
          gitSub(ctx, "revert"); ctx.a("--no-edit", "details", "@noedit"); ctx.a(r, "dst", "@rev");
          return;
        }
        if (dry) { gitSub(ctx, "log", "added"); ctx.a("-1", "output", "@one", "added"); ctx.a("--stat", "output", "@dstat", "added"); return; }
        if (u === "uncommit") { gitSub(ctx, "reset"); ctx.a("--soft", "mode", "@soft"); ctx.a("HEAD~1", "dst", "@head1"); ctx.toks[ctx.toks.length - 1].text = "HEAD~1"; return; }
        gitSub(ctx, "commit"); ctx.a("--amend", "mode", "@amend");
        gitTrim(f, "amsg") ? (ctx.a("-m", "dst", "@msg"), ctx.a(gitTrim(f, "amsg"), "dst", "@msg")) : ctx.a("--no-edit", "details", "@noedit");
        return;
      }
      case "tag": {
        const n = gitTrim(f, "tname"), act = gitTag(f), r = gitRemote(o);
        const name = () => ctx.pathTok(n, "dst", "@tname", "TAG");
        if (act === "list") { gitSub(ctx, "tag"); ctx.a("-l", "output", "@tl"); ctx.a("-n1", "output", "@tl"); return; }
        if (act === "make") {
          if (dry) { gitSub(ctx, "log", "added"); ctx.a("-1", "output", "@one", "added"); ctx.a("--oneline", "output", "@one", "added"); return; }
          gitSub(ctx, "tag");
          if (gitTrim(f, "tmsg")) { ctx.a("-a", "mode", "@ta"); name(); ctx.a("-m", "dst", "@msg"); ctx.a(gitTrim(f, "tmsg"), "dst", "@msg"); }
          else name();
          return;
        }
        if (act === "push") { gitSub(ctx, "push"); if (dry) ctx.a("--dry-run", "mode", "@n", "added"); ctx.a(r, "dst", "remote"); name(); return; }
        if (act === "del") {
          if (dry) { gitSub(ctx, "show", "added"); ctx.a("--no-patch", "output", "@np", "added"); name(); return; }
          gitSub(ctx, "tag"); ctx.a("-d", "delete", "@td"); name(); return;
        }
        // delete on the remote: push "nothing" to refs/tags/NAME
        if (dry) { gitSub(ctx, "ls-remote", "added"); ctx.a("--tags", "output", "@lt", "added"); ctx.a(r, "dst", "remote"); if (n) ctx.a("refs/tags/" + n, "dst", "@tname"); return; }
        gitSub(ctx, "push"); ctx.a(r, "dst", "remote");
        n ? ctx.a(":refs/tags/" + n, "delete", "@rdel") : ctx.t(":refs/tags/TAG", "delete missing", "@rdel");
        return;
      }
    }
  },

  danger(ctx) {
    const f = ctx.f, o = ctx.o, t = gitTask(f), D = [];
    if (t === "undo" && gitUndo(f) === "discard") D.push(["throw away edits", `Your unsaved edits in ${escH(gitTrim(f, "files") || "these files")} are deleted. git never saved them, so there is no undo.`]);
    if (t === "undo" && gitUndo(f) === "fix") D.push(["rewrite a commit", "Replaces your last commit with a new one. If you already pushed it, pushing again is refused unless you force it, which rewrites history others may have."]);
    if (t === "sync" && f.way === "push" && o.lease) D.push(["force push", "Replaces the branch's history on the remote with yours. Commits only the remote has are dropped from it."]);
    if (t === "tag" && gitTag(f) === "rdel") D.push(["delete a published tag", `Removes the tag ${escH(gitTrim(f, "tname"))} from ${escH(gitRemote(o))}. Anyone who already fetched it keeps their copy.`]);
    return D;
  },

  summary(ctx) {
    const f = ctx.f, o = ctx.o, t = gitTask(f), L = [], W = [];
    const repo = gitTrim(f, "repo") || "your project folder", fl = gitFiles(f), r = gitRemote(o);
    switch (t) {
      case "status":
        L.push(`Shows what has changed in <code>${escH(repo)}</code> since the last commit: which branch you're on, files <b>staged</b> (ready for the next commit), files changed but not staged, and new files git isn't tracking yet. It changes nothing.`);
        L.push("It also says whether you're ahead of or behind the remote, <i>as of the last time git checked</i>: Push &amp; pull → Check updates that.");
        break;
      case "log":
        L.push("Lists the commits, newest first. It changes nothing.");
        L.push("Each commit has an ID (a long hex number; the first 7 characters are enough). Undo and Tags take these IDs.");
        break;
      case "add":
        L.push(fl.length ? `Stages <code>${escH(fl.join(" "))}</code>: their current content goes into the next commit.` : o.upd ? "Stages every change to files git already tracks (edits and deletions), but not new files." : "Stages <b>everything</b>: edits, deletions and new files anywhere in the project.");
        L.push("Staging doesn't save anything to history yet: <b>Commit</b> does. Dry run lists what would be staged.");
        if (!fl.length && !o.upd) W.push(["caution", "Everything includes files you may not want in the project, such as passwords, build output or big downloads. Check with the dry run, and list unwanted files in a <code>.gitignore</code> file."]);
        break;
      case "commit":
        L.push(`Saves the staged changes as a new commit, with the message <i>${escH(gitTrim(f, "msg") || "MESSAGE")}</i>.${o.ca ? " With -a it first stages every changed tracked file (not new ones)." : ""}`);
        L.push("It's saved on this computer only. <b>Push</b> sends it to the remote.");
        L.push("If nothing is staged, git says <i>nothing to commit</i> and finishes with code 1. Nothing is wrong: stage something first.");
        break;
      case "sync":
        if (f.way === "push") {
          L.push(`Sends your new commits on ${(o.branch || "").trim() ? `<b>${escH(o.branch.trim())}</b>` : "this branch"} to <b>${escH(r)}</b>. The dry run shows what would be sent.`);
          W.push(["info", "<b>rejected (fetch first)</b> means the remote has commits you don't have. Don't force it: <b>pull</b> first (that's how their work and yours get combined), then push again."]);
          if (o.lease) W.push(["danger", "--force-with-lease replaces the remote's history. It refuses if someone pushed since you last fetched, but if git fetched since (some editors do it in the background), it can still overwrite their work."]);
        } else {
          L.push(`Gets new commits from <b>${escH(r)}</b> and brings your branch up to date. <b>Check</b> (fetch --dry-run) shows what's new without changing anything.`);
          L.push(o.pull === "--ff-only" ? "With --ff-only it only moves forward; if you also have new commits, it stops and says so, and nothing changes." : o.pull === "--rebase" ? "With --rebase, your new commits are replayed on top of the remote's. If both changed the same lines, git stops and asks you to sort it out." : o.pull === "--no-rebase" ? "If both sides have new commits, git joins them with a merge commit." : "If both sides have new commits and you haven't set pull.rebase, git stops and asks you to choose: pick an option on the Pull tab.");
          W.push(["info", "Pull before you tag or push: the tag goes on the commit you're on, and a push is refused if the remote has moved on."]);
        }
        W.push(["info", "csCommandCoach can't type passwords. Pushing to GitHub over https needs a saved sign-in (a credential helper or token) or an ssh key; without one, git stops with an authentication error here. Copy the command into a terminal to sign in."]);
        break;
      case "branch": {
        const b = gitTrim(f, "bname") || "BRANCH", act = gitBr(f);
        if (act === "list") L.push("Lists the branches: * marks the one you're on, and [origin/…] shows its remote branch and whether you're ahead or behind.");
        if (act === "new") L.push(`Makes a new branch <b>${escH(b)}</b> starting from where you are, and switches to it. Your uncommitted changes come with you.`);
        if (act === "switch") L.push(`Switches to the branch <b>${escH(b)}</b>. If your uncommitted changes would be overwritten, git refuses and nothing changes: commit them first.`);
        if (act === "del") L.push(`Deletes the branch <b>${escH(b)}</b> here. With -d git refuses if its commits aren't merged anywhere yet, so no work is lost.`);
        break;
      }
      case "undo":
        switch (gitUndo(f)) {
          case "unstage": L.push(`Takes ${fl.length ? `<code>${escH(fl.join(" "))}</code>` : "everything"} out of the next commit. Your edits stay in the files.`); break;
          case "discard": L.push(`Puts <code>${escH(fl.join(" ") || "FILES")}</code> back to how they were at the last commit (or as staged). Edits you haven't committed or staged are <b>gone</b>.`); L.push("The dry run lists the files and how many lines would be lost."); break;
          case "fix": L.push(gitTrim(f, "amsg") ? "Replaces the last commit with one that has the new message, and includes anything you've staged since." : "Adds what you've staged to the last commit, keeping its message (for a forgotten file)."); W.push(["caution", "Only for a commit you haven't pushed. For a pushed one, use <b>Undo a pushed commit</b>."]); break;
          case "uncommit": L.push("Removes the last commit from history but keeps its changes, staged, in your files. Fix them and commit again."); W.push(["caution", "Only for a commit you haven't pushed. Once it's on the remote, others may have it: use <b>Undo a pushed commit</b>."]); break;
          case "revert": L.push(`Adds a <b>new</b> commit that reverses <code>${escH(gitTrim(f, "rev") || "HEAD")}</code>. History isn't rewritten, so it's the safe way to undo something already pushed. Push afterwards.`); break;
        }
        break;
      case "tag": {
        const n = gitTrim(f, "tname") || "TAG";
        switch (gitTag(f)) {
          case "list": L.push("Lists the tags, with the first line of each tag's message."); break;
          case "make":
            L.push(`Puts the tag <b>${escH(n)}</b> on the commit you're on now${gitTrim(f, "tmsg") ? ", as an annotated tag with a message" : ""}. The preview shows which commit that is.`);
            W.push(["caution", "<b>Pull first.</b> If you tag before pulling, the tag lands on an older commit. To move a misplaced tag, see Help → Moving a tag."]);
            L.push("A tag stays on this computer until you <b>Push</b> it.");
            break;
          case "push": L.push(`Sends the tag <b>${escH(n)}</b> to <b>${escH(r)}</b>. On GitHub, a pushed version tag is often what starts a release.`); break;
          case "del": L.push(`Deletes the tag <b>${escH(n)}</b> on this computer only. The commit isn't touched.`); break;
          case "rdel": L.push(`Deletes the tag <b>${escH(n)}</b> on <b>${escH(r)}</b> by pushing "nothing" to it (the colon form). Your local tag isn't touched.`); break;
        }
        break;
      }
      case "clone":
        L.push(`Downloads a full copy of the repository into a new folder${gitTrim(f, "parent") ? ` inside <code>${escH(gitTrim(f, "parent"))}</code>` : ""}, with its history, and sets it up so you can pull and push. <b>Check access</b> (ls-remote) makes sure the address works first.`);
        if (o.depth) W.push(["info", "With --depth 1 there's no history, so History and Undo have little to work with."]);
        break;
    }
    if (t !== "clone" && gitTrim(f, "repo") && !/^(\/|~)/.test(gitTrim(f, "repo"))) W.push(["caution", "Use the project folder's full path (starting with /)."]);
    return { L, W };
  },

  explain(id, ctx) {
    return {
      "@repo": { flag: "-C FOLDER", label: "Run in this folder", slotColor: "var(--c-src)", what: "git works on the repository in FOLDER, as if you had cd'd into it first.", effect: "Keeps the folder in the command you copy. Any folder inside the project works too." },
      "@sub": { flag: "SUBCOMMAND", label: "What git does", slotColor: "var(--c-dst)", what: "git is a family of commands: status, add, commit, push…", effect: "Options go after the subcommand." },
      "@dd": { flag: "--", label: "End of options", slotColor: "var(--c-dst)", what: "Everything after -- is a file name, even if it starts with - or looks like a branch name.", effect: "" },
      "@files": { flag: "FILES", label: "These files", slotColor: "var(--c-dst)", what: "File names, relative to the project folder. A folder name means everything in it.", effect: "" },
      "@A": { flag: "-A", label: "All changes", slotColor: "var(--c-dst)", what: "Stages every change in the whole project: edits, new files and deletions.", effect: "" },
      "@n": { flag: "-n / --dry-run", label: "Preview only", slotColor: "var(--c-dst)", what: "Shows what would happen, changing nothing.", effect: "Added by Dry run." },
      "@msg": { flag: "-m MESSAGE", label: "The message", slotColor: "var(--c-dst)", what: "Says what changed and why. The first line is the summary shown in History.", effect: "Without -m, git opens an editor for it." },
      "@head": { flag: "HEAD", label: "This branch", slotColor: "var(--c-dst)", what: "Pushes the branch you're on, under the same name.", effect: "" },
      "@ba": { flag: "-a", label: "All branches", slotColor: "var(--c-dst)", what: "Includes the remote branches (remotes/origin/…).", effect: "" },
      "@bv": { flag: "-vv", label: "Details", slotColor: "var(--c-dst)", what: "Shows each branch's latest commit and its remote branch, with ahead/behind counts.", effect: "" },
      "@bc": { flag: "-c", label: "Create", slotColor: "var(--c-dst)", what: "Makes the branch, then switches to it.", effect: "" },
      "@bd": { flag: "-d", label: "Delete (safely)", slotColor: "var(--c-dst)", what: "Refuses to delete a branch whose work isn't merged.", effect: "-D deletes anyway. It isn't offered here." },
      "@bname": { flag: "BRANCH", label: "Branch name", slotColor: "var(--c-dst)", what: "Short, no spaces: fix-footer, new-command.", effect: "" },
      "@staged": { flag: "--staged", label: "From the staging area", slotColor: "var(--c-dst)", what: "Unstages instead of touching your files.", effect: "" },
      "@cached": { flag: "--cached", label: "What's staged", slotColor: "var(--c-dst)", what: "Compares the staged content with the last commit.", effect: "" },
      "@dstat": { flag: "--stat", label: "Summary", slotColor: "var(--c-dst)", what: "File names with counts of lines added and removed.", effect: "" },
      "@one": { flag: "-1", label: "Latest commit", slotColor: "var(--c-dst)", what: "Shows just the commit you're on.", effect: "" },
      "@soft": { flag: "--soft", label: "Keep the changes", slotColor: "var(--c-dst)", what: "Moves the branch back but leaves every change staged.", effect: "--hard would throw the changes away; it isn't offered here." },
      "@head1": { flag: "HEAD~1", label: "One commit back", slotColor: "var(--c-dst)", what: "The commit before the latest.", effect: "" },
      "@amend": { flag: "--amend", label: "Replace the last commit", slotColor: "var(--c-dst)", what: "Makes a new commit in place of the last one.", effect: "" },
      "@noedit": { flag: "--no-edit", label: "Keep the message", slotColor: "var(--c-dst)", what: "Uses the existing or suggested message without opening an editor.", effect: "" },
      "@rev": { flag: "COMMIT", label: "Which commit", slotColor: "var(--c-dst)", what: "HEAD is the latest; otherwise an ID from History.", effect: "" },
      "@tl": { flag: "-l -n1", label: "List with messages", slotColor: "var(--c-dst)", what: "Lists tags with the first line of their message.", effect: "" },
      "@ta": { flag: "-a", label: "Annotated tag", slotColor: "var(--c-dst)", what: "Stores who made the tag, when, and a message. Recommended for releases.", effect: "" },
      "@tname": { flag: "TAG", label: "Tag name", slotColor: "var(--c-dst)", what: "Usually a version: v0.8.0.", effect: "" },
      "@td": { flag: "-d", label: "Delete tag", slotColor: "var(--c-delete)", what: "Removes the tag here.", effect: "" },
      "@np": { flag: "--no-patch", label: "No changes listing", slotColor: "var(--c-dst)", what: "Shows the tag and its commit without the changes.", effect: "" },
      "@lt": { flag: "--tags", label: "Remote tags", slotColor: "var(--c-dst)", what: "Asks the remote which tags it has.", effect: "" },
      "@rdel": { flag: ":refs/tags/TAG", label: "Delete it there", slotColor: "var(--c-delete)", what: "Pushing nothing (the empty name before the colon) to the tag deletes it on the remote.", effect: "" },
      "@url": { flag: "URL", label: "Repository address", slotColor: "var(--c-dst)", what: "https://… (asks for a sign-in to push) or git@github.com:… (uses your ssh key).", effect: "" },
      "@into": { flag: "FOLDER", label: "New folder", slotColor: "var(--c-src)", what: "Where the copy goes. git creates it; it must not exist yet, or must be empty.", effect: "" },
      "@heads": { flag: "--heads", label: "Branches only", slotColor: "var(--c-dst)", what: "Lists the remote's branches, which proves the address and your access work.", effect: "" },
    }[id];
  },

  alt: () => null,

  // sample output for simulation mode (example names, not the user's)
  simulate(ctx) {
    const f = ctx.f, o = ctx.o, t = gitTask(f), n = gitTrim(f, "tname") || "v1.0.0", b = gitTrim(f, "bname") || "fix-footer";
    switch (t) {
      case "status": return o.short ? ["## main...origin/main [ahead 1]", " M README.md", "A  docs/guide.md", "?? notes.txt"]
        : ["On branch main", "Your branch is ahead of 'origin/main' by 1 commit.", "", "Changes to be committed:", "\tnew file:   docs/guide.md", "", "Changes not staged for commit:", "\tmodified:   README.md", "", "Untracked files:", "\tnotes.txt"];
      case "log": return ["* 3f9c2a1 (HEAD -> main) Fix the footer on narrow windows", "* 8b41d07 (origin/main) Add the guide", "| * 52e0b9c (fix-footer) Try a smaller font", "|/", "* 1c7a3f4 (tag: v1.0.0) First release"];
      case "add": return ctx.dry ? ["add 'README.md'", "add 'docs/guide.md'", "add 'notes.txt'"] : ["(git add prints nothing when it works; What's changed? now lists these as staged)"];
      case "commit": return [`[main 3f9c2a1] ${gitTrim(f, "msg") || "Your message"}`, " 2 files changed, 14 insertions(+), 3 deletions(-)"];
      case "sync": return f.way === "push" ? ["To github.com:you/project.git", "   8b41d07..3f9c2a1  main -> main"]
        : ["From github.com:you/project", "   8b41d07..9d2e6f0  main       -> origin/main", "Updating 8b41d07..9d2e6f0", "Fast-forward", " README.md | 4 ++--", " 1 file changed, 2 insertions(+), 2 deletions(-)"];
      case "branch": return ({ list: ["* main         3f9c2a1 [origin/main: ahead 1] Fix the footer", "  fix-footer   52e0b9c Try a smaller font", "  remotes/origin/main 8b41d07 Add the guide"],
        new: [`Switched to a new branch '${b}'`], switch: [`Switched to branch '${b}'`], del: [`Deleted branch ${b} (was 52e0b9c).`] })[gitBr(f)];
      case "undo": return ({ unstage: ["(no output: the files are unstaged, your edits are still there)"], discard: ["(no output: the edits are gone, the files match the last commit)"],
        fix: ["[main 4a8d1e2] " + (gitTrim(f, "amsg") || "Fix the footer on narrow windows"), " Date: Fri Dec 18 21:40 2026 -0700", " 3 files changed, 15 insertions(+), 3 deletions(-)"],
        uncommit: ["(no output: the last commit is undone; its changes are staged again)"], revert: ["[main 6c3b8f5] Revert \"Fix the footer on narrow windows\"", " 1 file changed, 3 insertions(+), 3 deletions(-)"] })[gitUndo(f)];
      case "tag": return ({ list: ["v0.9.0          Beta", "v1.0.0          First release"], make: ["(no output: the tag is on commit 3f9c2a1, on this computer only)"],
        push: ["To github.com:you/project.git", ` * [new tag]         ${n} -> ${n}`], del: [`Deleted tag '${n}' (was 3f9c2a1)`], rdel: ["To github.com:you/project.git", ` - [deleted]         ${n}`] })[gitTag(f)];
      case "clone": return ["Cloning into 'project'...", "remote: Enumerating objects: 412, done.", "Receiving objects: 100% (412/412), 1.21 MiB | 4.80 MiB/s, done.", "Resolving deltas: 100% (198/198), done."];
    }
  },

  help: info => [
    { id: "git-model", title: "How git saves work", html: `
      <h2>How git saves work</h2>
      <p>Your project folder has three layers. The <b>files</b> you edit; the <b>staging area</b>, where you collect changes for the next save (<code>git add</code>); and the <b>history</b>, a chain of commits (<code>git commit</code>). The history lives in the hidden <code>.git</code> folder.</p>
      <p>The <b>remote</b> (usually called <i>origin</i>, e.g. on GitHub) is another copy of the history. <code>push</code> sends your commits there; <code>pull</code> gets other people's (or your other computer's).</p>
      <p>Everyday loop: <b>Pull</b> → edit → <b>What's changed?</b> → <b>Stage</b> → <b>Commit</b> → <b>Push</b>.</p>` },
    { id: "git-rejected", title: "Push rejected (fetch first)", html: `
      <h2>"Updates were rejected" (fetch first)</h2>
      <p>The remote has commits you don't have, for example ones you pushed from another computer, or a change made on GitHub's website. git refuses to push because that would throw them away.</p>
      <ol><li><b>Pull</b> (with <code>--ff-only</code> to see if it's simple, or <code>--rebase</code> to put your commits on top).</li>
      <li>If git reports a <b>conflict</b> (both sides changed the same lines), open the files it names, keep the right version between the <code>&lt;&lt;&lt;&lt;&lt;&lt;&lt;</code> and <code>&gt;&gt;&gt;&gt;&gt;&gt;&gt;</code> markers, stage them, and continue (<code>git rebase --continue</code>, or commit after a merge).</li>
      <li><b>Push</b> again.</li></ol>
      <p><b>Don't force-push</b> to get past it: <code>--force</code> replaces the remote's history with yours and the other commits are lost from it. <code>--force-with-lease</code> is the careful form, for your own branch only, after rewriting commits you'd already pushed.</p>` },
    { id: "git-tags", title: "Moving a tag (tagged before pulling)", html: `
      <h2>Moving a tag put on the wrong commit</h2>
      <p>A tag goes on the commit you're on. Tag before pulling, and it lands on an older commit; a release check that compares the version will refuse it.</p>
      <p>To move it (here <code>v0.8.0</code>), in the project folder:</p>
      <pre>git tag -d v0.8.0                      # 1. delete it here
git push origin :refs/tags/v0.8.0      # 2. delete it on GitHub
git pull --ff-only                     # 3. get up to date
git tag v0.8.0                         # 4. tag the right commit
git push origin v0.8.0                 # 5. push the tag again</pre>
      <p>Steps 1, 2, 4 and 5 are under <b>Tags</b>, step 3 under <b>Push &amp; pull</b>. If a release was already published from the old tag, delete that release on GitHub too. Only move a tag nobody else has used yet.</p>` },
    { id: "git-undo", title: "Which undo?", html: `
      <h2>Which undo?</h2>
      <ul>
        <li><b>Staged the wrong file:</b> Unstage (<code>git restore --staged FILE</code>). Your edits stay.</li>
        <li><b>Want a file back as it was:</b> Throw away my edits (<code>git restore FILE</code>). <i>No undo.</i></li>
        <li><b>Typo in the last message, or forgot a file:</b> Fix the last commit (<code>git commit --amend</code>). Only if not pushed.</li>
        <li><b>Committed too soon:</b> Undo last commit, keep work (<code>git reset --soft HEAD~1</code>). Only if not pushed.</li>
        <li><b>Already pushed:</b> Undo a pushed commit (<code>git revert</code>): a new commit that reverses it, safe for everyone.</li>
      </ul>
      <p>Older guides use <code>git checkout -- FILE</code> and <code>git reset HEAD FILE</code> for the first two; <code>restore</code> and <code>switch</code> (git 2.23, 2019) split those jobs into clearer commands. Commands not offered here because they lose work easily: <code>reset --hard</code>, <code>clean -f</code>, <code>push --force</code>.</p>` },
    { id: "git-here", title: "Running git in csCommandCoach", html: `
      <h2>Running git in csCommandCoach</h2>
      <p>When git runs here, csCommandCoach makes sure it never waits for something it can't give: no password prompts (<code>GIT_TERMINAL_PROMPT=0</code>), no editor (<code>GIT_EDITOR=true</code>, so merges keep git's suggested message) and no pager (<code>GIT_PAGER=cat</code>). A push or pull that needs a password then stops with an error instead of hanging: copy the command into a terminal, or set up an ssh key (ssh &amp; scp → Make a key) or a credential helper.</p>
      <p>Exit codes: 0 success; 1 "nothing to do" or a check that found differences; 128 a fatal error (not a git repository, rejected push, sign-in failed), with the reason printed just above.</p>` },
  ],
});
