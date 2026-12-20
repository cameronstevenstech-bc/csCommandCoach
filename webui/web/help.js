// csCommandCoach in-app help (F1) and About box.
"use strict";

function helpSections(cmd, info) {
  const link = (u, t) => `<a href="#" data-url="${u}">${t || u}</a>`;
  const ref = cmd.groups.map(g => {
    const rows = cmd.options.filter(o => o.g === g.id).map(o => `<tr class="ref-row" id="ref-${o.id}"><td class="ref-flag" style="color:${g.color}">${escH(o.flag)}</td>
      <td><b>${escH(o.label)}</b>${o.risk === "danger" ? ' <span class="risk danger">deletes</span>' : o.risk === "caution" ? ' <span class="risk caution">care</span>' : ""}<br>${escH(o.what)}<br><span style="color:var(--mute)">${escH(o.effect)}</span>${o.def ? `<br><span style="color:var(--dim)">Default: ${escH(o.def)}</span>` : ""}</td></tr>`).join("");
    return `<h3 style="color:${g.color}">${escH(g.name)}</h3><table>${rows}</table>`;
  }).join("");
  const manuals = { rsync: ["https://download.samba.org/pub/rsync/rsync.1", "the rsync manual"], robocopy: ["https://learn.microsoft.com/windows-server/administration/windows-commands/robocopy", "Microsoft's Robocopy reference"],
    find: ["https://www.gnu.org/software/findutils/manual/html_mono/find.html", "the GNU find manual"], for: ["https://learn.microsoft.com/windows-server/administration/windows-commands/for", "Microsoft's FOR reference"],
    ssh: ["https://www.openssh.com/manual.html", "the OpenSSH manual pages (ssh, scp, ssh-keygen, ssh_config)"],
    forfiles: ["https://learn.microsoft.com/windows-server/administration/windows-commands/forfiles", "Microsoft's FORFILES reference"],
    grep: ["https://www.gnu.org/software/grep/manual/grep.html", "the GNU grep manual"],
    git: ["https://git-scm.com/docs", "the git reference manual"],
    systemd: ["https://www.freedesktop.org/software/systemd/man/latest/systemctl.html", "the systemctl manual (and journalctl's, linked from it)"],
    wincopy: ["https://learn.microsoft.com/windows-server/administration/windows-commands/xcopy", "Microsoft's XCOPY reference (and COPY's)"],
    findstr: ["https://learn.microsoft.com/windows-server/administration/windows-commands/findstr", "Microsoft's FINDSTR reference (and find)"],
    cron: ["https://manpages.ubuntu.com/manpages/noble/man5/crontab.5.html", "crontab(5) on Ubuntu"],
    icacls: ["https://learn.microsoft.com/windows-server/administration/windows-commands/icacls", "Microsoft's icacls reference"],
    setecho: ["https://learn.microsoft.com/windows-server/administration/windows-commands/set_1", "Microsoft's SET reference (see also echo, setx and setlocal)"] }[cmd.id];
  const own = (cmd.help ? cmd.help(info) : []).map(s => ({ ...s, sub: true }));
  const ed = info.os === "windows" ? "Windows edition (Command Prompt &amp; PowerShell)" : "Linux edition (active man pages)";

  return [
    { id: "start", title: "Getting started", html: `
      <h1>csCommandCoach help</h1>
      <p>csCommandCoach builds command lines for tools people find tricky, explains every part, and can run them for you. This is the <b>${ed}</b>. Use it to learn how a command works, or just to get a job done safely.</p>
      <ol>
        <li><b>Pick a command</b>: click its name at the top for the list, or step with the <b>‹ ›</b> arrows (now: <b>${escH(cmd.name)}</b>, ${escH(cmd.title.toLowerCase())}). The blue light to their right adds the other system's commands: <b>dark</b> means this system's only, <b>lit</b> means both (the others are build and learn only). Point at anything in the header for a short explanation in the orange-framed box at the top right. Help, About, the green Simulation light and Settings are at the bottom left.</li>
        <li><b>Fill in the boxes</b> at the top: folders, files or text the command works on. <i>Browse…</i> picks a folder.</li>
        <li><b>Start from a preset</b>, or tick options yourself. Options are grouped on tabs; the number on a tab is how many of its options are on, and a tab turns red when anything that deletes files is switched on.</li>
        <li><b>Read the command</b> at the bottom and the <i>What this command will do</i> panel. Windows commands also show <i>The PowerShell way</i>.</li>
        <li><b>Copy the command</b> to use in a terminal or script, or <b>Dry run</b> to preview, then <b>Run</b>.</li>
      </ol>
      <p>Point at any option or any part of the command and the <i>Explain</i> panel tells you what it does and how it changes the result. Pressing <code>F1</code> while pointing at an option opens its entry in the option reference.</p>
      <p><b>Smaller windows:</b> tab names shorten, then become coloured dots with their counts. Below about 920 pixels wide, the Explain and summary panel slides out from the <b>Explain</b> button (<code>Esc</code> closes it), and the logo opens About.</p>` },
    { id: "read", title: "Reading the command", html: `
      <h2>Reading the command</h2>
      <p>The command at the bottom is coloured by what each part does. The colours for <b>${escH(cmd.name)}</b>:</p>
      <table><tr><td style="color:var(--c-prog)"><b>orange</b></td><td>the program and its keywords</td></tr>
        ${(cmd.legend || []).map(([, n, c]) => `<tr><td style="color:${c}"><b>●</b></td><td>${escH(n)}</td></tr>`).join("")}
        ${cmd.groups.map(g => `<tr><td style="color:${g.color}"><b>${g.slot === "delete" ? "<u>●</u>" : "●"}</b></td><td>${escH(g.name)}${g.slot === "delete" ? " (red, wavy underline when it deletes or changes files)" : ""}</td></tr>`).join("")}</table>
      <p>Click a coloured option in the command to open its tab and jump to its card. Paths and patterns are quoted the way the shell expects: single quotes for Linux commands, double quotes for the Command Prompt.</p>
      <p>Layout of ${escH(cmd.name)}: <code>${escH(cmd.layout)}</code></p>` },
    { id: "cmd-sep", title: "About " + cmd.name, html: `<h2 style="color:var(--accent2)">${escH(cmd.name)}: ${escH(cmd.title)}</h2><p>${escH(cmd.about)}</p>${manuals ? `<p>Full manual: ${link(manuals[0], manuals[1])}.</p>` : ""}` },
    ...own,
    { id: "ref", title: cmd.name + " option reference", html: `
      <h2>${escH(cmd.name)} option reference</h2>
      <p>Every option csCommandCoach offers for ${escH(cmd.name)}. Pick another command at the top to see its list.</p>${ref}` },
    { id: "run", title: "Dry runs, running & Stop", html: `
      <h2>Dry runs, running and stopping</h2>
      <p><b>Dry run</b> shows what the command would do without changing anything (each command does this its own way, explained in its help). <b>Run</b> does it for real. Both open the terminal panel, which shows everything the program prints.</p>
      <p>Commands that change files in a risky way ask <b>"Are you sure?"</b> first, with a <i>Dry run first</i> button. Commands that <b>delete or move files away</b> (rsync and Robocopy mirroring or moving, <code>find -delete</code>, FORFILES and FOR when they delete) then ask <b>"Are you really sure?"</b>: Run stays greyed out until you type the word shown, a different one each time, so it can't be clicked through out of habit. Both steps also appear in simulation, so you can practise them safely.</p>
      <p><b>Stop</b> interrupts the program; on Linux it's asked to stop cleanly first.</p>
      <p>Progress bars appear for commands that can report progress, such as copies; other commands show a moving bar and a count of output lines. Progress and time left are estimates.</p>
      <p><b>Passwords:</b> csCommandCoach can't type passwords. For commands that need administrator rights or SSH passwords, copy the command and run it in a terminal yourself.</p>` },
    { id: "exit", title: "Exit codes", html: `
      <h2>Exit codes</h2>
      <p>Every program finishes with a number, shown in the terminal's title bar with its meaning. 0 usually means success. rsync and find use other numbers for errors (find uses 1 when some folders couldn't be read). Robocopy is different: it adds codes together, and <b>anything below 8 is success</b> (1 copied, 2 extras found, 4 mismatches; 8 failures, 16 serious error). FOR finishes with the code of the last command it ran.</p>` },
    { id: "wipe", title: "Wiping a drive: hard disks vs SSDs", html: `
      <h2>Wiping a drive: hard disks vs SSDs</h2>
      <p>Before selling, giving away or recycling a drive. Every method here destroys <b>everything</b> on the drive you name, so check the name with <code>lsblk</code> (model and size) first, and keep a backup of anything you need.</p>
      <h3>Hard disks (spinning)</h3>
      <p>Overwriting every sector once with zeros is enough for a normal hard disk:</p>
      <pre>sudo dd if=/dev/zero of=/dev/sdX bs=4M status=progress conv=fsync</pre>
      <p>It takes hours on a large disk (it writes the whole surface). The drive's own ATA Secure Erase (below) also works on hard disks.</p>
      <h3>SSDs and flash: overwriting isn't enough</h3>
      <p>An SSD moves data around inside itself (wear levelling) and keeps spare cells you can't reach. Writing zeros over <code>/dev/sdX</code> can leave old copies in those cells, so zeroing an SSD is <b>not</b> a reliable wipe. Ask the drive to erase itself instead:</p>
      <ul>
        <li><b>NVMe SSDs</b> (<code>/dev/nvme0n1</code>), with the <code>nvme-cli</code> package. Check what it supports with <code>sudo nvme id-ctrl -H /dev/nvme0</code>, then use crypto erase (<code>--ses=2</code>) if listed, or user-data erase (<code>--ses=1</code>):
        <pre>sudo nvme format /dev/nvme0n1 --ses=1</pre>
        Newer drives also offer <code>nvme sanitize</code>, the most thorough erase.</li>
        <li><b>SATA SSDs</b>: ATA Secure Erase with <code>hdparm</code>. The drive must say <i>not frozen</i> (many computers freeze drives at start-up; suspending and waking the computer often clears it). A temporary password is set, then the erase clears it:
        <pre>sudo hdparm -I /dev/sdX | grep frozen
sudo hdparm --user-master u --security-set-pass p /dev/sdX
sudo hdparm --user-master u --security-erase p /dev/sdX</pre></li>
        <li><b>Quick, not secure:</b> <code>sudo blkdiscard /dev/sdX</code> tells the SSD every block is unused. It's fast and good for reusing a drive yourself, but the drive decides when the cells are really cleared.</li>
        <li><b>Clearing old partitions only:</b> <code>sudo wipefs -a /dev/sdX</code> removes partition tables and file-system signatures (including GPT's backup copy at the end of the disk). The data itself stays.</li>
      </ul>
      <p><b>Connect the drive directly</b> (SATA or M.2 inside the computer) for Secure Erase, Format or Sanitize. Through a USB adapter these commands may not get through, and an interrupted erase can leave the drive locked or unusable. If a SATA erase is interrupted, <code>sudo hdparm --user-master u --security-disable p /dev/sdX</code> removes the password.</p>
      <h3>Windows</h3>
      <p>The drive maker's tool (Samsung Magician, Crucial Storage Executive, WD Dashboard and others) can run Secure Erase or Sanitize. For a whole PC, <i>Settings → System → Recovery → Reset this PC → Remove everything</i>, with <i>Clean data</i> switched on, wipes the system drive before reinstalling Windows.</p>
      <h3>The easiest wipe is planned ahead</h3>
      <p>A drive encrypted from the start (LUKS on Linux, BitLocker on Windows) only holds scrambled data. Destroying the key (or a crypto erase) makes it unreadable in seconds.</p>` },
    { id: "keys", title: "Keyboard shortcuts", html: `
      <h2>Keyboard shortcuts</h2>
      <table><tr><td><code>F1</code></td><td>Help (opens the reference entry for the option under the pointer)</td></tr>
        <tr><td><code>Alt+←</code> / <code>Alt+→</code></td><td>Previous / next command</td></tr>
        <tr><td><code>Alt+W</code> (Linux edition) / <code>Alt+L</code> (Windows edition)</td><td>Show or hide the other system's commands (the blue light)</td></tr>
        <tr><td><code>Ctrl+Shift+C</code></td><td>Copy the command</td></tr>
        <tr><td><code>Alt+1</code> … <code>Alt+${cmd.groups.length}</code></td><td>Switch option tab</td></tr>
        <tr><td><code>←</code> <code>→</code></td><td>Move between tabs when a tab has focus</td></tr>
        <tr><td><code>Esc</code></td><td>Close a dialog or the Explain panel</td></tr>
        <tr><td><code>Enter</code></td><td>In a pattern box, add the pattern (separate several with commas)</td></tr></table>` },
    { id: "licence", title: "Licence & credits", html: `
      <h2>Licence and credits</h2>
      <p>csCommandCoach ${escH(info.version || "")} is free, open-source software by Cameron Stevens / csTechnologies (${link("https://cstevens.ca", "cstevens.ca")}), released under the MIT Licence. It was built with Claude.</p>
      <p>Fonts: Space Grotesk and JetBrains Mono, both under the SIL Open Font License 1.1. The Three Sisters outline in the logo is traced from Cameron's photographs of Fernie, BC.</p>
      <p>rsync is developed by the rsync project (${link("https://rsync.samba.org", "rsync.samba.org")}); find is part of GNU findutils. Robocopy and the Command Prompt are part of Microsoft Windows.</p>` },
  ];
}

function aboutHTML(info) {
  const li = a => a.map(x => `<li>${x}</li>`).join("");
  return `${skyline()}<button class="x" data-close title="Close">✕</button><div class="about-in">
    <div class="top-row">${mark(120)}<div><div class="word"><b>cs</b>Technologies</div>
      <div class="url"><a href="#" data-url="https://cstevens.ca">cstevens.ca</a> &nbsp;·&nbsp; Cameron Stevens &nbsp;·&nbsp; Fernie, BC</div></div></div>
    <p class="appline"><b>csCommandCoach ${info.version || ""}</b> — ${info.os === "windows" ? "Windows edition: Command Prompt &amp; PowerShell" : "Linux edition: active man pages"}. Build a command, understand every part, then run it.</p>
    <div class="cols">
      <div class="col"><div class="h">PERSONAL</div><ul>${li([
        "Lives in Fernie, BC, in the Elk Valley, and paints its heritage streets from his own photographs",
        "Road trips and overlanding, Linux, and keeping older hardware running",
        "Builds software as low-cost gifts to the world, to help people get along better with technology"])}</ul></div>
      <div class="col"><div class="h">PROFESSIONAL</div><ul>${li([
        "Enterprise Support Analyst at Shinydocs since 2022",
        "Scripts in PowerShell and bash; builds apps in Go with Wails",
        "Open-source tools: csPrompter, SpiderWebs, fstab Manager, Fernie.BC Screen Saver",
        "Writes Cameron&rsquo;s Technical Tricks (camstechtricks.blogspot.com)"])}</ul></div>
    </div></div>
    <div class="motto"><span class="o">&gt;</span>Happy to help, any time.<span class="o">_</span></div>
    <div class="legal">MIT Licence · Built with Claude by csTechnologies<br>Fonts: Space Grotesk, JetBrains Mono (SIL OFL)</div>`;
}
