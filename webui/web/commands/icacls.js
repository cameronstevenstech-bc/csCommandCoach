// ICACLS (Windows edition): view, back up and change NTFS permissions, with the PowerShell way.
// From Microsoft's icacls reference (learn.microsoft.com, windows-commands/icacls).
"use strict";

const ICACLS_PERMS = {
  F: ["Full control", "FullControl", "Everything, including changing permissions and taking ownership."],
  M: ["Modify", "Modify", "Read, write, run and delete, but not change permissions."],
  RX: ["Read & run", "ReadAndExecute", "Open files and run programs, but not change them."],
  R: ["Read only", "Read", "Open and read, nothing else."],
  W: ["Write only", "Write", "Create and write, without reading."],
  D: ["Delete", "Delete", "Delete the item."],
};
const ICACLS_SIDS = { "Everyone": "*S-1-1-0", "Users": "*S-1-5-32-545", "Administrators": "*S-1-5-32-544", "Authenticated Users": "*S-1-5-11", "SYSTEM": "*S-1-5-18" };
const ICACLS_INH = {
  "": ["This item only", "None", "None"],
  "(OI)(CI)": ["This folder, its sub-folders and files", "ContainerInherit, ObjectInherit", "None"],
  "(CI)": ["This folder and its sub-folders", "ContainerInherit", "None"],
  "(OI)": ["This folder and its files", "ObjectInherit", "None"],
  "(OI)(CI)(IO)": ["Only the sub-folders and files (not this folder)", "ContainerInherit, ObjectInherit", "InheritOnly"],
};

function icaclsWho(ctx) {
  const u = (ctx.f.user || "").trim();
  return ctx.o.sid && ICACLS_SIDS[u] ? ICACLS_SIDS[u] : u;
}
function icaclsAce(ctx) {
  const o = ctx.o, perm = o.perm || "M", inh = o.inh ?? "(OI)(CI)", np = o.np && inh ? "(NP)" : "";
  return `${icaclsWho(ctx)}:${inh}${np}${perm}`;
}

registerCommand({
  id: "icacls", name: "ICACLS", title: "View, back up and change permissions", os: "windows", engine: "icacls", mode: "args",
  quote: cmdQuote,
  dryLabel: "Show current permissions",
  confirmTitle: "This changes Windows permissions",
  about: "ICACLS shows and changes the permissions (access control lists) on files and folders: who can read, change or delete them. It's built into Windows and replaced the older CACLS command.",
  layout: "icacls PATH [/grant[:r] User:Rights | /deny … | /remove … | /reset | /inheritance:e|d|r | /setowner … | /save file] [/T] [/C] [/L] [/Q]",
  groups: [
    { id: "action", name: "What to do",          short: "Action", slot: "delete" },
    { id: "rights", name: "Rights & inheritance", short: "Rights", slot: "details" },
    { id: "scope",  name: "Scope & output",       short: "Scope",  slot: "which" },
  ],
  fields: [
    { id: "path", kind: "path", dot: "src", label: "File or folder", browse: "Choose the file or folder", ph: () => "C:\\Shared\\Projects" },
    { id: "user", kind: "text", dot: "dst", label: "User or group (e.g. Users, Administrators, Everyone, or DOMAIN\\name)", ph: "Users" },
  ],
  defaults: { path: "", user: "Users" },
  legend: [["src", "file or folder", "var(--c-src)"], ["dst", "user and rights", "var(--c-dst)"]],
  options: [
    { id: "act", g: "action", flag: "/grant /deny …", label: "Action", type: "choice", risk: "caution",
      choices: [
        { v: "", label: "Show permissions (no change)", what: "Lists who has which rights. Changes nothing." },
        { v: "save", label: "/save — back up permissions to a file", what: "Writes the permissions of the folder's contents to a file you can /restore later. Changes nothing." },
        { v: "grant", label: "/grant — add rights", what: "Adds rights for the user, on top of any they already have." },
        { v: "grant:r", label: "/grant:r — set rights (replace)", what: "Replaces the user's existing explicit rights with these." },
        { v: "deny", label: "/deny — explicitly deny rights", what: "Adds a deny entry, and removes the same rights from the user's explicit grants." },
        { v: "remove", label: "/remove — take the user off the list", what: "Removes all entries for the user (or only grants with :g, only denies with :d)." },
        { v: "inheritance", label: "/inheritance — turn inheriting on or off", what: "Controls whether permissions flow down from the parent folder." },
        { v: "reset", label: "/reset — back to inherited defaults", what: "Replaces the permissions with the ones inherited from the parent folder." },
        { v: "setowner", label: "/setowner — change the owner", what: "Makes the user the owner. Usually needs administrator rights." },
        { v: "restore", label: "/restore — apply a saved backup", what: "Applies permissions saved earlier with /save. The path must be the folder the backup was made from." },
      ],
      what: "ICACLS does one thing per run: show, back up, or change permissions.", effect: "Back up with /save before big changes; it's the undo button Windows doesn't otherwise give you." },
    { id: "aclfile", g: "action", flag: "aclfile", label: "Backup file for /save or /restore", type: "text", risk: "safe", ph: "C:\\Backups\\projects-perms.txt", sugg: "C:\\Backups\\perms.txt",
      arg: v => [v], when: o => o.act === "save" || o.act === "restore", whenText: "Used with /save and /restore",
      what: "Where the permissions backup is written to, or read from.", effect: "Keep it somewhere safe: it's how you undo a permissions change." },
    { id: "inhmode", g: "action", flag: "/inheritance:", label: "Inheritance setting", type: "choice", risk: "caution", when: o => o.act === "inheritance", whenText: "Used with /inheritance",
      choices: [
        { v: "e", label: "e — enable (inherit from the parent again)", what: "Turns inheritance back on." },
        { v: "d", label: "d — disable, keep copies of the inherited rights", what: "Stops inheriting, but copies the current inherited entries so nobody loses access." },
        { v: "r", label: "r — disable and REMOVE inherited rights", what: "Stops inheriting and deletes the inherited entries; only explicit entries remain. Can lock everyone out." },
      ],
      what: "e enables inheritance; d disables it and copies the inherited entries; r disables it and removes them.",
      effect: "Microsoft's reference page calls this /inheritancelevel, but working examples (including on Microsoft's own forums) use /inheritance:e|d|r, which is what csCommandCoach writes." },
    { id: "rmkind", g: "action", flag: "/remove[:g|:d]", label: "What to remove", type: "choice", risk: "caution", when: o => o.act === "remove", whenText: "Used with /remove",
      choices: [
        { v: "", label: "/remove — every entry for the user", what: "Both grants and denies." },
        { v: ":g", label: "/remove:g — only grants", what: "Just the rights granted to the user." },
        { v: ":d", label: "/remove:d — only denies", what: "Just the deny entries." },
      ],
      what: "Which of the user's entries to take off the list.", effect: "The user may still have access through a group they belong to." },

    { id: "perm", g: "rights", flag: "F M RX R W D", label: "Rights", type: "choice", risk: "info", when: o => /^(grant|grant:r|deny)$/.test(o.act || ""), whenText: "Used with /grant and /deny",
      choices: Object.entries(ICACLS_PERMS).map(([k, [n, , w]]) => ({ v: k, label: `${k} — ${n}`, what: w })),
      what: "The basic rights: F full, M modify, RX read and run, R read, W write, D delete.", effect: "M is the usual choice for people who work with the files; F also lets them change permissions." },
    { id: "inh", g: "rights", flag: "(OI)(CI)", label: "Applies to", type: "choice", risk: "info", when: o => /^(grant|grant:r|deny)$/.test(o.act || ""), whenText: "Used with /grant and /deny",
      choices: Object.entries(ICACLS_INH).map(([k, [n]]) => ({ v: k, label: (k || "(none)") + " — " + n, what: n + "." })),
      what: "Inheritance flags, for folders: (OI) object inherit passes the entry to files, (CI) container inherit passes it to sub-folders, and (IO) inherit only skips the folder itself.",
      effect: "Without (OI)(CI), rights on a folder don't reach the files inside it — a common reason 'it didn't work'." },
    { id: "np", g: "rights", flag: "(NP)", label: "Only one level down", type: "flag", risk: "info", when: o => /^(grant|grant:r|deny)$/.test(o.act || "") && !!(o.inh ?? "(OI)(CI)"), whenText: "Used with inheritance flags",
      what: "Don't propagate: the entry reaches the folder's direct children but not deeper.", effect: "Rarely needed." },
    { id: "sid", g: "rights", flag: "*S-1-…", label: "Use the account's SID (any language Windows)", type: "flag", risk: "safe",
      what: "Writes common accounts as SIDs, e.g. *S-1-5-32-545 for Users, *S-1-1-0 for Everyone. The * marks a SID.",
      effect: "Account names are translated on non-English Windows (Users is 'Benutzer' in German), so SIDs make a command work everywhere." },

    { id: "T", g: "scope", flag: "/T", label: "Include everything inside (sub-folders and files)", type: "flag", risk: "caution",
      what: "Applies the action to the folder and everything below it.", effect: "On a big folder this touches thousands of items; on C:\\ or C:\\Users it can break Windows or lock you out." },
    { id: "C", g: "scope", flag: "/C", label: "Keep going after errors", type: "flag", risk: "safe",
      what: "Carries on when a file can't be changed, still showing the errors.", effect: "Without it, icacls stops at the first error." },
    { id: "L", g: "scope", flag: "/L", label: "Work on the link itself", type: "flag", risk: "safe",
      what: "Acts on a symbolic link instead of the file or folder it points to.", effect: "Only matters for links." },
    { id: "Q", g: "scope", flag: "/Q", label: "Quiet", type: "flag", risk: "safe",
      what: "Hides the 'processed file' success messages.", effect: "Errors are still shown." },
  ],
  presets: [
    { id: "view", name: "Show permissions", desc: "List who can do what. Changes nothing.", set: { act: "" } },
    { id: "backup", name: "Back up permissions", desc: "Save the folder's permissions to a file (with /T).", set: { act: "save", aclfile: "C:\\Backups\\perms.txt", T: true, C: true } },
    { id: "modify", name: "Let Users modify a folder", desc: "Users: Modify on the folder, sub-folders and files.", fields: { user: "Users" }, set: { act: "grant", perm: "M", inh: "(OI)(CI)", T: true, C: true } },
    { id: "readonly", name: "Make it read-only for Users", desc: "Replace Users' rights with Read & run.", danger: true, fields: { user: "Users" }, set: { act: "grant:r", perm: "RX", inh: "(OI)(CI)", T: true, C: true } },
    { id: "reset", name: "Reset to inherited", desc: "Throw away custom permissions; inherit from the parent.", danger: true, set: { act: "reset", T: true, C: true } },
  ],
  ready: ctx => !!(ctx.f.path || "").trim() && (/^(grant|grant:r|deny|remove|setowner)$/.test(ctx.o.act || "") ? !!(ctx.f.user || "").trim() : true) && (/^(save|restore)$/.test(ctx.o.act || "") ? !!ctx.o.aclfile : true),
  needsText: "Choose a file or folder (and a user, for changes).",

  build(ctx) {
    const o = ctx.o, f = ctx.f, act = ctx.dry ? "" : (o.act || "");
    let path = (f.path || "").trim().replace(/\\+$/, "");
    if (/^[A-Za-z]:$/.test(path)) path += "\\";
    if (act === "save" && path && !/\*$/.test(path)) path += "\\*";      // Microsoft's own example: icacls c:\windows\* /save aclfile /t
    ctx.pathTok(path, "src", "@path", "PATH");
    const who = icaclsWho(ctx);
    if (act === "grant" || act === "grant:r" || act === "deny") { ctx.a("/" + act, "delete", "act"); ctx.a(icaclsAce(ctx), "dst", "@ace"); }
    if (act === "remove") { ctx.a("/remove" + (o.rmkind || ""), "delete", "act"); ctx.a(who || "USER", "dst", "@ace"); }
    if (act === "setowner") { ctx.a("/setowner", "delete", "act"); ctx.a(who || "USER", "dst", "@ace"); }
    if (act === "reset") ctx.a("/reset", "delete", "act");
    if (act === "inheritance") ctx.a("/inheritance:" + (o.inhmode || "d"), "delete", "act");
    if (act === "save" || act === "restore") { ctx.a("/" + act, act === "restore" ? "delete" : "mode", "act"); ctx.a(o.aclfile || "ACLFILE", "mode", "aclfile"); }
    const scoped = act !== "restore";
    if (o.T && scoped && act !== "") ctx.a("/T", "which", "T");
    if (ctx.dry && o.T) ctx.a("/T", "which", "T");
    for (const k of ["C", "L", "Q"]) if (o[k] && (act !== "" || k === "L" || k === "C")) ctx.a("/" + k, "which", k);
  },

  danger(ctx) {
    const o = ctx.o, act = o.act || "", who = icaclsWho(ctx) || "the user";
    const msg = {
      "grant:r": `Replaces ${who}'s explicit rights${o.T ? " on everything inside" : ""}. Rights they had before may be lost.`,
      deny: `Denies ${who} — and denials win over grants, so this can lock people (including you) out.`,
      remove: `Removes ${who} from the permissions${o.T ? " of everything inside" : ""}.`,
      reset: `Throws away all custom permissions${o.T ? " on everything inside" : ""} and uses the inherited ones.`,
      inheritance: o.inhmode === "r" ? "Stops inheriting AND removes the inherited entries; if no explicit entries remain, nobody can open it." : o.inhmode === "e" ? "Turns inheritance back on, adding the parent's entries." : "Stops inheriting (the current inherited entries are kept as copies).",
      setowner: `Makes ${who} the owner${o.T ? " of everything inside" : ""}.`,
      restore: "Overwrites the current permissions with the ones in the backup file.",
      grant: `Adds rights for ${who}${o.T ? " on everything inside" : ""}.`,
    }[act];
    return msg ? [["icacls /" + act, msg]] : [];
  },

  summary(ctx) {
    const o = ctx.o, f = ctx.f, L = [], W = [], act = o.act || "";
    const path = (f.path || "").trim() || "the path", who = (f.user || "").trim() || "the user";
    const scope = o.T ? " and everything inside it" : "";
    const perm = ICACLS_PERMS[o.perm || "M"], inh = ICACLS_INH[o.inh ?? "(OI)(CI)"];
    switch (act) {
      case "": L.push(`Shows the permissions on <b>${escH(path)}</b>${o.T ? " and everything inside it" : ""}. Nothing is changed.`);
        L.push("Reading the output: <code>(F)</code> full, <code>(M)</code> modify, <code>(RX)</code> read & run; <code>(I)</code> means inherited from the parent, <code>(OI)(CI)</code> means it's passed down."); break;
      case "save": L.push(`Saves the permissions of everything in <b>${escH(path)}</b>${o.T ? " and its sub-folders" : ""} to <code>${escH(o.aclfile || "the backup file")}</code>. Nothing is changed.`); break;
      case "restore": L.push(`Applies the permissions saved in <code>${escH(o.aclfile || "the backup file")}</code> to the matching items in <b>${escH(path)}</b>.`); W.push(["info", "Use the folder you ran /save on (without the \\*), since the backup stores names relative to it."]); break;
      case "grant": case "grant:r": case "deny":
        L.push(`${act === "deny" ? "Denies" : act === "grant:r" ? "Sets" : "Gives"} <b>${escH(who)}</b> ${act === "deny" ? "the" : ""} <b>${escH(perm[0])}</b> rights${act === "deny" ? "" : ""} on <b>${escH(path)}</b>${scope}: ${escH(perm[2].charAt(0).toLowerCase() + perm[2].slice(1))}`);
        L.push(`Applies to: ${escH(inh[0].toLowerCase())}${o.np ? ", one level down only" : ""}.`);
        L.push(act === "grant" ? "Added on top of any rights the user already has." : act === "grant:r" ? "Replaces the user's existing explicit rights." : "The same rights are removed from the user's explicit grants.");
        if (act === "deny") W.push(["danger", "Windows checks explicit denials before grants, so a deny overrides access the user gets any other way, including through groups. Denying Everyone or Users also denies you. Removing a grant is usually safer than adding a deny."]);
        if (!(o.inh ?? "(OI)(CI)")) W.push(["info", "'This item only': on a folder, the files inside won't get these rights. Use (OI)(CI) to pass them down."]);
        break;
      case "remove": L.push(`Removes ${{ "": "every entry", ":g": "the granted rights", ":d": "the deny entries" }[o.rmkind || ""]} for <b>${escH(who)}</b> on <b>${escH(path)}</b>${scope}.`); W.push(["info", "The user may still have access through a group, such as Users or Everyone."]); break;
      case "inheritance": L.push({ e: "Turns inheritance back on, so permissions flow down from the parent folder again.", d: "Stops inheriting from the parent, keeping copies of the current inherited entries.", r: "Stops inheriting and removes the inherited entries." }[o.inhmode || "d"] + ` (on <b>${escH(path)}</b>${scope}).`);
        if (o.inhmode === "r") W.push(["danger", "With /inheritance:r, anyone who only had inherited access loses it. Check there are explicit entries for the people (and SYSTEM / Administrators) who still need access, and back up first."]); break;
      case "reset": L.push(`Replaces the permissions on <b>${escH(path)}</b>${scope} with the defaults inherited from its parent folder.`); break;
      case "setowner": L.push(`Makes <b>${escH(who)}</b> the owner of <b>${escH(path)}</b>${scope}.`); W.push(["info", "Changing owners usually needs an administrator Command Prompt."]); break;
    }
    if (act && act !== "save" && act !== "") W.push(["caution", "Back up first: choose 'Back up permissions' (/save) and keep the file. ICACLS changes can't otherwise be undone, and Windows has no Recycle Bin for permissions."]);
    if (o.T && /^[A-Za-z]:\\?$|^[A-Za-z]:\\(windows|program files|users)\\?$/i.test((f.path || "").trim()) && act && act !== "save")
      W.push(["danger", "/T on a drive or a system folder (Windows, Program Files, Users) changes permissions on everything Windows itself relies on. Use a specific folder."]);
    if (o.sid && ICACLS_SIDS[(f.user || "").trim()]) L.push(`<code>${escH(f.user.trim())}</code> is written as its SID <code>${ICACLS_SIDS[f.user.trim()]}</code>, which works on any language of Windows.`);
    else if (o.sid && (f.user || "").trim()) W.push(["info", `csCommandCoach only knows the SIDs of common accounts (${Object.keys(ICACLS_SIDS).join(", ")}).`]);
    return { L, W };
  },

  explain(id, ctx) {
    return {
      "@path": { flag: "PATH", label: "File or folder", slotColor: "var(--c-src)", what: "What to show or change. Wildcards work, e.g. C:\\Data\\* for everything in a folder.", effect: "/save uses a \\* path, as in Microsoft's own example, so it saves the folder's contents." },
      "@ace": { flag: "User:Rights", label: "Who, and what they may do", slotColor: "var(--c-dst)", what: "The user or group, a colon, then the inheritance flags and rights, e.g. Users:(OI)(CI)M.", effect: "Names with spaces are quoted: \"Authenticated Users:(OI)(CI)RX\"." },
    }[id];
  },

  powershell(ctx) {
    const o = ctx.o, f = ctx.f, act = o.act || "";
    const q = s => "'" + String(s || "").replace(/'/g, "''") + "'";
    const path = (f.path || "C:\\Shared\\Projects").trim(), who = (f.user || "Users").trim();
    const perm = ICACLS_PERMS[o.perm || "M"], inh = ICACLS_INH[o.inh ?? "(OI)(CI)"];
    const prop = o.np && (o.inh ?? "(OI)(CI)") ? (inh[2] === "None" ? "NoPropagateInherit" : inh[2] + ", NoPropagateInherit") : inh[2];
    let code = "", extra = "";
    switch (act) {
      case "": code = `Get-Acl -Path ${q(path)} | Format-List Owner, AccessToString`; break;
      case "save": code = `Get-ChildItem -Path ${q(path)}${o.T ? " -Recurse" : ""} | ForEach-Object {\n    [pscustomobject]@{ Path = $_.FullName; Sddl = (Get-Acl $_.FullName).Sddl }\n} | Export-Csv -Path ${q(o.aclfile || "C:\\Backups\\perms.csv")} -NoTypeInformation`; extra = "PowerShell has no single /save; this exports each item's permissions (as SDDL text) to a CSV file. "; break;
      case "grant": case "grant:r": case "deny":
        code = `$acl  = Get-Acl -Path ${q(path)}\n$rule = New-Object System.Security.AccessControl.FileSystemAccessRule(\n    ${q(who)}, ${q(perm[1])}, ${q(inh[1])}, ${q(prop)}, ${q(act === "deny" ? "Deny" : "Allow")})\n$acl.${act === "grant:r" ? "SetAccessRule" : "AddAccessRule"}($rule)\nSet-Acl -Path ${q(path)} -AclObject $acl -WhatIf`;
        extra = (act === "grant:r" ? "SetAccessRule replaces the user's existing rule, like /grant:r. " : "") + (o.T ? "/T has no single switch in PowerShell; loop with Get-ChildItem -Recurse, or rely on the inheritance flags. " : ""); break;
      case "remove": code = `$acl = Get-Acl -Path ${q(path)}\n$acl.PurgeAccessRules([System.Security.Principal.NTAccount]${q(who)})\nSet-Acl -Path ${q(path)} -AclObject $acl -WhatIf`; break;
      case "inheritance": code = `$acl = Get-Acl -Path ${q(path)}\n$acl.SetAccessRuleProtection(${o.inhmode === "e" ? "$false, $true" : o.inhmode === "r" ? "$true, $false" : "$true, $true"})\nSet-Acl -Path ${q(path)} -AclObject $acl -WhatIf`; extra = "SetAccessRuleProtection(protect, keepCopies): protect = stop inheriting; keepCopies = keep the inherited entries as explicit ones. "; break;
      case "setowner": code = `$acl = Get-Acl -Path ${q(path)}\n$acl.SetOwner([System.Security.Principal.NTAccount]${q(who)})\nSet-Acl -Path ${q(path)} -AclObject $acl -WhatIf`; break;
      case "reset": code = `# PowerShell has no direct /reset. The usual way is still:\nicacls ${cmdQuote(path)} /reset${o.T ? " /T" : ""}`; break;
      case "restore": code = `Import-Csv -Path ${q(o.aclfile || "C:\\Backups\\perms.csv")} | ForEach-Object {\n    $acl = Get-Acl -Path $_.Path\n    $acl.SetSecurityDescriptorSddlForm($_.Sddl)\n    Set-Acl -Path $_.Path -AclObject $acl -WhatIf\n}`; extra = "This restores a CSV made by the PowerShell backup above (not an icacls /save file). "; break;
    }
    return { code, notes: extra + "Get-Acl reads permissions as an object you change and then write back with Set-Acl. -WhatIf shows what Set-Acl would do; remove it to apply." };
  },

  help: info => [
    { id: "ic-read", title: "Reading permissions", html: `
      <h2>Reading ICACLS output</h2>
      <pre>C:\\Shared\\Projects BUILTIN\\Administrators:(I)(OI)(CI)(F)
                    NT AUTHORITY\\SYSTEM:(I)(OI)(CI)(F)
                    BUILTIN\\Users:(I)(OI)(CI)(RX)</pre>
      <p>Each line is one entry: <b>who</b>, then flags and rights in brackets. <code>(I)</code> means it's inherited from the parent folder; <code>(OI)</code> passes it to files and <code>(CI)</code> to sub-folders; <code>(IO)</code> means it applies only to what's inside, not the folder itself. Rights: <code>F</code> full, <code>M</code> modify, <code>RX</code> read &amp; run, <code>R</code> read, <code>W</code> write, <code>D</code> delete. A <code>(DENY)</code> entry blocks those rights.</p>` },
    { id: "ic-change", title: "Changing permissions safely", html: `
      <h2>Changing permissions safely</h2>
      <ol>
        <li><b>Back up first:</b> <code>icacls "C:\\Shared\\Projects\\*" /save C:\\Backups\\perms.txt /T /C</code>. Undo with <code>icacls "C:\\Shared\\Projects" /restore C:\\Backups\\perms.txt</code>.</li>
        <li><b>Grant rather than deny.</b> Windows checks explicit denials before grants, so a deny wins over everything; denying Everyone or Users denies you too.</li>
        <li><b>/grant adds; /grant:r replaces</b> the user's existing explicit rights.</li>
        <li><b>Folders need (OI)(CI)</b> for the rights to reach the files and sub-folders inside.</li>
        <li><b>Be careful with /T on big trees</b>, and never on C:\\, Windows, Program Files or Users.</li>
        <li><b>/inheritance:d</b> stops inheriting but keeps copies; <b>/inheritance:r</b> removes the inherited entries and can lock everyone out.</li>
      </ol>
      <p><b>Show current permissions</b> (the dry run) runs plain <code>icacls PATH</code>, which changes nothing.</p>` },
    { id: "ic-sids", title: "Names and SIDs", html: `
      <h2>Account names and SIDs</h2>
      <p>Account names are translated on non-English Windows, so a script using <code>Users</code> fails on a German PC (<code>Benutzer</code>). Every account also has a fixed SID, written with a <code>*</code> in front:</p>
      <table>${Object.entries(ICACLS_SIDS).map(([n, s]) => `<tr><td>${n}</td><td><code>${s}</code></td></tr>`).join("")}</table>
      <p>Tick <i>Use the account's SID</i> in the Rights tab to write them this way.</p>
      <p><b>Note:</b> Microsoft's reference page calls the inheritance switch <code>/inheritancelevel</code>, but working examples, including on Microsoft's own forums, use <code>/inheritance:e|d|r</code>. csCommandCoach writes <code>/inheritance:</code>; run <code>icacls /?</code> on your PC to see its own list.</p>` },
  ],
});
