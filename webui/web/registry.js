// csCommandCoach command registry.
//
// Each command lives in its own file in commands/ and calls registerCommand()
// with everything the app needs to teach it: its options (in plain language),
// presets, the input fields at the top, how to build the command line, a
// plain-English summary, safety checks, and its own help pages. The rest of the
// app (tabs, Explain panel, F1 help, terminal) is shared by every command.
"use strict";

// Colour slots. A command's option groups each use one; the command line is
// coloured to match.
const SLOTS = {
  mode: "var(--c-mode)", which: "var(--c-which)", delete: "var(--c-delete)",
  details: "var(--c-details)", speed: "var(--c-speed)", output: "var(--c-output)",
};

const COMMANDS = {};
const COMMAND_ORDER = [];

function registerCommand(c) {
  c.idx = Object.fromEntries(c.options.map(o => [o.id, o]));
  c.groupIdx = Object.fromEntries(c.groups.map(g => [g.id, g]));
  c.groups.forEach(g => { g.color = SLOTS[g.slot]; });
  COMMANDS[c.id] = c;
  COMMAND_ORDER.push(c.id);
}

// ---------- helpers shared by command modules ----------
const escH = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function baseName(p) {
  const t = String(p || "").replace(/[\\/]+$/, "");
  const i = Math.max(t.lastIndexOf("/"), t.lastIndexOf("\\"), t.lastIndexOf(":"));
  return t.slice(i + 1);
}

// bash quoting: --exclude='*.tmp' rather than '--exclude=*.tmp'
const shSafe = /^[A-Za-z0-9_./:=@,+%-]+$/;
const shQ1 = s => (s !== "" && shSafe.test(s)) ? s : "'" + s.replace(/'/g, "'\\''") + "'";
const shQuote = s => { const m = /^(--[A-Za-z][\w-]*=)(.*)$/.exec(s); return m && !shSafe.test(s) ? m[1] + shQ1(m[2]) : shQ1(s); };
// find's ( ) ; + must be escaped from the shell, the same way people type them
const findQuote = s => (s === "(" || s === ")" || s === ";") ? "\\" + s : s === "{}" ? "{}" : shQuote(s);

// Command Prompt quoting: /LOG:"C:\My Logs\copy.log" rather than "/LOG:C:\My Logs\copy.log"
const cmdQ1 = s => (s !== "" && !/[\s&()[\]{}^=;!'+,`~]/.test(s)) ? s : '"' + s + '"';
const cmdQuote = s => { const m = /^(\/[A-Za-z+]+:)(.+)$/.exec(s); return m ? m[1] + cmdQ1(m[2]) : cmdQ1(s); };

// Shared check: does a path look like the top of a drive or a home folder?
const looksLikeRoot = p => /^([A-Za-z]:\\?|\/|\/home\/[^/]+|\/home|\/media\/[^/]+\/[^/]+|\/storage|\/mnt\/[^/]+|~)$/.test(String(p || "").replace(/[\\/]+$/, "") || "/");
