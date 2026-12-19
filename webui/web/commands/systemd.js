// systemctl & journalctl (Linux edition): check, list, start/stop, start at boot,
// timers, and read a service's logs.
// Starting, stopping and enabling system services need administrator rights, so
// those are built with sudo for the terminal; "My own services" (--user) can run here.
// Runs here set SYSTEMD_PAGER=cat and SYSTEMD_COLORS=0 (core/sysd.go).
"use strict";

const SD_TASKS = [
  ["status", "Check a service"], ["list", "List services"], ["control", "Start / stop"],
  ["boot", "Start at boot"], ["logs", "Read the logs"], ["timers", "Timers"],
];
const sdTask = f => (f && f.task) || "status";
const sdIs = (f, ...t) => t.includes(sdTask(f));
const sdUnit = f => ((f && f.unit) || "").trim();
// system services need sudo to change; your own (--user) services don't
const sdNeedsRoot = (o, f) => sdIs(f, "control", "boot") && !o.user;

registerCommand({
  id: "systemd", name: "systemctl & journalctl", title: "Services: check, start, stop and read their logs", os: "linux", engine: "systemctl",
  mode: "args", quote: shQuote,
  prog: ctx => sdIs(ctx.f, "logs") ? "journalctl" : (sdNeedsRoot(ctx.o, ctx.f) && !ctx.dry ? "sudo" : "systemctl"),
  runLabel: ctx => ({ control: "Run", boot: "Run", logs: "Show logs", timers: "Show", list: "Show", status: "Check" })[sdTask(ctx.f)] || "Run",
  dryLabel: () => "Check it first (status)",
  noDry: ctx => !sdIs(ctx.f, "control", "boot"),
  confirmTitle: "This changes a running service",
  about: "systemd starts and looks after the services (background programs) on most Linux systems. systemctl checks, starts, stops and enables them; journalctl reads the log (journal) where they write what they do and why they fail.",
  layout: "systemctl status UNIT · systemctl start|stop|restart UNIT · systemctl enable|disable [--now] UNIT · journalctl -u UNIT -b",
  groups: [
    { id: "who",  name: "Whose services", short: "Whose",  slot: "which",   when: (o, f) => !sdIs(f, "logs") },
    { id: "lst",  name: "Which ones",     short: "Which",  slot: "mode",    when: (o, f) => sdIs(f, "list") },
    { id: "ctl",  name: "Action",         short: "Action", slot: "details", when: (o, f) => sdIs(f, "control", "boot") },
    { id: "when", name: "When",           short: "When",   slot: "speed",   when: (o, f) => sdIs(f, "logs") },
    { id: "what", name: "What to show",   short: "Show",   slot: "output",  when: (o, f) => sdIs(f, "logs", "status") },
  ],
  fields: [
    { id: "task", kind: "seg", label: "What do you want to do?", choices: SD_TASKS },
    { id: "unit", kind: "text", dot: "dst", label: fc => sdIs(fc.f, "logs") ? "Service (blank = everything)" : "Service name", ph: "ssh, cups, NetworkManager, docker…",
      show: fc => !sdIs(fc.f, "list", "timers") },
  ],
  defaults: { task: "status", unit: "" },
  legend: [["dst", "the service", "var(--c-dst)"]],
  options: [
    { id: "user", g: "who", flag: "--user", label: "My own services (no admin needed)", type: "flag", risk: "safe",
      what: "Works on services that run as you (started at login), instead of the system's.",
      effect: "No sudo needed, so csCommandCoach can run start, stop and enable for these. System services (ssh, cups, docker…) are not --user." },

    { id: "state", g: "lst", flag: "--state / --failed", label: "Show", type: "choice", risk: "info",
      choices: [
        { v: "running", label: "Running services", what: "--state=running" },
        { v: "failed", label: "Failed services", what: "--failed: the ones that crashed or couldn't start. The first place to look when something's wrong." },
        { v: "all", label: "All loaded services", what: "--all, including stopped ones." },
        { v: "files", label: "Installed, and whether they start at boot", what: "list-unit-files: every installed service, with enabled / disabled / static." },
      ],
      what: "Which services to list.", effect: "" },

    { id: "act", g: "ctl", flag: "start / stop / restart / reload", label: "Do", type: "choice", risk: "caution", show: (o, f) => sdIs(f, "control"),
      choices: [
        { v: "start", label: "Start", what: "Starts it now. It won't start by itself after a restart unless it's enabled." },
        { v: "stop", label: "Stop", what: "Stops it now. An enabled service starts again at the next boot." },
        { v: "restart", label: "Restart", what: "Stops and starts it: the usual fix after changing its settings." },
        { v: "reload-or-restart", label: "Reload settings (or restart)", what: "Asks it to re-read its settings without stopping; restarts it if it can't." },
      ],
      what: "What to do to the service now.", effect: "Doesn't change whether it starts at boot: that's Start at boot." },
    { id: "boot", g: "ctl", flag: "enable / disable", label: "At boot", type: "choice", risk: "caution", show: (o, f) => sdIs(f, "boot"),
      choices: [
        { v: "enable", label: "Start it at every boot (enable)", what: "Creates the links that start it at boot." },
        { v: "disable", label: "Don't start it at boot (disable)", what: "Removes those links. It keeps running until stopped." },
      ],
      what: "Whether the service starts by itself when the computer starts.", effect: "" },
    { id: "now", g: "ctl", flag: "--now", label: "…and start or stop it now too", type: "flag", risk: "caution", show: (o, f) => sdIs(f, "boot"),
      what: "With enable, also starts it now; with disable, also stops it now.", effect: "Saves running start or stop separately." },

    { id: "lboot", g: "when", flag: "-b", label: "Which start-up", type: "choice", risk: "info", show: (o, f) => sdIs(f, "logs"),
      choices: [
        { v: "", label: "All the logs kept", what: "Everything in the journal." },
        { v: "0", label: "Since this start-up (-b)", what: "Only since the computer last started." },
        { v: "-1", label: "The start-up before (-b -1)", what: "The previous boot: handy after a crash or freeze. Needs a journal kept on disk (the default on Ubuntu and Fedora)." },
      ],
      what: "Limit the logs to one boot of the computer.", effect: "" },
    { id: "since", g: "when", flag: "--since", label: "Since", type: "text", risk: "info", ph: "1 hour ago", sugg: "1 hour ago", arg: v => [v], show: (o, f) => sdIs(f, "logs"),
      what: "Only entries since a time: \"1 hour ago\", \"today\", \"yesterday\", or \"2026-12-18 08:00\".", effect: "Combine with Which start-up, or use instead." },
    { id: "prio", g: "what", flag: "-p", label: "Only problems", type: "choice", risk: "info", show: (o, f) => sdIs(f, "logs"),
      choices: [
        { v: "", label: "Everything", what: "All messages." },
        { v: "warning", label: "Warnings and errors (-p warning)", what: "warning, err, crit, alert and emerg." },
        { v: "err", label: "Errors only (-p err)", what: "err and worse." },
      ],
      what: "Filter by how serious the message is.", effect: "-p err is the quickest way to see why something failed." },
    { id: "lines", g: "what", flag: "-n", label: "Last … lines", type: "text", risk: "info", ph: "100", sugg: "100", arg: v => [v], show: (o, f) => sdIs(f, "logs", "status"),
      what: "How many of the newest lines to show.", effect: "Run here, the output isn't paged, so a limit keeps it readable." },
    { id: "rev", g: "what", flag: "-r", label: "Newest first", type: "flag", risk: "safe", show: (o, f) => sdIs(f, "logs"),
      what: "Shows the newest entries at the top.", effect: "" },
    { id: "kern", g: "what", flag: "-k", label: "Kernel messages only", type: "flag", risk: "safe", show: (o, f) => sdIs(f, "logs"),
      what: "Only the kernel's messages (hardware, drivers, USB, disks): what dmesg shows.", effect: "Leave the service blank with this." },
    { id: "follow", g: "what", flag: "-f", label: "Keep watching (follow)", type: "flag", risk: "info", show: (o, f) => sdIs(f, "logs"),
      what: "Keeps showing new entries as they arrive.", effect: "Never finishes by itself: press Stop (or Ctrl+C in a terminal)." },
  ],
  presets: [
    { id: "check", name: "Check a service", desc: "Is it running? systemctl status", fields: { task: "status" }, set: { user: false, lines: "" } },
    { id: "why", name: "Why did it fail?", desc: "This boot's errors for one service.", fields: { task: "logs" }, set: { lboot: "0", prio: "err", lines: "50", rev: false, follow: false } },
    { id: "failed", name: "What's broken?", desc: "List services that failed.", fields: { task: "list" }, set: { state: "failed" } },
    { id: "restart", name: "Restart a service", desc: "After changing its settings.", fields: { task: "control" }, set: { act: "restart", user: false } },
    { id: "enable", name: "Start it at boot, and now", desc: "systemctl enable --now", fields: { task: "boot" }, set: { boot: "enable", now: true } },
    { id: "lastboot", name: "Logs from before a crash", desc: "Errors from the previous start-up.", fields: { task: "logs", unit: "" }, set: { lboot: "-1", prio: "err", lines: "100" } },
    { id: "timers", name: "Scheduled timers", desc: "What runs when (systemd's cron).", fields: { task: "timers" }, set: {} },
  ],

  ready: ctx => {
    const f = ctx.f, o = ctx.o;
    if (sdIs(f, "list", "timers", "logs")) return true;
    if (!sdUnit(f)) return false;
    return !sdNeedsRoot(o, f);
  },
  dryReady: ctx => !!sdUnit(ctx.f),
  needsText: ctx => {
    if (!sdUnit(ctx.f)) return "Type the service's name (List services shows them).";
    if (sdNeedsRoot(ctx.o, ctx.f)) return "Changing a system service needs administrator rights, so copy the command into a terminal (sudo asks for your password there). Check it first shows its status.";
    return "";
  },

  build(ctx) {
    const f = ctx.f, o = ctx.o, t = sdTask(f), u = sdUnit(f), dry = ctx.dry;
    const unit = () => ctx.pathTok(u, "dst", "@unit", "SERVICE");
    const userFlag = () => { if (o.user) ctx.a("--user", "which", "user"); };
    if (t === "logs") {
      ctx.engine = "journalctl";
      if (o.user) ctx.a("--user", "which", "user");
      if (u) { ctx.a("-u", "dst", "@u"); ctx.a(u, "dst", "@unit"); }
      if (o.kern) ctx.a("-k", "output", "kern");
      if (o.lboot === "0") ctx.a("-b", "speed", "lboot");
      else if (o.lboot === "-1") { ctx.a("-b", "speed", "lboot"); ctx.a("-1", "speed", "lboot"); }
      if ((o.since || "").trim()) { ctx.a("--since", "speed", "since"); ctx.a(o.since.trim(), "speed", "since"); }
      if (o.prio) { ctx.a("-p", "output", "prio"); ctx.a(o.prio, "output", "prio"); }
      if ((o.lines || "").trim()) { ctx.a("-n", "output", "lines"); ctx.a(o.lines.trim(), "output", "lines"); }
      if (o.rev) ctx.a("-r", "output", "rev");
      if (o.follow) ctx.a("-f", "output", "follow");
      return;
    }
    ctx.engine = "systemctl";
    if ((t === "control" || t === "boot") && dry) { // "Check it first": status, changes nothing
      userFlag(); ctx.a("status", "prog", "@sub", "added"); unit(); return;
    }
    if (sdNeedsRoot(o, f)) ctx.a("systemctl", "prog", "@sc");
    userFlag();
    switch (t) {
      case "status":
        ctx.a("status", "prog", "@sub"); unit();
        if ((o.lines || "").trim()) { ctx.a("-n", "output", "lines"); ctx.a(o.lines.trim(), "output", "lines"); }
        return;
      case "list":
        if (o.state === "files") { ctx.a("list-unit-files", "prog", "@sub"); ctx.a("--type=service", "mode", "@type"); return; }
        ctx.a("list-units", "prog", "@sub"); ctx.a("--type=service", "mode", "@type");
        if (o.state === "failed") ctx.a("--failed", "mode", "state");
        else if (o.state === "all") ctx.a("--all", "mode", "state");
        else ctx.a("--state=running", "mode", "state");
        return;
      case "timers":
        ctx.a("list-timers", "prog", "@sub"); ctx.a("--all", "mode", "@tall"); return;
      case "control":
        ctx.a(o.act || "restart", "details", "act"); unit(); return;
      case "boot":
        ctx.a(o.boot === "disable" ? "disable" : "enable", "details", "boot"); if (o.now) ctx.a("--now", "details", "now"); unit(); return;
    }
  },

  danger(ctx) {
    const f = ctx.f, o = ctx.o;
    if (sdIs(f, "control") && ["stop", "restart"].includes(o.act || "restart") && o.user)
      return [["stop a service", `${escH(sdUnit(f))} stops${(o.act || "restart") === "restart" ? " for a moment" : ""}. Anything using it is interrupted.`]];
    return [];
  },

  summary(ctx) {
    const f = ctx.f, o = ctx.o, t = sdTask(f), u = sdUnit(f) || "the service", L = [], W = [];
    const whose = o.user ? "your own" : "the system's";
    switch (t) {
      case "status":
        L.push(`Shows whether <b>${escH(u)}</b> is running, since when, whether it starts at boot, and its last few log lines. It changes nothing.`);
        L.push("Read the <b>Active:</b> line first: <i>active (running)</i> is good; <i>failed</i> means it stopped with an error (the log lines below say why); <i>inactive (dead)</i> means it's simply not running.");
        break;
      case "list":
        L.push({ running: `Lists ${whose} services that are running now.`, failed: `Lists ${whose} services that <b>failed</b>: the first place to look when something isn't working.`, all: `Lists all ${whose} loaded services, running or not.`, files: `Lists every installed service with whether it starts at boot (<i>enabled</i>), doesn't (<i>disabled</i>), or is started by something else (<i>static</i>).` }[o.state || "running"]);
        break;
      case "timers":
        L.push("Lists scheduled timers: when each one runs next (NEXT, LEFT), when it last ran (LAST, PASSED) and what it starts. Timers are systemd's version of cron jobs; the cron command shows the matching timer for a schedule.");
        break;
      case "control":
        L.push({ start: `Starts <b>${escH(u)}</b> now.`, stop: `Stops <b>${escH(u)}</b> now.`, restart: `Stops and starts <b>${escH(u)}</b>: the usual way to apply changed settings.`, "reload-or-restart": `Asks <b>${escH(u)}</b> to re-read its settings, restarting it if it can't.` }[o.act || "restart"]);
        L.push("This only affects it until the next start-up. Whether it starts by itself at boot is <b>Start at boot</b>.");
        break;
      case "boot":
        L.push(o.boot === "disable" ? `Stops <b>${escH(u)}</b> from starting by itself at boot${o.now ? ", and stops it now" : "; it keeps running until stopped or the next restart"}.` : `Makes <b>${escH(u)}</b> start by itself at every boot${o.now ? ", and starts it now" : ". It doesn't start it now: tick --now for that"}.`);
        break;
      case "logs":
        L.push(`Shows ${u === "the service" ? "the system log" : `<b>${escH(u)}</b>'s log`}${o.lboot === "0" ? " since this start-up" : o.lboot === "-1" ? " from the start-up before this one" : ""}${(o.since || "").trim() ? `, since ${escH(o.since.trim())}` : ""}${o.prio === "err" ? ", errors only" : o.prio === "warning" ? ", warnings and errors" : ""}. It changes nothing.`);
        if (o.follow) W.push(["info", "Follow (-f) never finishes by itself: press <b>Stop</b> when you've seen enough."]);
        W.push(["info", "Only see a few lines, or only your own? Reading the whole system log needs membership of the <code>systemd-journal</code> group (<code>adm</code> on Ubuntu, <code>wheel</code> on Fedora). See Help → Who can read the logs."]);
        break;
    }
    if (sdNeedsRoot(o, f)) W.push(["info", "System services need administrator rights to change, so this is written with <code>sudo</code> for a terminal. csCommandCoach can't type your password; <b>Check it first</b> runs <code>systemctl status</code>, which doesn't need it."]);
    if (u !== "the service" && /\s/.test(u)) W.push(["caution", "Service names have no spaces. List services shows the exact names."]);
    return { L, W };
  },

  explain(id) {
    return {
      "@unit": { flag: "SERVICE", label: "The service", slotColor: "var(--c-dst)", what: "Its name, with or without .service: ssh, cups, NetworkManager.", effect: "List services shows the exact names." },
      "@u": { flag: "-u", label: "This service only", slotColor: "var(--c-dst)", what: "Only log entries from this service (unit).", effect: "" },
      "@sub": { flag: "SUBCOMMAND", label: "What systemctl does", slotColor: "var(--c-dst)", what: "status, start, stop, enable, list-units…", effect: "" },
      "@sc": { flag: "systemctl", label: "Run as administrator", slotColor: "var(--c-dst)", what: "sudo runs systemctl with administrator rights, after asking for your password.", effect: "" },
      "@type": { flag: "--type=service", label: "Services only", slotColor: "var(--c-dst)", what: "systemd also manages mounts, sockets, timers and more; this shows just services.", effect: "" },
      "@tall": { flag: "--all", label: "Inactive timers too", slotColor: "var(--c-dst)", what: "Includes timers that aren't currently scheduled.", effect: "" },
    }[id];
  },
  alt: () => null,

  simulate(ctx) {
    const f = ctx.f, o = ctx.o, t = sdTask(f), u = sdUnit(f) || "cups";
    if ((t === "control" || t === "boot") && ctx.dry) return [`● ${u}.service - Example service`, "     Loaded: loaded (/usr/lib/systemd/system/" + u + ".service; enabled; preset: enabled)", "     Active: active (running) since Fri 2026-12-18 08:02:11 MST; 13h ago"];
    switch (t) {
      case "status": return [`● ${u}.service - Example service`, `     Loaded: loaded (/usr/lib/systemd/system/${u}.service; enabled; preset: enabled)`, "     Active: active (running) since Fri 2026-12-18 08:02:11 MST; 13h ago", "   Main PID: 1234 (" + u + ")", "      Tasks: 2", "     Memory: 6.1M", "", `Dec 18 08:02:11 my-computer systemd[1]: Started ${u}.service - Example service.`];
      case "list": return o.state === "failed" ? ["  UNIT                  LOAD   ACTIVE SUB    DESCRIPTION", "● backup-nas.service    loaded failed failed Nightly backup to the NAS", "", "1 loaded units listed."]
        : ["  UNIT                     LOAD   ACTIVE SUB     DESCRIPTION", "  cups.service             loaded active running CUPS Scheduler", "  NetworkManager.service   loaded active running Network Manager", "  ssh.service              loaded active running OpenBSD Secure Shell server", "", "3 loaded units listed."];
      case "timers": return ["NEXT                        LEFT     LAST                        PASSED  UNIT                 ACTIVATES", "Sat 2026-12-19 00:00:00 MST 2h 18min Fri 2026-12-18 00:00:01 MST 21h ago logrotate.timer      logrotate.service", "Sat 2026-12-19 06:31:12 MST 8h       Fri 2026-12-18 06:12:40 MST 15h ago apt-daily.timer      apt-daily.service"];
      case "control": return [`(no output: ${u} was ${({ start: "started", stop: "stopped", restart: "restarted", "reload-or-restart": "reloaded" })[o.act || "restart"]}. Check a service shows its new state.)`];
      case "boot": return o.boot === "disable" ? [`Removed "/etc/systemd/system/multi-user.target.wants/${u}.service".`] : [`Created symlink /etc/systemd/system/multi-user.target.wants/${u}.service → /usr/lib/systemd/system/${u}.service.`];
      case "logs": return [`Dec 18 21:02:11 my-computer ${u}[1234]: Starting up`, `Dec 18 21:02:12 my-computer ${u}[1234]: error: cannot open /etc/${u}/settings.conf: No such file or directory`, `Dec 18 21:02:12 my-computer systemd[1]: ${u}.service: Failed with result 'exit-code'.`];
    }
  },

  help: () => [
    { id: "sd-basics", title: "Services: start vs enable", html: `
      <h2>Services: start vs enable</h2>
      <p>A <b>service</b> is a program that runs in the background: printing (cups), remote login (ssh), networking (NetworkManager). Two separate questions:</p>
      <ul><li><b>Is it running now?</b> <code>start</code>, <code>stop</code>, <code>restart</code>.</li>
      <li><b>Does it start by itself at boot?</b> <code>enable</code>, <code>disable</code>. <code>--now</code> does both at once.</li></ul>
      <p>So a service can be enabled but stopped (it'll start next boot), or running but disabled (it won't come back after a restart).</p>` },
    { id: "sd-failed", title: "Why did my service fail?", html: `
      <h2>Why did my service fail?</h2>
      <ol><li><b>Check a service</b> (<code>systemctl status NAME</code>): the <i>Active:</i> line and the last log lines.</li>
      <li><b>Read the logs</b> for this start-up, errors only: <code>journalctl -u NAME -b -p err</code>.</li>
      <li>Fix the cause (often a typo in its settings file), then <b>Restart</b> it.</li></ol>
      <p>Changed the service's own unit file (in <code>/etc/systemd/system</code>)? Run <code>sudo systemctl daemon-reload</code> before restarting, so systemd reads the new version.</p>
      <p><b>masked</b> means start has been deliberately blocked; <code>sudo systemctl unmask NAME</code> lifts it.</p>` },
    { id: "sd-logs", title: "Who can read the logs", html: `
      <h2>Who can read the logs</h2>
      <p>Everyone can read their own programs' log entries. Reading the whole system log needs membership of the <code>systemd-journal</code> group, or <code>adm</code> on Ubuntu and Kubuntu (the first user is usually in it), or <code>wheel</code> on Fedora. Otherwise, run journalctl with <code>sudo</code> in a terminal.</p>
      <p>The previous start-up's logs (<code>-b -1</code>) are only there if the journal is kept on disk (<code>/var/log/journal</code>), the default on Ubuntu and Fedora.</p>` },
  ],
});
