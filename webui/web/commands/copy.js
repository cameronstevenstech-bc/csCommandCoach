// rsync (Linux edition) and Robocopy (Windows edition): copying and mirroring folders.
// Options, presets, command building, summary and help for both copy commands.
"use strict";

const COPY_GROUPS = [
  { id: "mode",    name: "Copy mode",           short: "Mode",    slot: "mode" },
  { id: "which",   name: "Which files",         short: "Files",   slot: "which" },
  { id: "delete",  name: "Delete & move",       short: "Delete",  slot: "delete" },
  { id: "details", name: "Keep file details",   short: "Details", slot: "details" },
  { id: "speed",   name: "Speed & reliability", short: "Speed",   slot: "speed" },
  { id: "output",  name: "Output & logs",       short: "Output",  slot: "output" },
];

const copyFields = engine => [
  { id: "src", kind: "path", dot: "src", label: "Copy from (source)", browse: "Choose the folder to copy from",
    ph: info => engine === "robocopy" ? "C:\\Users\\you\\Pictures" : (info.home || "/home/you") + "/Pictures" },
  { id: "dst", kind: "path", dot: "dst", label: "Copy to (destination)", browse: "Choose where to copy to",
    ph: () => engine === "robocopy" ? "E:\\Backup" : "/media/you/USB/Backup" },
  { id: "wrap", kind: "check", label: ctx => {
      const name = baseName(ctx.f.src) || "the source folder";
      const dst = ctx.f.dst ? ctx.f.dst.replace(/[\\/]+$/, "") : "destination";
      const sep = engine === "robocopy" ? "\\" : "/";
      return ctx.f.wrap
        ? `Copy the folder itself: creates <code>${escH(dst + sep + name)}</code>` + (engine === "rsync" ? " (source has no trailing /)" : " (added to the destination)")
        : `Copy only what's inside <code>${escH(name)}</code>` + (engine === "rsync" ? " (source ends with /)" : "");
    } },
];

function rsyncSrc(p, wrap) {
  if (!p || p === "/") return p;
  const t = p.replace(/\/+$/, "");
  return wrap ? t : t + "/";
}
function winPath(p) {
  if (!p) return p;
  if (/^[A-Za-z]:\\?$/.test(p)) return p[0] + ":\\";
  return p.replace(/[\\/]+$/, "");
}
function roboDst(f) {
  let d = winPath(f.dst);
  if (f.wrap && f.src && d) d = (d.endsWith("\\") ? d : d + "\\") + baseName(f.src);
  return d;
}

// Checks shared by both copy commands.
function copyChecks(ctx, W, del, effDst) {
  const f = ctx.f, norm = p => p.replace(/[\\/]+$/, "").toLowerCase();
  if (f.src && f.dst && norm(f.src) === norm(f.dst)) W.push(["danger", "The source and destination are the same folder."]);
  else if (f.src && f.dst && ((norm(f.dst) + "/").startsWith(norm(f.src) + "/") || (norm(f.dst) + "\\").startsWith(norm(f.src) + "\\")))
    W.push(["danger", "The destination is inside the source. Each run would copy the previous copy again. Choose a destination outside the source."]);
  if (del && effDst && looksLikeRoot(effDst))
    W.push(["danger", "You're deleting extras in the destination, and it looks like the top of a drive or your home folder. Everything there that isn't in the source would be removed. Use a dedicated sub-folder."]);
  if (del) W.push(["danger", "This command deletes files. Do a Dry run first and read the list."]);
}

function copyExplain(engine, id, ctx) {
  if (id === "@src") return { flag: "SOURCE", label: "Copy from", slotColor: "var(--c-src)",
    what: engine === "rsync" ? "The folder to copy from. A trailing / means 'what's inside this folder'; no trailing / means 'this folder itself'. csCommandCoach sets it for you from the tick-box above."
      : "The folder to copy from. Robocopy always copies what's inside the source; to copy the folder itself, put its name on the end of the destination (the tick-box above does this).",
    effect: engine === "rsync" ? "rsync -a Photos/ Backup puts your pictures straight into Backup; rsync -a Photos Backup creates Backup/Photos."
      : "A path ending in \\ inside quotes (\"C:\\My Files\\\") confuses Windows, so csCommandCoach removes trailing backslashes." };
  if (id === "@dst") return { flag: "DESTINATION", label: "Copy to", slotColor: "var(--c-dst)",
    what: "Where the copy goes. It's created if it doesn't exist" + (engine === "rsync" ? " (rsync creates only the last folder in the path unless you add --mkpath)." : "."),
    effect: "With a mirror or delete option, anything here that isn't in the source can be removed, so double-check this path." };
}

const COPY_HELP = (engine, info) => [
  { id: "which", title: "rsync and Robocopy", html: `
    <h2>rsync and Robocopy</h2>
    <p><b>rsync</b> is the standard copying tool on Linux and macOS. It copies locally or over SSH and only sends what has changed. <b>Robocopy</b> ("robust file copy") is built into Windows. They do the same job, but their options look different.</p>
    <table><tr><th>Job</th><th>rsync</th><th>Robocopy</th></tr>
      <tr><td>Copy everything, with sub-folders</td><td><code>-a</code></td><td><code>/E</code></td></tr>
      <tr><td>Preview only</td><td><code>-n</code></td><td><code>/L</code></td></tr>
      <tr><td>Mirror (delete extras)</td><td><code>-a --delete</code></td><td><code>/MIR</code></td></tr>
      <tr><td>Move</td><td><code>--remove-source-files</code></td><td><code>/MOV</code> or <code>/MOVE</code></td></tr>
      <tr><td>Skip files</td><td><code>--exclude=*.tmp</code></td><td><code>/XF *.tmp</code></td></tr>
      <tr><td>Skip folders</td><td><code>--exclude=cache/</code></td><td><code>/XD cache</code></td></tr>
      <tr><td>Don't overwrite newer files</td><td><code>-u</code></td><td><code>/XO</code></td></tr>
      <tr><td>FAT/exFAT time rounding</td><td><code>--modify-window=1</code></td><td><code>/FFT</code></td></tr>
    </table>
    <h3>Why not "rcopy"?</h3>
    <p>On Linux, <code>rcopy</code> is a small test program from the RDMA networking tools (librdmacm). It sends one file to a server over an RDMA network. It isn't a folder-copying tool like Robocopy; rsync is the Linux equivalent.</p>` },
  { id: "slash", title: "The trailing slash", html: `
    <h2>The trailing slash (folder or contents?)</h2>
    <p>This is the most common surprise with rsync. One character on the end of the source changes where your files land:</p>
    <table><tr><th>Command</th><th>Result</th></tr>
      <tr><td><code>rsync -a Photos/ /backup</code></td><td>Your pictures go straight into <code>/backup</code>.</td></tr>
      <tr><td><code>rsync -a Photos /backup</code></td><td>Creates <code>/backup/Photos</code> with your pictures inside.</td></tr></table>
    <p>A slash on the destination makes no difference. csCommandCoach sets the source slash from the <i>Copy the folder itself</i> tick-box, so you can see the difference in the command.</p>
    <p>Robocopy always copies the <i>contents</i> of the source. To copy the folder itself, its name goes on the end of the destination: <code>robocopy C:\\Photos E:\\Backup\\Photos /E</code>. The same tick-box does that for you.</p>
    <p><b>Robocopy and backslashes:</b> a path like <code>"C:\\My Files\\"</code> ends in <code>\\"</code>, which Windows reads as a literal quote mark. csCommandCoach removes trailing backslashes to avoid this.</p>` },
  { id: "delete", title: "Deleting & mirroring safely", html: `
    <h2>Deleting and mirroring safely</h2>
    <ul>
      <li><b>Mirror</b> (<code>--delete</code>, <code>/MIR</code>, <code>/PURGE</code>) removes files from the <i>destination</i> that aren't in the source.</li>
      <li><b>Move</b> (<code>--remove-source-files</code>, <code>/MOV</code>, <code>/MOVE</code>) removes files from the <i>source</i> after copying.</li>
    </ul>
    <ol>
      <li>Always do a <b>Dry run</b> first and read the list. rsync shows deletions as <code>deleting …</code> (or <code>*deleting</code> with <code>-i</code>); Robocopy marks them <code>*EXTRA File</code>.</li>
      <li>Mirror into a <b>dedicated folder</b>, never the top of a drive or your home folder.</li>
      <li>With rsync, add <code>--backup-dir</code> to keep anything a mirror replaces or deletes, or <code>--max-delete</code> as a limit.</li>
      <li>With Robocopy, <code>/XX</code> keeps extra destination files even when <code>/MIR</code> is on.</li>
      <li>Excludes protect: files you exclude aren't deleted from the destination, unless you also use <code>--delete-excluded</code>.</li>
    </ol>` },
  { id: "progress", title: "Progress & estimates", html: `
    <h2>Running a copy from csCommandCoach</h2>
    <p>To measure progress, csCommandCoach adds a few options when <i>it</i> runs a copy, and lists them at the top of the terminal. They change what's shown on screen, not what's copied. <b>Copy command</b> gives you the command without them.</p>
    <ul>
      <li>rsync: <code>--info=progress2</code> and <code>--no-inc-recursive</code> (rsync counts everything first, so the percentage is steadier; this uses more memory on very large trees).</li>
      <li>Robocopy: <code>/BYTES</code>, and <code>/TEE</code> if you set a log file. Before the real copy it runs the same command with <code>/L</code> (list only) to count what needs copying, leaving out your log options so your log file isn't overwritten.</li>
    </ul>
    <p>The percentage and time left are estimates: files already up to date are skipped, and speed changes as the copy runs. With <code>/MT</code>, Robocopy doesn't report per-file percentages, so progress moves in steps.</p>` },
  { id: "recipes", title: "Handy recipes", html: `
    <h2>Handy recipes</h2>
    <h3>Back up your home folder to a USB drive (rsync)</h3>
    <pre>rsync -a -h -x --exclude=.cache/ ${escH(info.home || "/home/you")}/ /media/you/USB/home-backup</pre>
    <h3>USB stick formatted FAT32 or exFAT (rsync)</h3>
    <p>These drives can't store Linux permissions or owners, and round times to 2 seconds. Use <code>-r -t --modify-window=1</code> instead of <code>-a</code> (the <i>Backup to USB drive</i> preset).</p>
    <h3>Back up the whole system (rsync)</h3>
    <pre>sudo rsync -aAXH --info=progress2 --exclude={"/dev/*","/proc/*","/sys/*","/tmp/*","/run/*","/mnt/*","/media/*","/lost+found"} / /mnt/backup/system</pre>
    <p><code>-A</code> and <code>-X</code> keep permissions lists and extended attributes, <code>-H</code> hard links. The excluded folders are filled in by the running system (or are where other drives are mounted), so only their empty shells are copied. The backup drive must be under one of them, or rsync copies the backup into itself. The <code>{…}</code> list is expanded by bash; in a script without bash, write one <code>--exclude</code> per folder.</p>
    <h3>Dated snapshots that only store what changed (rsync)</h3>
    <pre>rsync -a --delete --link-dest=/mnt/backup/2026-12-17 ${escH(info.home || "/home/you")}/ /mnt/backup/2026-12-18/</pre>
    <p>Each run makes a new dated folder that looks like a full copy, but files unchanged since the previous snapshot (<code>--link-dest</code>, an absolute path) are hard links to it and take no extra space. Delete any old snapshot folder and the others stay complete. The backup drive must support hard links (ext4, Btrfs, NTFS; not FAT32 or exFAT).</p>
    <h3>Back up to another computer or a NAS over ssh (rsync)</h3>
    <pre>rsync -avh -e 'ssh -p 2222' ${escH(info.home || "/home/you")}/Documents/ you@nas.local:backup/Documents/</pre>
    <p>The colon in <code>you@nas.local:</code> makes it remote; leave out <code>-e …</code> for the standard port 22. Set up a key first (ssh &amp; scp → Make a key, Install my key), so it doesn't ask for a password.</p>
    <h3>Resume a big copy that was interrupted (rsync)</h3>
    <pre>rsync -avhP /mnt/usb/videos/ /storage/videos/</pre>
    <p><code>-P</code> keeps partly-copied files (<code>--partial</code>) and shows progress. Run the same command again after an interruption: finished files are skipped and the partial one is used as a starting point, which saves the most time over a network.</p>
    <h3>Copy only the folder structure, no files (rsync)</h3>
    <pre>rsync -a --include='*/' --exclude='*' /storage/Photos/ /mnt/new-drive/Photos/</pre>
    <p>The include rule keeps every folder, then the exclude rule skips every file. Handy for setting up the same layout on a new drive. Robocopy's way is <code>/E /XF *</code>, or XCOPY's <code>/T /E</code>.</p>
    <h3>Mirror Documents to a NAS (Robocopy)</h3>
    <pre>robocopy C:\\Users\\you\\Documents \\\\nas\\backup\\Documents /MIR /R:2 /W:5 /XJ /FFT</pre>
    <h3>Copy only new photos (Robocopy)</h3>
    <pre>robocopy D:\\DCIM E:\\Photos /E /XO /XF Thumbs.db</pre>` },
];

// ============================ rsync ============================
registerCommand({
  id: "rsync", name: "rsync", title: "Copy & sync folders", os: "linux", engine: "rsync", mode: "args",
  compactable: true, groups: COPY_GROUPS, fields: copyFields("rsync"), defaults: { wrap: false },
  legend: [["src", "source", "var(--c-src)"], ["dst", "destination", "var(--c-dst)"]],
  about: "rsync copies files and folders, locally or over SSH, and only sends what has changed. It's installed on almost every Linux system.",
  layout: "rsync [options] SOURCE DESTINATION",
  quote: shQuote,
  options: [
  // ---- Copy mode
  { id: "a", g: "mode", flag: "-a", label: "Archive mode", type: "flag", risk: "safe", implies: ["r", "l", "p", "t", "g", "o", "D"],
    what: "Copies sub-folders and keeps symlinks, permissions, modification times, group, owner and special files. It is shorthand for -rlptgoD.",
    effect: "The copy matches the original, not just the contents. This is the usual choice for backups, and it lets the next run skip files that haven't changed." },
  { id: "r", g: "mode", flag: "-r", label: "Include sub-folders", type: "flag", risk: "safe",
    what: "Goes into every sub-folder (recursive). Already included in -a.",
    effect: "Without -r or -a, rsync copies only the files at the top level and skips folders with the message 'skipping directory'." },
  { id: "n", g: "mode", flag: "-n", label: "Dry run (preview only)", type: "flag", risk: "safe",
    what: "Works out everything rsync would copy or delete, but doesn't change anything (--dry-run).",
    effect: "Nothing is copied or deleted. Turn on -v or -i as well to see the list. The Dry run button adds this for you." },
  { id: "u", g: "mode", flag: "-u", label: "Skip files newer in the destination", type: "flag", risk: "info",
    what: "Leaves a destination file alone if it was modified more recently than the source copy (--update).",
    effect: "Protects edits made at the destination. If one computer's clock is wrong, a file can be skipped when you didn't expect it." },
  { id: "mkpath", g: "mode", flag: "--mkpath", label: "Create a missing destination path", type: "flag", risk: "safe",
    what: "Creates every missing folder in the destination path, not only the last one.",
    effect: "Lets a copy into /backup/2026/december work even if /backup/2026 doesn't exist yet. Needs rsync 3.2.3 or newer." },

  // ---- Which files
  { id: "exclude", g: "which", flag: "--exclude", label: "Skip matching files", type: "list", risk: "info", ph: "*.tmp, .cache/, node_modules/",
    arg: v => ["--exclude=" + v],
    what: "Skips anything matching a pattern. * matches any characters, a pattern ending in / matches only folders, and a pattern starting with / is anchored to the top of the source.",
    effect: "Matching files and folders aren't copied. Note: with --delete, files you exclude are also protected from deletion in the destination (unless --delete-excluded is on)." },
  { id: "include", g: "which", flag: "--include", label: "Keep matching files (overrides a later exclude)", type: "list", risk: "info", ph: "*.jpg",
    arg: v => ["--include=" + v],
    what: "Rescues files from an exclude rule. rsync checks rules in order and uses the first one that matches, which is why csCommandCoach puts includes before excludes.",
    effect: "On its own an include does nothing, because everything is included by default. Pair it with an exclude such as *." },
  { id: "ignoreExisting", g: "which", flag: "--ignore-existing", label: "Only add new files", type: "flag", risk: "safe",
    what: "Never touches a file that already exists in the destination, even if the source copy is different.",
    effect: "Safe for topping up a backup, but changed files are NOT updated." },
  { id: "existing", g: "which", flag: "--existing", label: "Only update files already there", type: "flag", risk: "info",
    what: "Updates files that already exist in the destination and skips creating new ones.",
    effect: "New files in the source are left out of the copy." },
  { id: "sizeOnly", g: "which", flag: "--size-only", label: "Compare by size only", type: "flag", risk: "info",
    what: "Decides a file has changed only if its size differs, ignoring modification times.",
    effect: "Useful after a copy that lost the original times. An edit that keeps the same size is missed." },
  { id: "c", g: "which", flag: "-c", label: "Compare by checksum", type: "flag", risk: "info",
    what: "Reads every file on both sides and compares checksums instead of size and time (--checksum).",
    effect: "Catches every difference, but is much slower, because all the data is read even when nothing changed." },
  { id: "maxSize", g: "which", flag: "--max-size", label: "Skip files larger than", type: "text", risk: "info", ph: "500M", sugg: "500M",
    arg: v => ["--max-size=" + v],
    what: "Skips files bigger than the size given. Suffixes K, M and G work (e.g. 4G).",
    effect: "Large files are left out of the copy." },
  { id: "minSize", g: "which", flag: "--min-size", label: "Skip files smaller than", type: "text", risk: "info", ph: "1K", sugg: "1K",
    arg: v => ["--min-size=" + v],
    what: "Skips files smaller than the size given.", effect: "Small files are left out of the copy." },
  { id: "x", g: "which", flag: "-x", label: "Stay on this drive", type: "flag", risk: "safe",
    what: "Doesn't cross into other drives that are mounted inside the source (--one-file-system).",
    effect: "Essential when copying / or your home folder, so you don't also copy USB drives, network shares or /proc." },

  // ---- Delete & move
  { id: "delete", g: "delete", flag: "--delete", label: "Delete extras in the destination (mirror)", type: "flag", risk: "danger",
    what: "Deletes files in the destination that don't exist in the source, so the destination becomes an exact mirror.",
    effect: "Anything that exists only in the destination is permanently removed. If you choose the wrong destination, or forget the trailing-slash rule, a whole folder can be wiped. Always do a dry run first." },
  { id: "deleteExcluded", g: "delete", flag: "--delete-excluded", label: "Also delete excluded files from the destination", type: "flag", risk: "danger",
    what: "With --delete, also removes destination files that match your exclude patterns.",
    effect: "Excluded files that already exist in the destination are deleted." },
  { id: "maxDelete", g: "delete", flag: "--max-delete", label: "Stop after deleting this many files", type: "num", risk: "safe", ph: "100", sugg: "100",
    arg: v => ["--max-delete=" + v],
    what: "A safety net: rsync stops deleting after the number given and finishes with exit code 25.",
    effect: "Limits the damage if a mirror goes wrong." },
  { id: "b", g: "delete", flag: "-b", label: "Keep old versions (backup)", type: "flag", risk: "safe",
    what: "Instead of overwriting or deleting a destination file, rsync renames the old one first (--backup). By default it adds ~ to the name.",
    effect: "Old versions are kept. Combine with --backup-dir to put them in one folder." },
  { id: "backupDir", g: "delete", flag: "--backup-dir", label: "Folder for old versions", type: "text", risk: "safe", ph: "/backup/old-versions",
    arg: v => ["--backup-dir=" + v], needs: ["b"],
    what: "Moves replaced or deleted files into this folder, keeping their paths. A relative path is inside the destination. Turns on -b.",
    effect: "A simple 'recycle bin' for mirrors: nothing is truly lost when --delete removes something." },
  { id: "removeSource", g: "delete", flag: "--remove-source-files", label: "Move (delete source files after copying)", type: "flag", risk: "danger",
    what: "Deletes each source file once it has been copied to the destination successfully. Folders are left behind, empty.",
    effect: "The files leave the source. If the destination is the only copy and that drive fails, the data is gone." },

  // ---- Keep details
  { id: "p", g: "details", flag: "-p", label: "Permissions", type: "flag", risk: "safe",
    what: "Keeps read/write/execute permissions (--perms).", effect: "Without it, new files get default permissions from the destination." },
  { id: "t", g: "details", flag: "-t", label: "Modification times", type: "flag", risk: "safe",
    what: "Keeps each file's modification time (--times).",
    effect: "Important: without times, the next run can't tell which files are unchanged and copies them all again." },
  { id: "o", g: "details", flag: "-o", label: "Owner", type: "flag", risk: "info",
    what: "Keeps the file owner (--owner).", effect: "Only works when rsync runs as root (sudo). As a normal user, files are owned by you." },
  { id: "g", g: "details", flag: "-g", label: "Group", type: "flag", risk: "safe",
    what: "Keeps the file's group (--group).", effect: "You can only set groups you belong to unless running as root." },
  { id: "l", g: "details", flag: "-l", label: "Copy symlinks as symlinks", type: "flag", risk: "safe",
    what: "Recreates symbolic links as links (--links).", effect: "A link to /storage/Music stays a link and the music isn't copied twice." },
  { id: "L", g: "details", flag: "-L", label: "Follow symlinks (copy what they point to)", type: "flag", risk: "caution",
    what: "Replaces each symlink with a real copy of the file or folder it points to (--copy-links).",
    effect: "Can copy far more than expected, or loop, if links point back up the tree." },
  { id: "H", g: "details", flag: "-H", label: "Hard links", type: "flag", risk: "safe",
    what: "Keeps hard-linked files linked in the destination (--hard-links).", effect: "Saves space for snapshot-style backups. Uses more memory." },
  { id: "A", g: "details", flag: "-A", label: "ACLs", type: "flag", risk: "safe",
    what: "Keeps access-control lists (--acls). Implies -p.", effect: "Needed only if you use ACLs; the destination must support them." },
  { id: "X", g: "details", flag: "-X", label: "Extended attributes", type: "flag", risk: "safe",
    what: "Keeps extended attributes (--xattrs).", effect: "Keeps extra metadata some apps store. The destination file system must support it." },
  { id: "D", g: "details", flag: "-D", label: "Devices and special files", type: "flag", risk: "info",
    what: "Recreates device and special files (--devices --specials).", effect: "Only matters for system copies, and needs root." },
  { id: "modifyWindow", g: "details", flag: "--modify-window", label: "Time tolerance in seconds (FAT/exFAT drives)", type: "num", risk: "safe", ph: "1", sugg: "1",
    arg: v => ["--modify-window=" + v],
    what: "Treats times within this many seconds as equal. The rsync manual suggests 1 for FAT drives, which store times to 2 seconds.",
    effect: "Stops USB-stick backups from recopying everything every time." },

  // ---- Speed & reliability
  { id: "z", g: "speed", flag: "-z", label: "Compress while sending", type: "flag", risk: "info",
    what: "Compresses data in transit (--compress).", effect: "Helps over slow networks. On a local copy it only uses CPU and slows things down." },
  { id: "partial", g: "speed", flag: "--partial", label: "Keep partly copied files", type: "flag", risk: "safe",
    what: "Keeps a half-copied file if the copy is interrupted.", effect: "The next run resumes big files instead of starting over." },
  { id: "P", g: "speed", flag: "-P", label: "Progress + keep partial files", type: "flag", risk: "safe", implies: ["partial"],
    what: "Same as --partial --progress: shows per-file progress and keeps partly copied files.",
    effect: "Handy in a terminal. When csCommandCoach runs the command it shows overall progress anyway." },
  { id: "inplace", g: "speed", flag: "--inplace", label: "Update files in place", type: "flag", risk: "caution",
    what: "Writes changes directly into the existing destination file instead of building a new copy and swapping it in.",
    effect: "Saves space for huge files, but an interrupted copy leaves the file half-updated." },
  { id: "W", g: "speed", flag: "-W", label: "Copy whole files", type: "flag", risk: "safe",
    what: "Sends whole files instead of only the changed parts (--whole-file). rsync already does this for local copies.",
    effect: "Faster on fast networks; slower on slow ones." },
  { id: "bwlimit", g: "speed", flag: "--bwlimit", label: "Speed limit", type: "text", risk: "safe", ph: "10M", sugg: "10M",
    arg: v => ["--bwlimit=" + v],
    what: "Caps the transfer rate, e.g. 10M for about 10 MB/s.", effect: "Leaves bandwidth for everything else; the copy takes longer." },

  // ---- Output & logs
  { id: "v", g: "output", flag: "-v", label: "List files as they're copied", type: "flag", risk: "safe",
    what: "Verbose: prints each file name as it is transferred (--verbose).", effect: "Output only." },
  { id: "h", g: "output", flag: "-h", label: "Human-readable numbers", type: "flag", risk: "safe",
    what: "Shows sizes like 1.2G instead of 1,234,567,890 (--human-readable).", effect: "Output only." },
  { id: "i", g: "output", flag: "-i", label: "Itemize changes", type: "flag", risk: "safe",
    what: "Prints one line per change with a code, e.g. >f+++++++++ for a new file or *deleting for a deletion (--itemize-changes).",
    effect: "The clearest way to read a dry run." },
  { id: "stats", g: "output", flag: "--stats", label: "Summary statistics", type: "flag", risk: "safe",
    what: "Prints totals at the end: files, sizes and speed.", effect: "Output only." },
  { id: "progress2", g: "output", flag: "--info=progress2", label: "One overall progress line", type: "flag", risk: "safe",
    what: "Shows a single progress line for the whole transfer instead of one per file.",
    effect: "Output only. csCommandCoach adds this itself when it runs the command." },
  { id: "logFile", g: "output", flag: "--log-file", label: "Write a log file", type: "text", risk: "safe", ph: "/home/you/rsync.log",
    arg: v => ["--log-file=" + v],
    what: "Appends a record of what was done to the file given.", effect: "A record you can check later." },
],
  presets: [
    { id: "safe", name: "Safe copy", desc: "Copy and keep file details. Nothing is deleted.", set: { a: true, h: true, v: true } },
    { id: "backup", name: "Backup to USB drive", desc: "Copy with times kept, tolerant of FAT/exFAT time rounding.", set: { r: true, t: true, h: true, v: true, modifyWindow: "1" } },
    { id: "mirror", name: "Mirror", desc: "Make the destination an exact copy. Deletes extras!", set: { a: true, h: true, i: true, delete: true } },
    { id: "move", name: "Move", desc: "Copy, then delete the source files.", set: { a: true, h: true, v: true, removeSource: true } },
  ],
  dryFlag: "n",
  build(ctx) {
    let order = this.options.map(x => x.id).filter(i => i !== "exclude");
    order.splice(order.indexOf("include") + 1, 0, "exclude");
    ctx.options(order);
    ctx.pathTok(rsyncSrc(ctx.f.src, ctx.f.wrap), "src", "@src", "SOURCE");
    ctx.pathTok(ctx.f.dst, "dst", "@dst", "DESTINATION");
  },
  summary(ctx) {
    const on = ctx.on, f = ctx.f, o = ctx.o, L = [], W = [];
    const src = f.src || "the source", dst = f.dst || "the destination", name = baseName(f.src) || "the source folder";
    L.push(f.wrap ? `Copies the folder <b>${escH(name)}</b> into <b>${escH(dst)}</b>.` : `Copies what's inside <b>${escH(src)}</b> into <b>${escH(dst)}</b>.`);
    if (!(on("a") || on("r"))) L.push(`<span class="bad">Only the top-level files are copied. Sub-folders are skipped (turn on -a or -r).</span>`);
    if (on("n")) L.push("Dry run: nothing will actually change.");
    if (on("ignoreExisting")) L.push("Files already in the destination are never touched.");
    else if (on("c")) L.push("Files are compared by content (checksum).");
    else if (on("sizeOnly")) L.push("Files are compared by size only.");
    else L.push(`A file is copied when its size or modification time differs${on("u") ? ", unless the destination copy is newer" : ""}.`);
    if (on("existing")) L.push("New files are not added; only existing ones are updated.");
    if (!on("t")) L.push(`<span class="bad">Modification times aren't kept, so the next run will copy every file again (turn on -t or -a).</span>`);
    if (on("delete")) L.push(`<span class="bad">Files in the destination that aren't in the source are <b>deleted</b>${on("b") || on("backupDir") ? " (old versions are kept as backups)" : ""}.</span>`);
    else L.push("Nothing is deleted from the destination.");
    if (on("removeSource")) L.push(`<span class="bad">Source files are <b>deleted</b> after copying (a move).</span>`);
    const keep = [["p", "permissions"], ["t", "times"], ["o", "owner"], ["g", "group"], ["l", "symlinks"], ["H", "hard links"], ["A", "ACLs"], ["X", "extended attributes"]].filter(([k]) => on(k)).map(x => x[1]);
    if (keep.length) L.push("Keeps " + keep.join(", ") + ".");
    if (o.exclude && o.exclude.length) L.push("Skips " + o.exclude.map(x => `<code>${escH(x)}</code>`).join(", ") + ".");
    if (on("o") && !on("n")) W.push(["info", "Keeping owners (-o, part of -a) only works when rsync runs as root. As a normal user, copied files are owned by you, which is usually fine."]);
    if (/^[^/\\]*@?[^/\\]+:/.test(f.src || "") || /^[^/\\]*@?[^/\\]+:/.test(f.dst || "")) W.push(["info", "Remote path: rsync connects with ssh. Set up SSH keys first, because csCommandCoach can't type a password for you."]);
    copyChecks(ctx, W, on("delete") || on("removeSource"), f.dst);
    if (!f.wrap && f.dst && f.src && baseName(f.dst) !== baseName(f.src) && on("delete"))
      W.push(["caution", `With the trailing slash, the contents of ${escH(baseName(f.src))} become the contents of ${escH(baseName(f.dst))}. Make sure that's what you mean before mirroring.`]);
    return { L, W };
  },
  explain(id, ctx) { return copyExplain("rsync", id, ctx); },
  ready: ctx => !!(ctx.f.src && ctx.f.dst),
  needsText: "Choose a source and a destination to run.",
  help: info => COPY_HELP("rsync", info),
});

// ============================ Robocopy ============================
registerCommand({
  id: "robocopy", name: "Robocopy", title: "Copy & mirror folders", os: "windows", engine: "robocopy", mode: "args",
  groups: COPY_GROUPS, fields: copyFields("robocopy"), defaults: { wrap: false },
  legend: [["src", "source", "var(--c-src)"], ["dst", "destination", "var(--c-dst)"]],
  about: "Robocopy (Robust File Copy) is built into Windows. It copies folder trees, retries failed files and can mirror folders.",
  layout: "robocopy SOURCE DESTINATION [files] [options] — note the options come after the paths.",
  quote: cmdQuote,
  options: [
  // ---- Copy mode
  { id: "sub", g: "mode", flag: "/S or /E", label: "Sub-folders", type: "choice", risk: "safe",
    choices: [
      { v: "", label: "Top folder only", what: "Robocopy's default: only the files directly inside the source." },
      { v: "/S", label: "/S — sub-folders, skip empty ones", what: "Copies sub-folders, but not empty ones." },
      { v: "/E", label: "/E — sub-folders, including empty ones", what: "Copies every sub-folder, including empty ones. The usual choice." },
    ],
    what: "Chooses how deep Robocopy goes. By default it copies only the files at the top of the source.",
    effect: "Without /S or /E, everything in sub-folders is left out. (/MIR includes /E.)" },
  { id: "lev", g: "mode", flag: "/LEV:n", label: "Only the top n levels", type: "num", risk: "info", ph: "2", sugg: "2",
    arg: v => ["/LEV:" + v], what: "Copies only the top n levels of the folder tree.", effect: "Deeper folders are left out." },
  { id: "L", g: "mode", flag: "/L", label: "List only (dry run)", type: "flag", risk: "safe",
    what: "Lists what would be copied, deleted or skipped, without changing anything.",
    effect: "Nothing changes. The Dry run button adds this for you." },
  { id: "Z", g: "mode", flag: "/Z", label: "Restartable mode", type: "flag", risk: "safe",
    what: "If a copy is interrupted, Robocopy can pick up where it left off instead of starting the file again.",
    effect: "Good for big files over networks; a little slower on fast local copies." },
  { id: "B", g: "mode", flag: "/B", label: "Backup mode (needs admin)", type: "flag", risk: "caution",
    what: "Uses Windows backup privileges to read files even when their permissions would block you. Run as administrator.",
    effect: "Can copy files you normally can't open. Fails without admin rights." },
  { id: "ZB", g: "mode", flag: "/ZB", label: "Restartable, falling back to backup mode", type: "flag", risk: "caution",
    what: "Uses restartable mode, and backup mode for files where access is denied.", effect: "Like /Z plus /B. Needs admin for the fallback." },

  // ---- Which files
  { id: "xf", g: "which", flag: "/XF", label: "Skip matching files", type: "list", risk: "info", ph: "*.tmp, Thumbs.db",
    multi: "/XF", what: "Skips files whose names match. * and ? wildcards work, e.g. *.tmp.",
    effect: "Matching files aren't copied. With /MIR they also aren't deleted from the destination." },
  { id: "xd", g: "which", flag: "/XD", label: "Skip matching folders", type: "list", risk: "info", ph: "node_modules, $RECYCLE.BIN",
    multi: "/XD", what: "Skips folders whose names or paths match.", effect: "Everything inside those folders is left out." },
  { id: "XO", g: "which", flag: "/XO", label: "Skip files older than the destination copy", type: "flag", risk: "info",
    what: "Excludes source files that are older than the destination copy.", effect: "Protects newer edits at the destination (like rsync -u)." },
  { id: "XN", g: "which", flag: "/XN", label: "Skip files newer than the destination copy", type: "flag", risk: "info",
    what: "Excludes source files that are newer than the destination copy.", effect: "Rarely wanted: updates are skipped." },
  { id: "XC", g: "which", flag: "/XC", label: "Skip changed files", type: "flag", risk: "info",
    what: "Excludes files with the same time but a different size.", effect: "Those files aren't updated." },
  { id: "XX", g: "which", flag: "/XX", label: "Leave extra destination files alone", type: "flag", risk: "safe",
    what: "Excludes 'extra' files (ones only in the destination) from processing.", effect: "With /MIR or /PURGE, this stops those extras being deleted." },
  { id: "XL", g: "which", flag: "/XL", label: "Only update files already there", type: "flag", risk: "info",
    what: "Excludes 'lonely' files (ones only in the source), so no new files are added.", effect: "New files aren't copied." },
  { id: "IS", g: "which", flag: "/IS", label: "Include identical files", type: "flag", risk: "info",
    what: "Copies files even when they look the same (same name, size, times and attributes).", effect: "Forces a full re-copy; slower." },
  { id: "IT", g: "which", flag: "/IT", label: "Include 'tweaked' files", type: "flag", risk: "info",
    what: "Copies files with the same name, size and times but different attributes.", effect: "Attribute changes are copied." },
  { id: "maxB", g: "which", flag: "/MAX:n", label: "Skip files bigger than n bytes", type: "num", risk: "info", ph: "524288000",
    arg: v => ["/MAX:" + v], what: "Excludes files larger than n bytes (no K/M/G suffixes).", effect: "Large files are left out." },
  { id: "minB", g: "which", flag: "/MIN:n", label: "Skip files smaller than n bytes", type: "num", risk: "info", ph: "1024",
    arg: v => ["/MIN:" + v], what: "Excludes files smaller than n bytes.", effect: "Small files are left out." },
  { id: "maxAge", g: "which", flag: "/MAXAGE:n", label: "Skip files older than n days", type: "num", risk: "info", ph: "30",
    arg: v => ["/MAXAGE:" + v], what: "Excludes files last modified more than n days ago (or before a date given as YYYYMMDD).", effect: "Older files are left out." },
  { id: "minAge", g: "which", flag: "/MINAGE:n", label: "Skip files newer than n days", type: "num", risk: "info", ph: "7",
    arg: v => ["/MINAGE:" + v], what: "Excludes files modified within the last n days (or after a date given as YYYYMMDD).", effect: "Recent files are left out." },
  { id: "A", g: "which", flag: "/A", label: "Only files marked for archive", type: "flag", risk: "info",
    what: "Copies only files with the Archive attribute set, and leaves the attribute alone.", effect: "Used for differential backups." },
  { id: "M", g: "which", flag: "/M", label: "Only files marked for archive, then clear the mark", type: "flag", risk: "info",
    what: "Copies files with the Archive attribute set, and clears it afterwards.", effect: "Used for incremental backups; it changes the source files' attributes." },
  { id: "XJ", g: "which", flag: "/XJ", label: "Skip junction points", type: "flag", risk: "safe",
    what: "Excludes junction points, which Robocopy normally follows.",
    effect: "Strongly recommended when copying a user profile (C:\\Users\\…), where junctions like 'Application Data' point back into the profile and can make Robocopy loop." },

  // ---- Delete & move
  { id: "MIR", g: "delete", flag: "/MIR", label: "Mirror (copy and delete extras)", type: "flag", risk: "danger", implies: ["sub=/E", "PURGE"],
    what: "Mirrors the folder tree: the same as /E plus /PURGE.",
    effect: "Files and folders that exist only in the destination are deleted. Mirroring into the wrong folder, or into a drive's root, can wipe it. Always run with /L first." },
  { id: "PURGE", g: "delete", flag: "/PURGE", label: "Delete extras in the destination", type: "flag", risk: "danger",
    what: "Deletes destination files and folders that no longer exist in the source.", effect: "Anything only in the destination is permanently removed." },
  { id: "MOV", g: "delete", flag: "/MOV", label: "Move files (delete from source)", type: "flag", risk: "danger",
    what: "Deletes files from the source after they're copied. Folders stay.", effect: "The files leave the source." },
  { id: "MOVE", g: "delete", flag: "/MOVE", label: "Move files and folders", type: "flag", risk: "danger",
    what: "Deletes files and folders from the source after they're copied.", effect: "The source folder tree is emptied and removed." },

  // ---- Keep details
  { id: "copy", g: "details", flag: "/COPY:", label: "What to copy for each file", type: "choice", risk: "safe",
    choices: [
      { v: "", label: "Default (DAT: data, attributes, times)", what: "Robocopy's default when /COPY isn't given." },
      { v: "/COPY:DT", label: "/COPY:DT — data and times only", what: "Skips attributes such as read-only and hidden." },
      { v: "/COPY:DATS", label: "/COPY:DATS — also NTFS permissions (= /SEC)", what: "Adds NTFS security (ACLs). Both drives must be NTFS." },
      { v: "/COPY:DATSOU", label: "/COPY:DATSOU — everything (= /COPYALL)", what: "Adds permissions, owner and auditing info. Owner and auditing need admin rights." },
    ],
    what: "Chooses which parts of each file are copied: D data, A attributes, T time stamps, S security (NTFS ACLs), O owner, U auditing.",
    effect: "Copying permissions means the copy is protected exactly like the original, which can lock you out of it on another PC." },
  { id: "DCOPY", g: "details", flag: "/DCOPY:DAT", label: "Keep folder timestamps", type: "flag", risk: "safe",
    what: "Copies folder data, attributes and time stamps. The default is /DCOPY:DA, without times.",
    effect: "Without it, copied folders show today's date." },
  { id: "FFT", g: "details", flag: "/FFT", label: "FAT file times (2-second tolerance)", type: "flag", risk: "safe",
    what: "Treats times within 2 seconds as equal, like FAT drives store them.",
    effect: "Stops copies to USB drives and some NAS boxes recopying everything each time." },
  { id: "DST", g: "details", flag: "/DST", label: "Allow one-hour daylight-saving differences", type: "flag", risk: "safe",
    what: "Treats times exactly one hour apart as equal.", effect: "Avoids recopying everything after a clock change on FAT drives." },
  { id: "SL", g: "details", flag: "/SL", label: "Copy symbolic links as links", type: "flag", risk: "safe",
    what: "Copies a symbolic link itself instead of the file it points to.", effect: "Links stay links." },
  { id: "SJ", g: "details", flag: "/SJ", label: "Copy junctions as junctions", type: "flag", risk: "safe",
    what: "Copies junctions themselves instead of their targets.", effect: "Junctions stay junctions." },

  // ---- Speed & reliability
  { id: "R", g: "speed", flag: "/R:n", label: "Retries on a failed file", type: "num", risk: "info", ph: "2", sugg: "2", def: "1,000,000",
    arg: v => ["/R:" + v],
    what: "How many times to retry a file that fails, for example because it's locked. The default is 1,000,000.",
    effect: "With the defaults (1,000,000 retries, 30 seconds apart) one locked file can stall a copy for about 347 days. /R:2 /W:5 is a common choice." },
  { id: "W", g: "speed", flag: "/W:n", label: "Seconds between retries", type: "num", risk: "info", ph: "5", sugg: "5", def: "30",
    arg: v => ["/W:" + v], what: "Seconds to wait between retries. The default is 30.", effect: "Shorter waits move past problem files sooner." },
  { id: "MT", g: "speed", flag: "/MT:n", label: "Multi-threaded copying", type: "num", risk: "info", ph: "8", sugg: "8", def: "8 when /MT is given",
    arg: v => ["/MT:" + v],
    what: "Copies several files at once with n threads (1–128; 8 if you give /MT alone). Can't be used with /IPG.",
    effect: "Much faster for many small files. Per-file percentages disappear from the output, so csCommandCoach's estimate is less smooth." },
  { id: "IPG", g: "speed", flag: "/IPG:n", label: "Gap between packets (ms)", type: "num", risk: "info", ph: "50",
    arg: v => ["/IPG:" + v], what: "Waits n milliseconds between blocks to free up a slow network.", effect: "The copy is slower on purpose. Can't be combined with /MT." },
  { id: "J", g: "speed", flag: "/J", label: "Unbuffered I/O (large files)", type: "flag", risk: "safe",
    what: "Copies without the Windows file cache. Recommended by Microsoft for large files.", effect: "Faster for big files, slower for many small ones." },
  { id: "COMPRESS", g: "speed", flag: "/COMPRESS", label: "Network compression", type: "flag", risk: "info",
    what: "Requests network compression during the transfer, if the network and Windows version support it.", effect: "Can help on slow links; does nothing on local copies." },

  // ---- Output & logs
  { id: "V", g: "output", flag: "/V", label: "Verbose (show skipped files too)", type: "flag", risk: "safe",
    what: "Shows every file, including those skipped.", effect: "Output only." },
  { id: "NP", g: "output", flag: "/NP", label: "No per-file percentages", type: "flag", risk: "safe",
    what: "Hides the percentage counter for each file.", effect: "Cleaner logs. csCommandCoach's progress then moves file by file instead of smoothly." },
  { id: "NFL", g: "output", flag: "/NFL", label: "Don't list file names", type: "flag", risk: "safe",
    what: "Leaves file names out of the output.", effect: "Quieter. csCommandCoach can then only show the start and end of the copy." },
  { id: "NDL", g: "output", flag: "/NDL", label: "Don't list folder names", type: "flag", risk: "safe",
    what: "Leaves folder names out of the output.", effect: "Output only." },
  { id: "ETA", g: "output", flag: "/ETA", label: "Show each file's ETA", type: "flag", risk: "safe",
    what: "Shows the estimated time of arrival of the copied files.", effect: "Output only." },
  { id: "LOG", g: "output", flag: "/LOG:file", label: "Write a log file (replace)", type: "text", risk: "safe", ph: "C:\\Logs\\backup.log",
    arg: v => ["/LOG:" + v], what: "Writes the output to a log file, replacing any old log. The screen then shows nothing unless /TEE is also used.",
    effect: "A record you can check later." },
  { id: "LOGP", g: "output", flag: "/LOG+:file", label: "Write a log file (add to it)", type: "text", risk: "safe", ph: "C:\\Logs\\backup.log",
    arg: v => ["/LOG+:" + v], what: "Appends the output to an existing log file.", effect: "Keeps a history across runs." },
  { id: "TEE", g: "output", flag: "/TEE", label: "Show output on screen as well as in the log", type: "flag", risk: "safe",
    what: "Writes to the console as well as the log file.", effect: "csCommandCoach adds this itself when a log file is set, so it can show progress." },
  { id: "NJH", g: "output", flag: "/NJH", label: "No job header", type: "flag", risk: "safe", what: "Leaves out the header at the start.", effect: "Output only." },
  { id: "NJS", g: "output", flag: "/NJS", label: "No job summary", type: "flag", risk: "safe", what: "Leaves out the totals table at the end.", effect: "Output only." },
],
  presets: [
    { id: "safe", name: "Safe copy", desc: "All sub-folders, sensible retries. Nothing is deleted.", set: { sub: "/E", R: "2", W: "5", XJ: true } },
    { id: "backup", name: "Backup update", desc: "Copy new and changed files; keep newer edits at the destination.", set: { sub: "/E", XO: true, DCOPY: true, R: "2", W: "5", XJ: true } },
    { id: "mirror", name: "Mirror", desc: "Make the destination an exact copy. Deletes extras!", set: { MIR: true, DCOPY: true, R: "2", W: "5", XJ: true } },
    { id: "move", name: "Move", desc: "Copy everything, then remove it from the source.", set: { sub: "/E", MOVE: true, R: "2", W: "5", XJ: true } },
  ],
  dryFlag: "L",
  build(ctx) {
    ctx.pathTok(winPath(ctx.f.src), "src", "@src", "SOURCE");
    ctx.pathTok(roboDst(ctx.f), "dst", "@dst", "DESTINATION");
    ctx.options();
  },
  summary(ctx) {
    const on = ctx.on, f = ctx.f, o = ctx.o, imp = ctx.imp, L = [], W = [];
    const src = f.src || "the source", dst = f.dst || "the destination", name = baseName(f.src) || "the source folder";
    const sub = imp.sub ? imp.sub.v : o.sub;
    L.push(`Copies ${f.wrap ? `the folder <b>${escH(name)}</b>` : `what's inside <b>${escH(src)}</b>`} into <b>${escH(f.wrap && f.dst ? roboDst(f) : dst)}</b>.`);
    if (!sub && !on("lev")) L.push(`<span class="bad">Only files at the top of the source are copied. Add /E to include sub-folders.</span>`);
    else if (sub === "/S") L.push("Includes sub-folders, but not empty ones.");
    else if (sub === "/E") L.push("Includes all sub-folders, even empty ones.");
    if (on("L")) L.push("List only: nothing will actually change.");
    L.push(`Copies a file when its size or time differs${on("XO") ? ", but not if the destination copy is newer" : ""}.`);
    if (on("MIR") || on("PURGE")) L.push(`<span class="bad">Files and folders only in the destination are <b>deleted</b>${on("XX") ? " — except that /XX tells Robocopy to leave extras alone" : ""}.</span>`);
    else L.push("Nothing is deleted from the destination.");
    if (on("MOV") || on("MOVE")) L.push(`<span class="bad">Source ${on("MOVE") ? "files and folders" : "files"} are <b>deleted</b> after copying (a move).</span>`);
    const r = o.R || "1000000", w = o.W || "30", worst = Number(r) * Number(w);
    L.push(`If a file can't be copied, retries ${Number(r).toLocaleString()} time${r === "1" ? "" : "s"}, ${w} s apart` +
      (worst > 3600 ? ` — <span class="bad">up to ${worst > 86400 * 2 ? Math.round(worst / 86400).toLocaleString() + " days" : Math.round(worst / 3600) + " hours"} per stuck file</span>.` : "."));
    if (o.xf && o.xf.length) L.push("Skips files " + o.xf.map(x => `<code>${escH(x)}</code>`).join(", ") + ".");
    if (o.xd && o.xd.length) L.push("Skips folders " + o.xd.map(x => `<code>${escH(x)}</code>`).join(", ") + ".");
    if (on("MT") && on("IPG")) W.push(["danger", "/MT and /IPG can't be used together. Robocopy will refuse to run."]);
    if (/users/i.test(f.src || "") && !on("XJ")) W.push(["info", "Copying from C:\\Users? Add /XJ so Robocopy skips junction points like 'Application Data', which can make it loop."]);
    copyChecks(ctx, W, on("MIR") || on("PURGE") || on("MOV") || on("MOVE"), roboDst(f));
    return { L, W };
  },
  explain(id, ctx) { return copyExplain("robocopy", id, ctx); },
  ready: ctx => !!(ctx.f.src && ctx.f.dst),
  needsText: "Choose a source and a destination to run.",
  powershell(ctx) {
    const s = winPath(ctx.f.src) || "C:\\Source", d = roboDst(ctx.f) || "D:\\Destination";
    const q = p => "'" + p.replace(/'/g, "''") + "'";
    return { code: `Copy-Item -Path ${q(s + "\\*")} -Destination ${q(d)} -Recurse -Force`,
      notes: "PowerShell's Copy-Item does a plain copy. It has no built-in equivalent of Robocopy's mirroring (/MIR), retries (/R /W), restartable mode or multi-threading, so Robocopy is the usual choice even from PowerShell. Add -WhatIf to Copy-Item to preview." };
  },
  help: info => COPY_HELP("robocopy", info),
});
