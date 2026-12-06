// cron (Linux edition): run a command on a schedule, with the systemd-timer way alongside.
// Facts from crontab(5) on Ubuntu (cron 3.0pl1) and checked on a real cron daemon:
// jobs run with SHELL=/bin/sh and PATH=/usr/bin:/bin. systemd OnCalendar
// expressions checked with systemd-analyze calendar.
"use strict";

const CRON_MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const CRON_DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DOW_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MON_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SD_DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Parses one cron field into a Set of allowed numbers, or throws a plain-English error.
function cronField(raw, lo, hi, names, label) {
  const s = String(raw || "*").trim().toLowerCase();
  if (!s) return null;
  const out = new Set();
  const num = t => {
    if (names) { const i = names.indexOf(t.slice(0, 3)); if (i >= 0 && t.length === 3) return i + (lo === 1 ? 1 : 0); }
    if (!/^\d+$/.test(t)) throw new Error(`"${t}" isn't a valid ${label}`);
    let n = Number(t); if (label === "day of the week" && n === 7) n = 0;
    if (n < lo || n > hi) throw new Error(`${label} must be ${lo}–${hi} (got ${n})`);
    return n;
  };
  for (const part of s.split(",")) {
    let [range, step] = part.split("/");
    if (step !== undefined && !/^\d+$/.test(step)) throw new Error(`"/${step}" isn't a valid step in the ${label}`);
    step = step ? Number(step) : 1;
    if (step < 1) throw new Error(`the step in the ${label} must be at least 1`);
    let a, b;
    if (range === "*") { a = lo; b = hi; }
    else if (range.includes("-")) { const [x, y] = range.split("-"); a = num(x); b = num(y); if (label === "day of the week" && y === "7") b = 7; }
    else { a = num(range); b = step > 1 ? hi : a; }
    if (b < a) throw new Error(`the range ${range} in the ${label} runs backwards`);
    for (let n = a; n <= b; n += step) out.add(label === "day of the week" && n === 7 ? 0 : n);
  }
  return out;
}

function cronParts(o) {
  return ["min", "hour", "dom", "mon", "dow"].map(k => (o[k] || "").trim() || "*");
}

// Next run times, in this computer's local time.
function cronNext(parts, count) {
  const [mi, h, d, mo, w] = parts;
  const M = cronField(mi, 0, 59, null, "minute"), H = cronField(h, 0, 23, null, "hour"),
    D = cronField(d, 1, 31, null, "day of the month"), MO = cronField(mo, 1, 12, CRON_MON, "month"), W = cronField(w, 0, 7, CRON_DOW, "day of the week");
  const domR = d.trim() !== "*" && !d.trim().startsWith("*"), dowR = w.trim() !== "*" && !w.trim().startsWith("*");
  const t = new Date(); t.setSeconds(0, 0); t.setMinutes(t.getMinutes() + 1);
  const out = [];
  for (let i = 0; i < 60 * 24 * 400 && out.length < count; i++) {
    const dayOk = domR && dowR ? (D.has(t.getDate()) || W.has(t.getDay())) : (D.has(t.getDate()) && W.has(t.getDay()));
    if (MO.has(t.getMonth() + 1) && dayOk && H.has(t.getHours()) && M.has(t.getMinutes())) out.push(new Date(t));
    if (!MO.has(t.getMonth() + 1) || !dayOk) { t.setHours(0, 0, 0, 0); t.setDate(t.getDate() + 1); i += 1439; continue; }
    if (!H.has(t.getHours())) { t.setMinutes(0); t.setHours(t.getHours() + 1); i += 59; continue; }
    t.setMinutes(t.getMinutes() + 1);
  }
  return out;
}

// Plain-English wording for one field.
function cronSay(raw, unitName, names) {
  const s = (raw || "*").trim().toLowerCase();
  if (s === "*") return null;
  const nm = t => names ? names(t) : t;
  if (/^\*\/\d+$/.test(s)) return `every ${s.slice(2)} ${unitName}s`;
  const items = s.split(",").map(p => p.includes("-") ? p.split("-").map(nm).join(" to ") : nm(p));
  return items.length > 1 ? items.slice(0, -1).join(", ") + " and " + items[items.length - 1] : items[0];
}
const pad2 = n => String(n).padStart(2, "0");
function cronDescribe(parts) {
  const [mi, h, d, mo, w] = parts.map(x => x.trim().toLowerCase());
  const dayName = t => { const i = CRON_DOW.indexOf(t.slice(0, 3)); const n = i >= 0 ? i : Number(t) % 7; return DOW_FULL[n] || t; };
  const monName = t => { const i = CRON_MON.indexOf(t.slice(0, 3)); return i >= 0 ? MON_FULL[i] : MON_FULL[Number(t) - 1] || t; };
  let time;
  if (/^\d+$/.test(mi) && /^\d+$/.test(h)) time = `at ${pad2(h)}:${pad2(mi)}`;
  else if (/^\d+$/.test(mi) && h === "*") time = mi === "0" ? "every hour, on the hour" : `every hour at ${mi} minutes past`;
  else if (mi === "*" && h === "*") time = "every minute";
  else if (/^\*\/\d+$/.test(mi) && h === "*") time = `every ${mi.slice(2)} minutes`;
  else time = `at minute ${cronSay(mi, "minute") || "every"} past hour ${cronSay(h, "hour") || "every"}`.replace("hour every", "every hour");
  if (/^\d+$/.test(mi) && /^\*\/\d+$/.test(h)) time = `every ${h.slice(2)} hours, at ${pad2(mi)} minutes past`;
  else if (/^\d+$/.test(mi) && h !== "*" && !/^\d+$/.test(h)) time = `at ${pad2(mi)} minutes past hours ${cronSay(h, "hour")}`;
  const parts2 = [time];
  const dd = cronSay(d, "day"), ww = cronSay(w, "day", dayName), mm = cronSay(mo, "month", monName);
  if (dd && ww) parts2.push(`on day ${dd} of the month OR on ${ww} (either one)`);
  else if (dd) parts2.push(`on day ${dd} of the month`);
  else if (ww) parts2.push(`on ${ww}`);
  else parts2.push("every day");
  if (mm) parts2.push(`in ${mm}`);
  return parts2.join(", ");
}

// cron field -> systemd OnCalendar piece
function sdField(raw, kind) {
  const s = (raw || "*").trim().toLowerCase();
  if (s === "*") return "*";
  return s.split(",").map(p => {
    let [range, step] = p.split("/");
    const conv = t => {
      if (kind === "mon") { const i = CRON_MON.indexOf(t); return pad2(i >= 0 ? i + 1 : Number(t)); }
      if (kind === "dow") { const i = CRON_DOW.indexOf(t.slice(0, 3)); return SD_DOW[i >= 0 ? i : Number(t) % 7]; }
      return pad2(Number(t));
    };
    let r = range === "*" ? (kind === "dow" ? "*" : kind === "min" || kind === "hour" ? "00" : "01") : range.split("-").map(conv).join("..");
    return step ? `${r}/${step}` : r;
  }).join(",");
}
function toOnCalendar(o) {
  const sp = { "@hourly": "hourly", "@daily": "daily", "@weekly": "weekly", "@monthly": "monthly", "@yearly": "yearly", "@annually": "yearly" }[o.special || ""];
  if (sp) return sp;
  const [mi, h, d, mo, w] = cronParts(o);
  const dow = w === "*" ? "" : sdField(w, "dow") + " ";
  return `${dow}*-${sdField(mo, "mon")}-${sdField(d, "dom")} ${sdField(h, "hour")}:${sdField(mi, "min")}:00`;
}

function cronCommand(ctx) {
  const o = ctx.o, f = ctx.f;
  let cmd = (f.cmd || "").trim();
  if (!cmd) return "";
  if (o.cd) cmd = `cd ${shQ1(o.cd)} && ${cmd}`;
  if (o.lock) cmd = `flock -n ${shQ1("/tmp/" + (o.lockname || "cscommandcoach-job") + ".lock")} ${cmd.includes("&&") || /[|;>]/.test(cmd) ? "sh -c " + shQ1(cmd) : cmd}`;
  if (o.nice) cmd = `nice -n 10 ${cmd}`;
  if (o.log) cmd += ` >> ${shQ1(o.log)} 2>&1`;
  else if (o.quiet) cmd += " > /dev/null 2>&1";
  return cmd;
}

registerCommand({
  id: "cron", name: "cron", title: "Run a command on a schedule", os: "linux", engine: "crontab", mode: "line",
  quote: s => s,
  runLabel: "Add to my crontab", dryLabel: "Preview",
  confirmTitle: "This adds a scheduled job",
  about: "cron is the classic Linux scheduler. Each line of your crontab is five time fields (minute, hour, day of month, month, day of week) followed by a command, which cron runs whenever the time matches.",
  layout: "minute hour day-of-month month day-of-week  command",
  groups: [
    { id: "when",   name: "When",          short: "When",   slot: "mode" },
    { id: "output", name: "Output & logs", short: "Output", slot: "output" },
    { id: "safe",   name: "Running safely", short: "Safety", slot: "details" },
  ],
  fields: [
    { id: "cmd", kind: "text", dot: "dst", label: "Command to run", ph: "/usr/bin/rsync -a /home/you/Documents/ /media/you/USB/Documents", pull: ["rsync", "find"] },
  ],
  defaults: { cmd: "" },
  legend: [["dst", "command", "var(--c-dst)"]],
  options: [
    { id: "special", g: "when", flag: "@…", label: "Shortcut instead of the five fields", type: "choice", risk: "safe",
      choices: [
        { v: "", label: "Use the five time fields below", what: "You set minute, hour, day, month and weekday yourself." },
        { v: "@reboot", label: "@reboot — once at start-up", what: "Runs once when cron starts, usually at boot." },
        { v: "@hourly", label: "@hourly — every hour (0 * * * *)", what: "At minute 0 of every hour." },
        { v: "@daily", label: "@daily — every day at midnight (0 0 * * *)", what: "At 00:00 every day." },
        { v: "@weekly", label: "@weekly — Sundays at midnight (0 0 * * 0)", what: "At 00:00 every Sunday." },
        { v: "@monthly", label: "@monthly — the 1st at midnight (0 0 1 * *)", what: "At 00:00 on the first day of each month." },
        { v: "@yearly", label: "@yearly — 1 January at midnight", what: "At 00:00 on 1 January." },
      ],
      what: "cron's special strings replace all five time fields with one word.", effect: "When one is chosen, the five fields below are ignored." },
    { id: "min", g: "when", flag: "minute", label: "Minute (0–59)", type: "text", risk: "info", ph: "0", sugg: "0", arg: v => [v], when: o => !o.special, whenText: "Not used with an @ shortcut",
      what: "Which minute of the hour. * means every minute; */15 every 15 minutes; 0,30 on the hour and half past.",
      effect: "Leaving this as * makes the job run every single minute during the matching hours, a common accident." },
    { id: "hour", g: "when", flag: "hour", label: "Hour (0–23)", type: "text", risk: "info", ph: "2", sugg: "2", arg: v => [v], when: o => !o.special, whenText: "Not used with an @ shortcut",
      what: "Which hour, on a 24-hour clock. 9-17 means 9 am to 5 pm; */2 every two hours.",
      effect: "cron uses this computer's clock and time zone." },
    { id: "dom", g: "when", flag: "day", label: "Day of the month (1–31)", type: "text", risk: "info", ph: "*", sugg: "1", arg: v => [v], when: o => !o.special, whenText: "Not used with an @ shortcut",
      what: "Which day of the month. 1 is the first; 1,15 the 1st and 15th.",
      effect: "Trap: if you set both this and the day of the week, cron runs when EITHER matches, not both." },
    { id: "mon", g: "when", flag: "month", label: "Month (1–12 or jan–dec)", type: "text", risk: "info", ph: "*", sugg: "1", arg: v => [v], when: o => !o.special, whenText: "Not used with an @ shortcut",
      what: "Which month. Numbers or the first three letters of the name.", effect: "* means every month." },
    { id: "dow", g: "when", flag: "weekday", label: "Day of the week (0–7 or sun–sat)", type: "text", risk: "info", ph: "*", sugg: "1-5", arg: v => [v], when: o => !o.special, whenText: "Not used with an @ shortcut",
      what: "Which day of the week. 0 and 7 are both Sunday; 1-5 is Monday to Friday; names like mon,wed,fri work too.",
      effect: "Trap: combined with a day of the month, cron runs on either one." },

    { id: "log", g: "output", flag: ">> log 2>&1", label: "Save output to a log file", type: "text", risk: "safe", ph: "/home/you/cron-backup.log", sugg: "",
      arg: v => [v],
      what: "Adds  >> file 2>&1  so normal output and errors are appended to a file you can read later.",
      effect: "Without it, cron emails the output to you if this computer has mail set up; on most desktops it's simply lost, which makes failures hard to spot." },
    { id: "quiet", g: "output", flag: "> /dev/null 2>&1", label: "Throw output away", type: "flag", risk: "info", when: o => !o.log, whenText: "Not used when a log file is set",
      what: "Discards everything the command prints, including errors.", effect: "Quiet, but you won't know if it fails. A log file is usually better." },

    { id: "cd", g: "safe", flag: "cd … &&", label: "Start in this folder", type: "text", risk: "safe", ph: "/home/you/projects", arg: v => [v],
      what: "Changes to this folder before running the command. cron otherwise starts in your home folder.",
      effect: "Needed when the command uses relative paths." },
    { id: "lock", g: "safe", flag: "flock -n", label: "Don't start if the last run is still going", type: "flag", risk: "safe",
      what: "Wraps the command in flock -n with a lock file in /tmp, so a new run is skipped while the previous one is still working.",
      effect: "Stops overlapping copies when a job sometimes runs longer than the gap between runs." },
    { id: "nice", g: "safe", flag: "nice -n 10", label: "Run at lower priority", type: "flag", risk: "safe",
      what: "Starts the command with a lower CPU priority.", effect: "The computer stays responsive while a big job runs." },
  ],
  presets: [
    { id: "nightly", name: "Every night at 2:30", desc: "02:30 every day, output to a log.", set: { min: "30", hour: "2", dom: "*", mon: "*", dow: "*", lock: true } },
    { id: "q15", name: "Every 15 minutes", desc: "*/15 * * * *", set: { min: "*/15", hour: "*", dom: "*", mon: "*", dow: "*", lock: true } },
    { id: "weekdays", name: "Weekdays at 8:30", desc: "Monday to Friday at 08:30.", set: { min: "30", hour: "8", dom: "*", mon: "*", dow: "1-5" } },
    { id: "sunday", name: "Sundays at 3:15", desc: "Weekly on Sunday at 03:15.", set: { min: "15", hour: "3", dom: "*", mon: "*", dow: "0" } },
    { id: "monthly", name: "1st of the month", desc: "04:00 on the first day of each month.", set: { min: "0", hour: "4", dom: "1", mon: "*", dow: "*" } },
    { id: "reboot", name: "At start-up", desc: "@reboot: once when the computer starts.", set: { special: "@reboot" } },
  ],
  ready: ctx => !!(ctx.f.cmd || "").trim(),
  needsText: "Type the command to schedule, or use one you built.",

  build(ctx) {
    const o = ctx.o;
    if (o.special) ctx.t(o.special, "mode", "special");
    else {
      const ids = ["min", "hour", "dom", "mon", "dow"];
      cronParts(o).forEach((v, i) => ctx.t(v, "mode", ids[i]));
    }
    const raw = (ctx.f.cmd || "").trim();
    let cmd = cronCommand(ctx).replace(/%/g, "\\%");
    if (!raw) ctx.t("COMMAND", "dst missing", "@cmd");
    else {
      const logIdx = o.log ? cmd.lastIndexOf(" >> ") : o.quiet ? cmd.lastIndexOf(" > /dev/null") : -1;
      if (logIdx > 0) { ctx.t(cmd.slice(0, logIdx), "dst", "@cmd"); ctx.t(cmd.slice(logIdx + 1), "output", o.log ? "log" : "quiet"); }
      else ctx.t(cmd, "dst", "@cmd");
    }
    const sched = o.special || cronParts(o).join(" ");
    ctx.setLine(raw ? sched + " " + cmd : "");
  },

  danger(ctx) {
    return [["crontab", "Adds this line to your personal crontab, so it runs on its schedule from now on. Your current crontab is backed up first, nothing in it is changed, and you can remove the line later with crontab -e."]];
  },

  summary(ctx) {
    const o = ctx.o, f = ctx.f, L = [], W = [];
    const raw = (f.cmd || "").trim();
    if (o.special === "@reboot") L.push("Runs once each time the computer starts (when cron starts).");
    else if (o.special) L.push(`Runs ${{ "@hourly": "every hour, on the hour", "@daily": "every day at midnight", "@weekly": "every Sunday at midnight", "@monthly": "at midnight on the 1st of each month", "@yearly": "at midnight on 1 January" }[o.special]}.`);
    let parts = null;
    if (!o.special) {
      parts = cronParts(o);
      try {
        L.push("Runs " + cronDescribe(parts) + ".");
        const next = cronNext(parts, 3);
        if (next.length) L.push("Next runs (this computer's time): " + next.map(d => d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })).join(" · "));
        else W.push(["danger", "This schedule never matches a real date (for example 31 February), so it would never run."]);
      } catch (e) { W.push(["danger", "The schedule has a mistake: " + escH(e.message) + "."]); }
      const [mi, h, d, , w] = parts;
      if (mi === "*") W.push(["caution", "The minute is *, so this runs every minute of the matching hours. Usually you want a number, like 0."]);
      if (d !== "*" && !d.startsWith("*") && w !== "*" && !w.startsWith("*")) W.push(["caution", "Both the day of the month and the day of the week are set, so cron runs when EITHER matches (for example, every Friday as well as the 1st). That's cron's documented rule, and it surprises almost everyone."]);
      if (/^\d+$/.test(h) && Number(h) === 2) W.push(["info", "On the nights the clocks change, times between 2:00 and 2:59 can be skipped (spring) or run twice (fall), as cron's manual explains. Choose another hour if that matters."]);
    }
    if (raw) {
      L.push(`Command: <code>${escH(cronCommand(ctx))}</code>`);
      const first = raw.replace(/^(sudo\s+)/, "").split(/\s+/)[0];
      if (!first.includes("/") && !/^(cd|echo|test|\[|true|false|sh|bash)$/.test(first))
        W.push(["caution", `cron runs jobs with a short PATH (just /usr/bin and /bin, checked on Ubuntu's cron), so "${escH(first)}" may not be found if it lives elsewhere, such as /usr/local/bin or ~/.local/bin. Use the full path: in a terminal, <code>command -v ${escH(first)}</code> prints it.`]);
      if (raw.includes("%")) W.push(["info", "In a crontab, % means 'new line', so csCommandCoach writes each % as \\%. (date +%F becomes date +\\%F.)"]);
      if (/^sudo\b/.test(raw)) W.push(["danger", "sudo can't ask for your password inside cron, so the job will fail. Jobs that need root belong in root's crontab (sudo crontab -e)."]);
      if (!o.log && !o.quiet) W.push(["info", "There's no log file, so the output goes to local mail, which most desktops don't read. Add a log file in the Output tab to see what happened."]);
    }
    W.push(["info", "cron doesn't catch up on runs missed while the computer was off or asleep. The systemd timer version (below) can, with Persistent=true."]);
    return { L, W };
  },

  explain(id, ctx) {
    return {
      "@cmd": { flag: "COMMAND", label: "The command", slotColor: "var(--c-dst)", what: "Everything after the five time fields is the command, run by /bin/sh from your home folder.", effect: "Use full paths, and remember cron has none of your terminal's settings (no aliases, a short PATH)." },
    }[id];
  },

  alt(ctx) {
    const o = ctx.o, cmd = cronCommand(ctx) || "/path/to/command", name = "cscoach-job";
    const when = o.special === "@reboot" ? "OnBootSec=1min" : `OnCalendar=${toOnCalendar(o)}\nPersistent=true`;
    const code = `# ~/.config/systemd/user/${name}.service
[Unit]
Description=Scheduled job from csCommandCoach

[Service]
Type=oneshot
ExecStart=/bin/sh -c ${shQ1(cmd)}

# ~/.config/systemd/user/${name}.timer
[Unit]
Description=Schedule for ${name}

[Timer]
${when}

[Install]
WantedBy=timers.target

# then, in a terminal:
systemctl --user daemon-reload
systemctl --user enable --now ${name}.timer
systemctl --user list-timers`;
    const [, , d, , w] = cronParts(o);
    const both = !o.special && d !== "*" && w !== "*";
    return { title: "The systemd timer way", code,
      notes: "systemd timers are the modern alternative to cron. Persistent=true runs a job that was missed while the computer was off, and journalctl --user -u " + name + " shows its output. User timers run while you're logged in unless you enable lingering (loginctl enable-linger)." +
        (both ? " Note: in OnCalendar a weekday and a date must BOTH match, unlike cron's either-or." : "") + (o.special === "@reboot" ? " OnBootSec runs the job a minute after the timer starts." : " Check the schedule with: systemd-analyze calendar '" + toOnCalendar(o) + "'.") };
  },

  help: info => [
    { id: "cron-fields", title: "The five time fields", html: `
      <h2>The five time fields</h2>
      <pre>┌ minute (0–59)
│ ┌ hour (0–23)
│ │ ┌ day of the month (1–31)
│ │ │ ┌ month (1–12 or jan–dec)
│ │ │ │ ┌ day of the week (0–7 or sun–sat; 0 and 7 are Sunday)
│ │ │ │ │
30 2 * * *  /usr/bin/backup-script</pre>
      <p><code>*</code> means every value. <code>1-5</code> is a range (inclusive), <code>1,15</code> a list, and <code>*/15</code> a step: every 15th value. Shortcuts like <code>@daily</code> and <code>@reboot</code> replace all five fields.</p>` },
    { id: "cron-traps", title: "Why cron jobs fail", html: `
      <h2>Why cron jobs "don't work"</h2>
      <ul>
        <li><b>A short PATH.</b> cron runs jobs with <code>PATH=/usr/bin:/bin</code> and <code>/bin/sh</code> (we checked on Ubuntu's cron), not your terminal's settings. Use full paths; <code>command -v rsync</code> prints one.</li>
        <li><b>% means new line.</b> In a crontab, <code>%</code> becomes a line break unless written <code>\\%</code>. csCommandCoach escapes it for you.</li>
        <li><b>Either day.</b> If both the day of the month and the day of the week are set, the job runs when <i>either</i> matches.</li>
        <li><b>Lost output.</b> Output is emailed if mail is set up; otherwise it's lost. Add <code>&gt;&gt; file 2&gt;&amp;1</code> to keep a log.</li>
        <li><b>No catching up.</b> Runs missed while the computer is off don't happen later.</li>
        <li><b>Clock changes.</b> Times that don't exist on the night clocks go forward never match; times that happen twice run twice.</li>
        <li><b>sudo can't ask for a password</b> inside cron. Root's jobs go in <code>sudo crontab -e</code>.</li>
      </ul>` },
    { id: "cron-manage", title: "Managing your crontab", html: `
      <h2>Managing your crontab</h2>
      <table><tr><td><code>crontab -l</code></td><td>list your jobs</td></tr>
        <tr><td><code>crontab -e</code></td><td>edit them (opens an editor)</td></tr>
        <tr><td><code>crontab -r</code></td><td><b>deletes your whole crontab without asking</b>, and r is right next to e on the keyboard</td></tr></table>
      <p><b>Add to my crontab</b> in csCommandCoach never edits or removes existing lines. It saves a backup of your current crontab in <code>~/.config/cscommandcoach/crontab-backups/</code>, then adds your line with a dated comment above it. <b>Preview</b> shows the result without changing anything. If the exact line is already there, nothing is added.</p>` },
    { id: "cron-systemd", title: "cron or systemd timers?", html: `
      <h2>cron or systemd timers?</h2>
      <p>systemd timers do the same job with two small files: a <i>.service</i> saying what to run and a <i>.timer</i> saying when. They can catch up on missed runs (<code>Persistent=true</code>), log to the journal, and be checked with <code>systemctl --user list-timers</code>. The panel on the right shows the timer for your schedule.</p>
      <p>The calendar format differs: <code>Mon..Fri *-*-* 08:30:00</code> instead of <code>30 8 * * 1-5</code>. One real difference: when a weekday and a date are both given, systemd needs both to match, while cron accepts either. Test any expression with <code>systemd-analyze calendar</code>.</p>` },
  ],
});
