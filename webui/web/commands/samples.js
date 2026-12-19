// Sample output for simulation mode, for the commands written before simulation
// existed. Newer commands (git, systemctl & journalctl, and everything after)
// carry their own simulate(ctx) in their module. Loaded after all modules.
// Every line is an example with made-up names, never the user's real files.
"use strict";

(() => {
  const base = p => (p || "").replace(/[\\/]+$/, "").split(/[\\/]/).pop() || p;
  const or = (v, d) => ((v || "").trim() || d);
  const plain = s => (s || "").split("|")[0].replace(/\\[bwdsBWDS]/g, "").replace(/[\\^$.*+?()[\]{}|]/g, "").trim();
  const human = (o, n, h) => o.h ? h : n;

  const SIMS = {
    rsync(ctx) {
      const f = ctx.f, o = ctx.o, dry = ctx.dry || o.n, src = or(f.src, "/home/you/Pictures/"), into = src.endsWith("/") ? "" : base(src) + "/";
      if (!o.v && !o.i && !o.progress2 && !o.stats && !dry) return ["(rsync prints nothing when it works without -v; tick -v to list each file)"];
      const L = ["sending incremental file list"];
      if (o.delete) L.push(o.i ? "*deleting   " + into + "old/draft.txt" : "deleting " + into + "old/draft.txt");
      const files = [into + "2026/beach.jpg", into + "2026/canoe.jpg", into + "notes.txt"];
      if (o.i) { L.push(".d..t...... " + (into || "./")); files.forEach(x => L.push(">f+++++++++ " + x)); }
      else { L.push(into || "./"); L.push(into + "2026/"); files.forEach(x => L.push(x)); }
      if (o.progress2) L.push("     18.45M 100%   12.40MB/s    0:00:01 (xfr#3, to-chk=0/5)");
      L.push("");
      if (o.stats) L.push("Number of files: 5 (reg: 3, dir: 2)", "Number of regular files transferred: 3", "Total file size: " + human(o, "18,446,120 bytes", "18.45M bytes"), "");
      L.push("sent " + human(o, "18,452,904 bytes  received 103 bytes  12,301,338.00 bytes/sec", "18.45M bytes  received 103 bytes  12.30M bytes/sec"));
      L.push("total size is " + human(o, "18,446,120", "18.45M") + "  speedup is 1.00" + (dry ? " (DRY RUN)" : ""));
      if (o.removeSource && !dry) L.push("(--remove-source-files: the copied files are now gone from the source; empty folders stay)");
      return L;
    },

    robocopy(ctx) {
      const f = ctx.f, o = ctx.o, dry = ctx.dry || o.L, src = or(f.src, "C:\\Users\\You\\Documents"), dst = or(f.dst, "D:\\Backup\\Documents");
      const L = ["-------------------------------------------------------------------------------", "   ROBOCOPY     ::     Robust File Copy for Windows", "-------------------------------------------------------------------------------", "",
        "  Started : Friday, December 18, 2026 9:52:10 PM", "   Source : " + src.replace(/\\?$/, "\\"), "     Dest : " + dst.replace(/\\?$/, "\\"), "", "    Files : *.*", "",
        "------------------------------------------------------------------------------", "",
        "\t  New Dir          3\t" + src.replace(/\\?$/, "\\"), "\t    New File  \t\t   24576\tbudget.xlsx", "\t    New File  \t\t   3.1 m\ttrip-photos.pdf", "\t    Newer     \t\t   10240\tnotes.txt"];
      if (o.MIR || o.PURGE) L.push("\t    *EXTRA File \t\t    2048\told-draft.txt");
      L.push("", "------------------------------------------------------------------------------", "",
        "               Total    Copied   Skipped  Mismatch    FAILED    Extras",
        "    Dirs :         1         0         1         0         0         0",
        "   Files :         4         3         1         0         0         " + (o.MIR || o.PURGE ? "1" : "0"),
        "   Bytes :     3.2 m     3.1 m    10.0 k         0         0         " + (o.MIR || o.PURGE ? "2.0 k" : "0"),
        "", "   Ended : Friday, December 18, 2026 9:52:11 PM");
      if (dry) L.push("", "(/L: nothing was copied or deleted; these are the files it would handle)");
      L.push("", "Exit code " + (o.MIR || o.PURGE ? "3" : "1") + ": files were copied" + (o.MIR || o.PURGE ? " and extra files removed" : "") + ". Robocopy codes below 8 mean success.");
      return L;
    },

    find(ctx) {
      const f = ctx.f, o = ctx.o, s = or(f.start, "/home/you").replace(/\/+$/, "") || "/";
      const ext = ([].concat(o.name || [], o.iname || []).join(" ").match(/\*\.(\w+)/) || [])[1];
      let items = o.type === "d" || (o.empty && o.type !== "f") ? [s + "/old-project/build", s + "/Downloads/empty-folder"]
        : ext ? [s + "/Pictures/2026/IMG_2041." + ext, s + "/Pictures/2026/IMG_2042." + ext, s + "/Documents/scan." + ext]
        : [s + "/Downloads/ubuntu-26.04-desktop-amd64.iso", s + "/Videos/canoe-trip.mp4", s + "/Documents/taxes-2025.pdf"];
      switch (o.act || "") {
        case "-delete": return ctx.dry ? items : ["(find -delete prints nothing: the matching files are gone; there's no Trash)"];
        case "-ls": return items.map((x, i) => `  ${1442 + i}  ${[6040, 812, 96][i] || 4} -rw-r--r--   1 you  you  ${[6184017920, 831553536, 98304][i] || 4096} Dec 1${i} 09:14 ${x}`);
        case "-exec;": case "-exec+": case "-ok": return [`(the output of "${or(o.cmd, "COMMAND")}" for each of these:)`, ...items];
        case "-print0": return ["(names separated by NUL characters, for xargs -0; shown one per line here)", ...items];
        default: return items;
      }
    },

    grep(ctx) {
      const f = ctx.f, o = ctx.o, p = plain(f.pattern) || "error", file = or(f.path, o.r ? "." : "app.log");
      const files = o.r ? [file.replace(/\/+$/, "") + "/app.log", file.replace(/\/+$/, "") + "/old/app-2025.log"] : [file];
      if (o.l) return files;
      if (o.c) return o.r ? [files[0] + ":3", files[1] + ":1"] : ["3"];
      const lines = o.v ? ["2026-12-18 21:02:10 INFO starting up", "2026-12-18 21:02:11 INFO listening on port 8080"]
        : [`2026-12-18 21:02:12 ERROR ${p}: cannot open settings.conf`, `2026-12-18 21:05:40 WARN retrying after ${p}`, `2026-12-18 21:07:02 ERROR ${p} again, giving up`];
      return lines.slice(0, o.m ? Math.max(1, +o.m || 1) : 3).map((t, i) => (o.r ? files[i === 2 ? 1 : 0] + ":" : "") + (o.n ? [12, 40, 7][i] + ":" : "") + (o.o && !o.v ? p : t));
    },

    findstr(ctx) {
      const f = ctx.f, o = ctx.o, p = (o.phrase || o.ptype === "literal" ? plain(f.pattern) : plain((f.pattern || "").trim().split(/\s+/)[0])) || "error", file = or(f.path, "C:\\Logs\\*.log");
      const name = file.includes("*") ? file.replace(/\*\.(\w+)$/, "app.$1") : file;
      if (f.tool === "find") {
        if (o.C) return ["", `---------- ${base(name).toUpperCase()}: 3`];
        return ["", `---------- ${base(name).toUpperCase()}`, ...(o.V ? ["21:02:10 INFO starting up"] : [`21:02:12 ERROR ${p}: cannot open settings.conf`, `21:05:40 WARN retrying after ${p}`]).map((t, i) => (o.N ? `[${[12, 40][i]}]` : "") + t)];
      }
      const files = o.S ? [name.replace(/[^\\]+$/, "") + "app.log", name.replace(/[^\\]+$/, "") + "old\\app-2025.log"] : [name];
      if (o.M) return files;
      const lines = o.V ? ["21:02:10 INFO starting up"] : [`21:02:12 ERROR ${p}: cannot open settings.conf`, `21:05:40 WARN retrying after ${p}`];
      return lines.map((t, i) => (o.S || file.includes("*") ? files[o.S ? i % files.length : 0] + ":" : "") + (o.N ? [12, 40][i] + ":" : "") + t);
    },

    cron(ctx) {
      let line = ""; try { line = commandText(build(false)); } catch (e) { line = "(your cron line)"; }
      return ["Backed up your crontab first, to ~/.config/cscommandcoach/crontab-backup-2026-12-18-2152.txt", "Added 1 line to your crontab:", "  " + line,
        "It runs at the next matching time. Check it any time with: crontab -l"];
    },

    icacls(ctx) {
      const f = ctx.f, o = ctx.o, p = or(f.path, "C:\\Users\\You\\Documents"), pad = " ".repeat(p.length + 1);
      const ok = n => `Successfully processed ${n} files; Failed processing 0 files`;
      if (!o.act) return [`${p} NT AUTHORITY\\SYSTEM:(OI)(CI)(F)`, `${pad}BUILTIN\\Administrators:(OI)(CI)(F)`, `${pad}DESKTOP-1\\You:(OI)(CI)(F)`, "", ok(1)];
      const items = o.T ? [p, p + "\\budget.xlsx", p + "\\Trips"] : [p];
      if (o.Q) return [ok(items.length)];
      return [...items.map(x => "processed file: " + x), ok(items.length)];
    },

    ssh(ctx) {
      const f = ctx.f, o = ctx.o, host = or(f.host, "nas.local"), user = or(f.user, "you"), t = f.task || "connect";
      if (ctx.dry && (t === "connect" || t === "run")) return [`Connected: ssh ${user}@${host} logged in, ran "true" and came back. It works.`];
      switch (t) {
        case "connect": return ["Welcome to Ubuntu 26.04 LTS (GNU/Linux 6.14.0-15-generic x86_64)", "", "Last login: Thu Dec 17 19:40:02 2026 from 192.168.1.20", `${user}@${host.split(".")[0]}:~$ (you'd now be typing on ${host}; "exit" comes back)`];
        case "run": return /^df\b/.test(or(f.rcmd, "")) ? ["Filesystem      Size  Used Avail Use% Mounted on", "/dev/sda2       916G  402G  468G  47% /", "/dev/sdb1       3.6T  2.1T  1.4T  61% /srv/backup"] : [`(the output of "${or(f.rcmd, "COMMAND")}" as it ran on ${host})`];
        case "copy": return [`${base(or(f.dir === "down" ? f.remote : f.local, "beach.jpg"))}                     100% 2048KB  10.2MB/s   00:00`];
        case "key": return [`Generating public/private ${o.ktype || "ed25519"} key pair.`, `Your identification has been saved in ${or(f.keyfile, "/home/you/.ssh/id_" + (o.ktype || "ed25519"))}`, `Your public key has been saved in ${or(f.keyfile, "/home/you/.ssh/id_" + (o.ktype || "ed25519"))}.pub`, "The key fingerprint is:", `SHA256:Xb3qK8m1yPz0aF7wVt2cR9sLh4nJ6eD5uB0iQ1oG2k ${or(o.comment, "you@my-computer")}`];
        case "install": return ["/usr/bin/ssh-copy-id: INFO: 1 key(s) remain to be installed -- if you are prompted now it is to install the new keys", `${user}@${host}'s password: (typed in the terminal)`, "", "Number of key(s) added: 1", "", `Now try logging into the machine, with: "ssh '${user}@${host}'"`];
        case "shortcut": return ["Backed up ~/.ssh/config first, to ~/.ssh/config.backup-2026-12-18-2152", `Added "Host ${or(f.alias, "nas")}" to ~/.ssh/config (permissions 600).`, `Now "ssh ${or(f.alias, "nas")}" connects to ${user}@${host}.`];
      }
    },

    forfiles(ctx) {
      const f = ctx.f, o = ctx.o, p = or(f.path, "C:\\Logs"), files = ["app-2026-10-02.log", "app-2026-10-09.log", "setup.log"];
      switch (o.act || "") {
        case "": return files.map(x => `"${x}"`);
        case "details": return files.map((x, i) => `"${x}"  ${[245760, 198656, 4096][i]}  ${["10/02/2026", "10/09/2026", "09/14/2026"][i]}`);
        case "del": case "rd": case "move": return ctx.dry ? files.map(x => `${o.act === "move" ? "move" : o.act === "rd" ? "rd" : "del"} "${p}\\${x}"${o.act === "move" ? ` "${or(f.dest, "D:\\Archive")}"` : ""}`) : [`(nothing is printed: ${files.length} ${o.act === "rd" ? "empty folders removed" : o.act === "move" ? "files moved" : "files deleted"})`];
        default: return [`(the output of your command for each of: ${files.join(", ")})`];
      }
    },

    for(ctx) {
      const f = ctx.f, o = ctx.o, v = or(f.var, "I").replace(/%/g, ""), cmd = or(f.do, "echo %" + v);
      const items = o.kind === "/L" ? (() => { const a = []; for (let n = +o.lstart || 1, k = 0; k < 5 && n <= (+o.lend || 5); n += (+o.lstep || 1), k++) a.push(String(n)); return a; })()
        : o.kind === "/D" ? ["C:\\Data\\2025", "C:\\Data\\2026", "C:\\Data\\Archive"]
        : o.kind === "/F" ? ["Alice", "Bob", "Chandra"]
        : ["C:\\Data\\budget.xlsx", "C:\\Data\\notes.txt", "C:\\Data\\report.pdf"];
      const re = new RegExp("%%?(~([a-z]*))?" + v.replace(/[^\w]/g, ""), "gi");
      const mod = (it, m) => { // %~zI size, %~nI name, %~xI extension, %~tI date…
        if (!m) return it;
        const name = it.split("\\").pop(), dot = name.lastIndexOf("."), n = dot > 0 ? name.slice(0, dot) : name, x = dot > 0 ? name.slice(dot) : "";
        let r = "";
        for (const ch of m.toLowerCase()) r += ({ f: it, d: "C:", p: it.slice(2, it.length - name.length), n, x, z: String(1024 * (3 + name.length)), t: "12/18/2026 09:52 PM", a: "--a------", s: it })[ch] || "";
        return r || it;
      };
      const L = [];
      for (const it of items) {
        const line = cmd.replace(re, (_, __, m) => mod(it, m));
        if (!o.quiet) L.push("C:\\Data>" + line);
        if (/^echo\s/i.test(line)) L.push(line.replace(/^echo\s+/i, ""));
        if (!o.quiet) L.push("");
      }
      return L.length ? L : [`(nothing is printed: "${cmd}" ran for each of ${items.join(", ")})`];
    },

    wincopy(ctx) {
      const f = ctx.f, o = ctx.o, src = or(f.src, "C:\\Users\\You\\Documents").replace(/\\$/, "");
      if (f.tool !== "copy") {
        if (o.sub === "t") return ["(XCOPY /T prints nothing: the folder structure was created, with no files)"];
        const files = [src + "\\budget.xlsx", src + "\\notes.txt", ...(o.sub ? [src + "\\Trips\\canoe.jpg"] : [])];
        return [...(o.F ? files.map(x => `${x} -> ${or(f.dst, "D:\\Backup")}\\${x.slice(src.length + 1)}`) : o.Q ? [] : files), `${files.length} File(s) ${ctx.dry ? "" : "copied"}`.trim()];
      }
      if (f.task === "join") return [...(f.parts || "C:\\Logs\\part1.log\nC:\\Logs\\part 2.log").split(/\n/).filter(Boolean), "        1 file(s) copied."];
      if (ctx.dry) return ["budget.xlsx", "notes.txt"];
      return ["        1 file(s) copied."];
    },
  };
  for (const [id, fn] of Object.entries(SIMS)) if (COMMANDS[id] && !COMMANDS[id].simulate) COMMANDS[id].simulate = fn;
})();
