// ssh & scp (Linux edition): connect, run a command, copy files, make and install
// keys, and save shortcuts in ~/.ssh/config.
// Checked with OpenSSH 9.6 and a real sshd (see core/ssh.go): BatchMode never
// prompts; accept-new adds a new host key; scp -p is "preserve", -P is the port;
// scp's SFTP mode copes with spaces in remote paths; ssh-keygen defaults to
// ed25519 with the comment user@host; in ~/.ssh/config the first value found wins.
"use strict";

const SSH_TASKS = [
  ["connect", "Connect"], ["run", "Run a command there"], ["copy", "Copy files (scp)"],
  ["key", "Make a key"], ["install", "Install my key"], ["shortcut", "Make a shortcut"],
];
const sshTask = f => (f && f.task) || "connect";
const sshNeedsHost = f => sshTask(f) !== "key";
const sshUses = (f, ...t) => t.includes(sshTask(f));
const sshDest = f => {
  const h = (f.host || "").trim(), u = (f.user || "").trim();
  return h ? (u ? u + "@" + h : h) : "";
};
const sshKeyPath = f => ((f.keyfile || "").trim() || "~/.ssh/id_ed25519");
// "~/..." is expanded by the shell, so the built command keeps it for display;
// when csCommandCoach runs it, there's no shell, so the backend expands it.
const sshHome = (p, info) => p.startsWith("~/") && info && info.home ? info.home + p.slice(1) : p;
// adds an argument with ~ expanded (no shell runs it here) but shows it as typed
function sshATilde(ctx, raw, cls, id, extra) {
  ctx.a(sshHome(raw, ctx.info), cls, id, extra);
  ctx.toks[ctx.toks.length - 1].text = raw.startsWith("~/") ? "~/" + shQ1(raw.slice(2)) : shQuote(raw);
}

function sshCommonOpts(ctx, portFlag) {
  const o = ctx.o;
  if ((o.port || "").trim() && o.port.trim() !== "22") ctx.a(portFlag, "which", "port"), ctx.a(o.port.trim(), "which", "port");
  if ((o.ident || "").trim()) ctx.a("-i", "which", "ident"), sshATilde(ctx, o.ident.trim(), "which", "ident");
  if ((o.jump || "").trim()) ctx.a("-J", "which", "jump"), ctx.a(o.jump.trim(), "which", "jump");
  if (o.batch) ctx.a("-o", "speed", "batch"), ctx.a("BatchMode=yes", "speed", "batch");
  if (o.acceptnew) ctx.a("-o", "speed", "acceptnew"), ctx.a("StrictHostKeyChecking=accept-new", "speed", "acceptnew");
}
function sshDestTok(ctx) {
  const d = sshDest(ctx.f);
  ctx.pathTok(d, "dst", "@dest", "USER@HOST");
}

registerCommand({
  id: "ssh", name: "ssh & scp", title: "Connect, copy and use keys between computers", os: "linux", engine: "ssh",
  mode: ctx => sshTask(ctx.f) === "shortcut" ? "line" : "args",
  quote: shQuote,
  prog: ctx => sshTask(ctx.f) === "key" ? "ssh-keygen" : ctx.dry ? "ssh" : ({ copy: "scp", install: "ssh-copy-id" })[sshTask(ctx.f)] || "ssh",
  runLabel: ctx => ({ run: "Run it there", copy: "Copy", key: "Make the key", shortcut: "Add to my ssh config" })[sshTask(ctx.f)] || "Run",
  dryLabel: ctx => ({ key: "Check for this key", shortcut: "Preview" })[sshTask(ctx.f)] || "Test connection",
  confirmTitle: "This changes things on the other computer",
  about: "ssh logs you in to another computer over the network, encrypted. scp copies files to and from it over the same connection, ssh-keygen makes the key pair that lets you log in without a password, and ssh-copy-id installs your public key on the other computer.",
  layout: "ssh [-p PORT] [-i KEY] USER@HOST [COMMAND]  ·  scp [-P PORT] [-r] SOURCE… TARGET  ·  ssh-keygen -t ed25519 -f FILE",
  groups: [
    { id: "conn",  name: "Connection",        short: "Connect", slot: "which",   when: (o, f) => sshTask(f) !== "key" },
    { id: "copyo", name: "Copy options",      short: "Copy",    slot: "mode",    when: (o, f) => sshTask(f) === "copy" },
    { id: "keyo",  name: "Key options",       short: "Key",     slot: "details", when: (o, f) => sshTask(f) === "key" },
    { id: "safe",  name: "Prompts & safety",  short: "Prompts", slot: "speed",  when: (o, f) => sshUses(f, "connect", "run", "copy", "install") },
    { id: "extra", name: "Extras",            short: "Extras",  slot: "output",  when: (o, f) => sshUses(f, "connect", "run") },
  ],
  fields: [
    { id: "task", kind: "seg", label: "What do you want to do?", choices: SSH_TASKS },
    { id: "host", kind: "text", dot: "dst", label: "Other computer (name or IP address)", ph: "nas.local or 192.168.1.20", inline: true, show: fc => sshNeedsHost(fc.f) },
    { id: "user", kind: "text", dot: "dst", label: "Your user name on it", ph: "cameron", inline: true, show: fc => sshNeedsHost(fc.f) },
    { id: "rcmd", kind: "text", dot: "src", label: "Command to run there", ph: "df -h", show: fc => sshTask(fc.f) === "run" },
    { id: "dir", kind: "seg", label: "Copy which way?", choices: [["up", "This computer → there"], ["down", "There → this computer"]], show: fc => sshTask(fc.f) === "copy" },
    { id: "local", kind: "path", dot: "src", label: fc => fc.f.dir === "down" ? "Save here (on this computer)" : "Copy this (from this computer)", browse: "Choose a folder", ph: "/home/cameron/Documents/report.pdf", show: fc => sshTask(fc.f) === "copy" },
    { id: "remote", kind: "text", dot: "dst", label: fc => fc.f.dir === "down" ? "Copy this (path on the other computer)" : "To here (path on the other computer)", ph: "Documents/ or /srv/share/", show: fc => sshTask(fc.f) === "copy" },
    { id: "keyfile", kind: "text", dot: "src", label: fc => sshTask(fc.f) === "install" ? "Which key to install (the .pub file is sent)" : "Save the key as", ph: "~/.ssh/id_ed25519", show: fc => sshUses(fc.f, "key", "install") },
    { id: "alias", kind: "text", dot: "src", label: "Shortcut name (then just: ssh NAME)", ph: "nas", show: fc => sshTask(fc.f) === "shortcut" },
  ],
  defaults: { task: "connect", host: "", user: "", rcmd: "", dir: "up", local: "", remote: "", keyfile: "~/.ssh/id_ed25519", alias: "" },
  legend: [["dst", "other computer", "var(--c-dst)"], ["src", "your part", "var(--c-src)"]],
  options: [
    { id: "port", g: "conn", flag: "-p / -P", label: "Port (if not 22)", type: "text", risk: "info", ph: "22", sugg: "2222", arg: v => [v],
      what: "The network port the other computer's ssh server listens on. The standard is 22.",
      effect: "The classic trap: ssh and ssh-copy-id use lower-case -p, scp uses capital -P (its -p means 'preserve times'). csCommandCoach writes the right one for each." },
    { id: "ident", g: "conn", flag: "-i", label: "Use this key file", type: "text", risk: "info", ph: "~/.ssh/id_ed25519", sugg: "~/.ssh/id_ed25519", arg: v => [v],
      show: (o, f) => sshTask(f) !== "install",
      what: "Log in with a specific private key instead of the ones ssh tries by default (~/.ssh/id_ed25519, id_rsa and so on).",
      effect: "Only needed for a key with a non-standard name. Point it at the private key (no .pub)." },
    { id: "jump", g: "conn", flag: "-J", label: "Go through another computer first (jump host)", type: "text", risk: "info", ph: "me@gateway.example.com", sugg: "me@gateway", arg: v => [v],
      show: (o, f) => sshTask(f) !== "install",
      what: "Connect to a gateway first, then on to the target, e.g. reaching a computer that's only on a home or work network.",
      effect: "Your keys stay on this computer; the gateway only passes the connection along." },

    { id: "batch", g: "safe", flag: "-o BatchMode=yes", label: "Never ask for a password (fail instead)", type: "flag", risk: "safe",
      show: (o, f) => sshUses(f, "connect", "run", "copy"),
      what: "ssh fails straight away instead of asking for a password or a yes/no answer.",
      effect: "Needed when csCommandCoach runs it (it adds it anyway), and in scripts and cron jobs. In your own terminal, untick it if you log in with a password." },
    { id: "acceptnew", g: "safe", flag: "-o StrictHostKeyChecking=accept-new", label: "Trust a computer the first time (but never a changed key)", type: "flag", risk: "caution",
      what: "The first time you connect, ssh normally asks you to check the other computer's fingerprint. This accepts and remembers it automatically. A key that has CHANGED is still refused.",
      effect: "Handy on your own network. Without it, a first connection run here fails with 'Host key verification failed': connect once in a terminal and answer yes." },

    { id: "r", g: "copyo", flag: "-r", label: "Copy folders (and everything in them)", type: "flag", risk: "safe",
      what: "Copies whole folders. Without it, scp refuses to copy a folder.", effect: "Like cp -r, if the target folder exists the copied folder goes inside it." },
    { id: "pres", g: "copyo", flag: "-p", label: "Keep file times and permissions", type: "flag", risk: "safe",
      what: "Keeps each file's modification time, access time and permission bits.", effect: "This is scp's -p. It is NOT the port: that's capital -P." },
    { id: "C", g: "copyo", flag: "-C", label: "Compress while copying", type: "flag", risk: "safe",
      what: "Compresses the data on the way.", effect: "Helps with text over slow links; no help for photos, video or zip files, which are already compressed." },
    { id: "limit", g: "copyo", flag: "-l", label: "Speed limit (Kbit/s)", type: "text", risk: "info", ph: "8000", sugg: "8000", arg: v => [v],
      what: "Limits the bandwidth scp uses, in kilobits per second (8000 ≈ 1 MB/s).", effect: "Keeps a big copy from hogging the network." },
    { id: "legacy", g: "copyo", flag: "-O", label: "Old SCP protocol (for very old servers)", type: "flag", risk: "caution",
      what: "Since OpenSSH 9.0 scp copies using the SFTP protocol. -O switches back to the old SCP protocol.",
      effect: "Only for servers without SFTP. In the old mode the remote shell reads the path, so spaces and special characters need extra quoting." },

    { id: "ktype", g: "keyo", flag: "-t", label: "Key type", type: "choice", risk: "info",
      choices: [
        { v: "ed25519", label: "ed25519 (recommended)", what: "Modern, short and fast. ssh-keygen's default." },
        { v: "rsa", label: "rsa 4096 (for very old servers)", what: "Older type, for systems that don't understand ed25519." },
      ],
      what: "The kind of key to make.", effect: "ed25519 suits almost everything today." },
    { id: "comment", g: "keyo", flag: "-C", label: "Label (comment)", type: "text", risk: "info", ph: "cameron@optiplex", sugg: "cameron@laptop", arg: v => [v],
      what: "A label stored with the key, shown when you list keys on a server.", effect: "Default is your user@computer. A clear label makes old keys easy to spot and remove later." },
    { id: "pass", g: "keyo", flag: "-N", label: "Passphrase", type: "choice", risk: "caution",
      choices: [
        { v: "ask", label: "Ask me for one (recommended; run in a terminal)", what: "ssh-keygen asks you to type a passphrase twice. Your desktop's key agent can remember it after you log in." },
        { v: "none", label: "No passphrase (can run here)", what: "Anyone who copies the private key file can use it." },
      ],
      what: "A passphrase encrypts the private key file on disk.", effect: "Without one, the key file alone is enough to log in as you." },

    { id: "v", g: "extra", flag: "-v", label: "Show what ssh is doing (verbose)", type: "flag", risk: "safe",
      what: "Prints each step: which keys are tried, what the server accepts.", effect: "The first thing to add when a connection won't work. -vv and -vvv show even more." },
    { id: "tty", g: "extra", flag: "-t", label: "Give the remote command a terminal", type: "flag", risk: "info", show: (o, f) => sshTask(f) === "run",
      what: "Gives the remote command a terminal, which full-screen programs (top, htop, nano) and sudo password prompts need.", effect: "Use it in your own terminal; csCommandCoach's built-in terminal can't type into the other computer." },
  ],
  presets: [
    { id: "connect", name: "Connect", desc: "Log in to another computer.", fields: { task: "connect" }, set: { batch: false } },
    { id: "disk", name: "Check its disk space", desc: "Run df -h on the other computer.", fields: { task: "run", rcmd: "df -h" }, set: { batch: true } },
    { id: "up", name: "Copy a folder there", desc: "scp -r a folder to the other computer.", fields: { task: "copy", dir: "up" }, set: { r: true, pres: true, batch: true } },
    { id: "down", name: "Fetch a file from it", desc: "Copy a file from the other computer to this one.", fields: { task: "copy", dir: "down" }, set: { pres: true, batch: true } },
    { id: "key", name: "Make a key", desc: "A new ed25519 key pair.", fields: { task: "key" }, set: { ktype: "ed25519", pass: "ask" } },
    { id: "install", name: "Install my key", desc: "ssh-copy-id: log in without a password from now on.", fields: { task: "install" }, set: {} },
    { id: "shortcut", name: "Make a shortcut", desc: "A Host entry in ~/.ssh/config, so 'ssh nas' is enough.", fields: { task: "shortcut" }, set: {} },
  ],

  ready: ctx => {
    const f = ctx.f, t = sshTask(f);
    if (t === "connect" || t === "install") return false;
    if (t === "key") return ctx.o.pass === "none" && !!sshKeyPath(f);
    if (!(f.host || "").trim()) return false;
    if (t === "run") return !!(f.rcmd || "").trim();
    if (t === "copy") return !!(f.local || "").trim() && !!(f.remote || "").trim();
    if (t === "shortcut") return !!(f.alias || "").trim();
    return true;
  },
  dryReady: ctx => sshTask(ctx.f) === "key" ? !!sshKeyPath(ctx.f) : sshTask(ctx.f) === "shortcut" ? !!(ctx.f.alias || "").trim() && !!(ctx.f.host || "").trim() : !!(ctx.f.host || "").trim(),
  needsText: ctx => {
    const f = ctx.f, t = sshTask(f);
    if (t === "connect") return "A login session needs a real terminal: copy the command into Konsole. Test connection checks it works first.";
    if (t === "install") return "ssh-copy-id asks for your password once, so run it in a terminal: copy the command. Test connection shows whether your key already works.";
    if (t === "key" && ctx.o.pass !== "none") return "ssh-keygen will ask for the passphrase twice, so run it in a terminal (copy the command), or choose 'No passphrase' to run it here.";
    if (!(f.host || "").trim() && t !== "key") return "Type the other computer's name or IP address.";
    if (t === "run") return "Type the command to run there.";
    if (t === "copy") return "Fill in both paths.";
    if (t === "shortcut") return "Choose a shortcut name.";
    return "";
  },

  build(ctx) {
    const f = ctx.f, o = ctx.o, t = sshTask(f), dry = ctx.dry;
    if (t === "shortcut") {
      const lines = [`Host ${(f.alias || "").trim() || "NAME"}`, `    HostName ${(f.host || "").trim() || "HOST"}`];
      if ((f.user || "").trim()) lines.push(`    User ${f.user.trim()}`);
      if ((o.port || "").trim() && o.port.trim() !== "22") lines.push(`    Port ${o.port.trim()}`);
      if ((o.ident || "").trim()) lines.push(`    IdentityFile ${o.ident.trim()}`), lines.push(`    IdentitiesOnly yes`);
      if ((o.jump || "").trim()) lines.push(`    ProxyJump ${o.jump.trim()}`);
      lines.forEach((l, i) => { const [k, ...v] = l.trim().split(" "); ctx.t(k, i ? "which" : "prog", "@cfg"); ctx.t(v.join(" "), i ? "dst" : "src", "@cfg"); if (i < lines.length - 1) ctx.t("⏎", "sep", "@cfg"); });
      ctx.engine = "sshconfig"; ctx.setLine(lines.join("\n")); ctx.copy = lines.join("\n");
      return;
    }
    if (t === "key") {
      const p = sshKeyPath(f);
      if (dry) { ctx.a("-l", "mode", "@kl"); ctx.a("-f", "src", "@kf"); sshATilde(ctx, p + ".pub", "src", "@kf"); ctx.engine = "ssh-keygen"; return; }
      ctx.a("-t", "details", "ktype"); ctx.a(o.ktype || "ed25519", "details", "ktype");
      if ((o.ktype || "ed25519") === "rsa") ctx.a("-b", "details", "ktype"), ctx.a("4096", "details", "ktype");
      if ((o.comment || "").trim()) ctx.a("-C", "details", "comment"), ctx.a(o.comment.trim(), "details", "comment");
      ctx.a("-f", "src", "@kf"); sshATilde(ctx, p, "src", "@kf");
      if (o.pass === "none") ctx.a("-N", "details", "pass"), ctx.a("", "details", "pass");
      ctx.engine = "ssh-keygen";
      return;
    }
    if (dry) { // "Test connection": log in and run 'true', which does nothing
      sshCommonOpts(ctx, "-p");
      if (!o.batch) ctx.a("-o", "speed", "batch", "added"), ctx.a("BatchMode=yes", "speed", "batch", "added");
      sshDestTok(ctx); ctx.a("true", "src", "@true", "added");
      ctx.engine = "ssh";
      return;
    }
    if (t === "install") {
      ctx.a("-i", "src", "@kf"); sshATilde(ctx, sshKeyPath(f).replace(/\.pub$/, "") + ".pub", "src", "@kf");
      if ((o.port || "").trim() && o.port.trim() !== "22") ctx.a("-p", "which", "port"), ctx.a(o.port.trim(), "which", "port");
      if (o.acceptnew) ctx.a("-o", "speed", "acceptnew"), ctx.a("StrictHostKeyChecking=accept-new", "speed", "acceptnew");
      sshDestTok(ctx); ctx.engine = "ssh"; return;
    }
    if (t === "copy") {
      if (o.r) ctx.a("-r", "mode", "r");
      if (o.pres) ctx.a("-p", "mode", "pres");
      if (o.C) ctx.a("-C", "mode", "C");
      if ((o.limit || "").trim()) ctx.a("-l", "mode", "limit"), ctx.a(o.limit.trim(), "mode", "limit");
      if (o.legacy) ctx.a("-O", "mode", "legacy");
      sshCommonOpts(ctx, "-P");
      const dest = sshDest(f), rem = (f.remote || "").trim(), loc = (f.local || "").trim();
      const remTok = dest ? `${dest}:${rem}` : "";
      const put = (v, cls, id, label) => v ? ctx.a(v, cls, id) : ctx.t(label, cls + " missing", id);
      if (f.dir === "down") { put(dest && rem ? remTok : "", "dst", "@remote", "USER@HOST:PATH"); put(loc, "src", "@local", "LOCAL_FOLDER"); }
      else { put(loc, "src", "@local", "LOCAL_PATH"); put(dest && rem ? remTok : "", "dst", "@remote", "USER@HOST:PATH"); }
      ctx.engine = "scp"; return;
    }
    // connect / run
    sshCommonOpts(ctx, "-p");
    if (o.v) ctx.a("-v", "output", "v");
    if (t === "run" && o.tty) ctx.a("-t", "output", "tty");
    sshDestTok(ctx);
    if (t === "run") { const c = (f.rcmd || "").trim(); c ? ctx.a(c, "src", "@rcmd") : ctx.t("COMMAND", "src missing", "@rcmd"); }
    ctx.engine = "ssh";
  },

  danger(ctx) {
    const f = ctx.f, t = sshTask(f), c = (f.rcmd || "").trim();
    if (t === "run" && /(^|[\s;&|])(sudo\s+)?(rm|dd|mkfs\S*|shutdown|reboot|poweroff|halt|chmod\s+-R|chown\s+-R)\b/.test(c))
      return [["remote command", `"${c}" runs on ${(f.host || "the other computer").trim()}, and could delete or change things there, or switch it off.`]];
    return [];
  },

  summary(ctx) {
    const f = ctx.f, o = ctx.o, t = sshTask(f), L = [], W = [];
    const host = (f.host || "").trim() || "the other computer", dest = sshDest(f) || "USER@HOST";
    const port = (o.port || "").trim() && o.port.trim() !== "22" ? o.port.trim() : "";
    const who = (f.user || "").trim() ? `as <b>${escH(f.user.trim())}</b>` : "with the same user name you have here";
    switch (t) {
      case "connect":
        L.push(`Logs you in to <b>${escH(host)}</b> ${who}${port ? `, on port ${escH(port)}` : ""}, and gives you its command line. Type <code>exit</code> (or press Ctrl+D) to come back.`);
        L.push("<b>Test connection</b> checks you can log in without a password, without opening a session.");
        break;
      case "run":
        L.push(`Logs in to <b>${escH(host)}</b> ${who}, runs <code>${escH((f.rcmd || "COMMAND").trim())}</code> there, shows its output here, and disconnects.`);
        if (/(^|\s)sudo\b/.test(f.rcmd || "")) W.push(["caution", "sudo on the other computer asks for a password, which needs a terminal: run this in your own terminal with <i>Give the remote command a terminal</i> (-t). Here it fails with 'a terminal is required'."]);
        if (/[|;&><$*]/.test(f.rcmd || "")) L.push("The whole command is sent as one piece and run by the other computer's shell, so pipes, wildcards and $VARIABLES are worked out <b>there</b>, not here.");
        break;
      case "copy": {
        const loc = (f.local || "").trim(), rem = (f.remote || "").trim();
        L.push(f.dir === "down"
          ? `Copies <code>${escH(rem || "PATH")}</code> from <b>${escH(host)}</b> into <code>${escH(loc || "LOCAL_FOLDER")}</code> on this computer.`
          : `Copies <code>${escH(loc || "LOCAL_PATH")}</code> from this computer to <code>${escH(rem || "PATH")}</code> on <b>${escH(host)}</b>.`);
        L.push(o.r ? "Folders are copied with everything in them." : "Files only: to copy a folder, tick <i>Copy folders</i> (-r).");
        if (rem && !rem.startsWith("/") && !rem.startsWith("~")) L.push(`<code>${escH(rem)}</code> doesn't start with /, so it's inside your home folder on ${escH(host)}.`);
        if (port) L.push(`Port ${escH(port)} is written as capital <code>-P ${escH(port)}</code>: in scp, lower-case -p means 'keep times'.`);
        if (/^[^/]*:/.test(loc)) W.push(["caution", `scp would read <code>${escH(loc)}</code> as a remote computer, because of the colon. Write it as <code>./${escH(loc)}</code>.`]);
        if (o.legacy && /\s/.test(rem)) W.push(["caution", "With -O (old SCP protocol) the remote path is read by the other computer's shell, so a path with spaces needs extra quoting. Without -O, scp handles it."]);
        W.push(["caution", `Files with the same names ${f.dir === "down" ? "on this computer" : "on " + escH(host)} are replaced without asking.`]);
        W.push(["info", "scp copies everything every time. For repeated backups, rsync over ssh only copies what changed and can resume; see <i>The rsync way</i> below."]);
        break;
      }
      case "key": {
        const p = sshKeyPath(f);
        L.push(`Makes a new <b>${escH(o.ktype === "rsa" ? "RSA 4096-bit" : "ed25519")}</b> key pair: the private key <code>${escH(p)}</code> (keep it secret, never copy it to other computers) and the public key <code>${escH(p)}.pub</code> (safe to share; it goes on the computers you log in to).`);
        L.push(o.pass === "none" ? "No passphrase: anyone who gets the private key file can log in as you." : "With a passphrase, the key file is useless to anyone who copies it. Your desktop's key agent can remember the passphrase after you log in.");
        L.push("<b>Check for this key</b> shows the fingerprint if the key already exists. csCommandCoach never overwrites an existing key.");
        L.push("Next step: <b>Install my key</b> on each computer you want to log in to.");
        break;
      }
      case "install":
        L.push(`Copies your public key <code>${escH(sshKeyPath(f).replace(/\.pub$/, ""))}.pub</code> into <code>~/.ssh/authorized_keys</code> on <b>${escH(host)}</b>. It asks for your password there one last time; after that, ssh logs in with the key.`);
        L.push("It only adds your key, and skips it if it's already there. It never sends your private key.");
        if (port) L.push(`ssh-copy-id takes the port as lower-case <code>-p</code>, like ssh.`);
        break;
      case "shortcut":
        L.push(`Adds a <code>Host ${escH((f.alias || "NAME").trim())}</code> entry to <code>~/.ssh/config</code>. Then <code>ssh ${escH((f.alias || "NAME").trim())}</code>, <code>scp file ${escH((f.alias || "NAME").trim())}:</code> and rsync all use these settings.`);
        L.push("csCommandCoach backs up your config first, never edits existing entries, refuses a name that's already used, and keeps the file private (only you can read it), which ssh requires.");
        W.push(["info", "ssh uses the <b>first</b> value it finds for each setting. A <code>Host *</code> block placed above this one would win, so keep catch-all entries at the end of the file."]);
        break;
    }
    if (sshUses(f, "connect", "run", "copy") && !o.acceptnew)
      W.push(["info", `The first time you connect, ssh shows ${escH(host)}'s fingerprint and asks if you trust it. Run here, that question fails with 'Host key verification failed': connect once in a terminal, or tick <i>Trust a computer the first time</i>.`]);
    if (sshUses(f, "run", "copy")) W.push(["info", "csCommandCoach can't type passwords. To run this here, set up a key first: <b>Make a key</b>, then <b>Install my key</b>."]);
    return { L, W };
  },

  explain(id, ctx) {
    return {
      "@dest": { flag: "USER@HOST", label: "Who and where", slotColor: "var(--c-dst)", what: "Your user name on the other computer, @, then its name or IP address.", effect: "Leave out USER@ to use the same user name as here." },
      "@remote": { flag: "USER@HOST:PATH", label: "A path on the other computer", slotColor: "var(--c-dst)", what: "The colon is what tells scp it's on another computer.", effect: "After the colon, a path without / starts in your home folder there; nothing after the colon means your home folder." },
      "@local": { flag: "PATH", label: "A path on this computer", slotColor: "var(--c-src)", what: "A file or folder on this computer.", effect: "A local name containing a colon must be written ./name, or scp thinks it's a computer." },
      "@rcmd": { flag: "COMMAND", label: "Runs on the other computer", slotColor: "var(--c-src)", what: "Sent as one piece and run by the other computer's shell.", effect: "Output comes back here; ssh's exit code is the remote command's." },
      "@kf": { flag: "-f FILE", label: "The key file", slotColor: "var(--c-src)", what: "Where the private key is saved; the public key gets the same name plus .pub.", effect: "Keep the private key in ~/.ssh, readable only by you." },
      "@true": { flag: "true", label: "Do nothing", slotColor: "var(--c-src)", what: "A command that does nothing and succeeds.", effect: "Used to test logging in without changing anything." },
      "@cfg": { flag: "~/.ssh/config", label: "A Host entry", slotColor: "var(--c-dst)", what: "Host is the shortcut name; the indented lines are the settings ssh uses for it.", effect: "HostName is the real name or IP address; User, Port and IdentityFile save typing -p and -i every time." },
    }[id];
  },

  alt(ctx) {
    const f = ctx.f, o = ctx.o, t = sshTask(f);
    if (t !== "copy") return null;
    const sshBits = ["ssh"];
    if ((o.port || "").trim() && o.port.trim() !== "22") sshBits.push("-p", o.port.trim());
    if (o.ident) sshBits.push("-i", o.ident.trim());
    const dest = sshDest(f) || "USER@HOST", rem = (f.remote || "PATH").trim(), loc = (f.local || "LOCAL_PATH").trim();
    const e = sshBits.length > 1 ? ` -e ${shQ1(sshBits.join(" "))}` : "";
    const [a, b] = f.dir === "down" ? [`${dest}:${rem}`, loc] : [loc, `${dest}:${rem}`];
    return { title: "The rsync way", code: `rsync -avhP${e} ${shQuote(a)} ${shQuote(b)}`,
      notes: "rsync over ssh only sends files that changed, can resume an interrupted copy (-P), and shows progress. Note the port goes inside -e, written as ssh would take it (-p). Build it in full with the rsync command." };
  },

  help: info => [
    { id: "ssh-keys", title: "Keys: how password-less login works", html: `
      <h2>Keys: how password-less login works</h2>
      <p>A key pair is two files. The <b>private key</b> (<code>~/.ssh/id_ed25519</code>) stays on your computer and is never shared. The <b>public key</b> (<code>~/.ssh/id_ed25519.pub</code>) goes into <code>~/.ssh/authorized_keys</code> on each computer you log in to. When you connect, ssh proves you hold the private key without sending it.</p>
      <ol><li><b>Make a key</b> once per computer you log in <i>from</i> (<code>ssh-keygen</code>). A passphrase is recommended.</li>
      <li><b>Install my key</b> once per computer you log in <i>to</i> (<code>ssh-copy-id</code>). It asks for your password one last time.</li>
      <li>From then on, <code>ssh</code>, <code>scp</code> and <code>rsync</code> log in with the key.</li></ol>` },
    { id: "ssh-hostkey", title: "Fingerprints and 'host identification has changed'", html: `
      <h2>Fingerprints and the big warning</h2>
      <p>Computers have keys too. The first time you connect, ssh shows the other computer's fingerprint and asks whether to trust it; your answer is saved in <code>~/.ssh/known_hosts</code>.</p>
      <p>If that key later changes, ssh refuses to connect with <code>WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!</code>. The usual reason is harmless: the computer was reinstalled, or a different device now has that address. But it is also exactly what an attacker in the middle would look like, so ssh won't guess.</p>
      <p>If you know why it changed, remove the old entry and connect again: <code>ssh-keygen -R nas.local</code> (for a non-standard port: <code>ssh-keygen -R "[nas.local]:2222"</code>).</p>` },
    { id: "ssh-traps", title: "Common traps", html: `
      <h2>Common traps</h2>
      <ul>
        <li><b>-p vs -P:</b> ssh and ssh-copy-id use <code>-p</code> for the port; scp uses <code>-P</code>, and its <code>-p</code> means "keep times". <code>scp -p 2222 file nas:</code> looks for a local file called 2222.</li>
        <li><b>The colon:</b> in scp, <code>name:</code> means a remote computer. A local file with a colon in its name needs <code>./</code> in front.</li>
        <li><b>Folders need -r</b>, or scp refuses them.</li>
        <li><b>Overwrites without asking:</b> scp replaces files with the same name at the destination.</li>
        <li><b>sudo over ssh</b> needs a terminal for its password: <code>ssh -t host sudo …</code>, in your own terminal.</li>
        <li><b>Wildcards</b> in a remote path or command are expanded by the other computer, not this one.</li>
        <li><b>~/.ssh/config:</b> the first value found wins, so <code>Host *</code> belongs at the end.</li>
      </ul>` },
    { id: "ssh-which", title: "scp, rsync or sftp?", html: `
      <h2>scp, rsync or sftp?</h2>
      <p><b>scp</b> is the simplest way to copy a few files. <b>rsync</b> over ssh is better for folders you copy again and again: it only sends what changed, can resume, and can mirror. <b>sftp</b> is an interactive file browser over ssh (and many graphical file managers, including Dolphin with <code>sftp://nas.local/</code>, speak it). Since OpenSSH 9.0, scp itself uses the SFTP protocol behind the scenes.</p>` },
  ],
});
