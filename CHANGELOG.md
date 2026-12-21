# Changelog

## 0.20.0 (21 Dec 2026)

The first part of the full command set. The rest follows in later 0.2x releases, then 1.0.0.
- **New: Simulation mode, on by default.** A green **Simulation** light in the footer, between About and Settings (or Alt+S, or the new **Settings** box) switches it.
  - With it on, the Run button becomes **Simulate**: the terminal shows what would happen, marked SIMULATION, and nothing runs or changes.
  - It works for every command, on either system, including ones that need sudo or belong to the other edition.
  - **Every command shows realistic sample output**, labelled as examples. It follows your choices: rsync with `-i` shows the itemised list, Robocopy shows its summary table and exit code, FOR fills in `%~zI` with a size, and FIND `/C` shows a count. git and systemctl carry their own; the older commands' samples are in `commands/samples.js`.
  - The "Are you sure?" checks still appear, so you practise them too.
  - The setting is remembered.
- **New: "Are you really sure?"** for commands that delete or move files away. After "Are you sure?", a second step shows the command again; Run stays greyed out until you type a word shown on screen, different each time (any case; Enter works).
  - Applies to: rsync `--delete`, `--delete-excluded`, `--remove-source-files` (Mirror, Move); Robocopy `/MIR`, `/PURGE`, `/MOV`, `/MOVE`; `find -delete` and `-exec rm` and similar; FORFILES `del` and `rd`; FOR when its DO command deletes.
  - Risky but non-deleting commands (git's "throw away my edits", force push, service changes) keep the single "Are you sure?".
  - It also appears in simulation, for practice. It's ready for dd and diskpart to require the disk's name as well.
- **New: Settings** (footer): Simulation mode, and showing the other edition's commands.
- **New: sed** (Linux). Find and replace, delete lines, show lines (by number, or from one pattern to another), and add a line after or before matches.
  - **Plain text by default:** dots, stars and slashes match themselves; csCommandCoach adds sed's backslashes and picks a separator your text doesn't use (`s|/usr/local|/opt|g`). Basic and `-E` extended regex too, with the pattern helper.
  - **Changing the file is a choice:** show the result (default), `-i.bak` (one "Are you sure?") or `-i` with no backup (the "Are you really sure?" step). **Preview** prints only the lines that would change (`-n …p`).
  - A **try-out** box shows the result on pasted lines. The model was checked against GNU sed 4.9 on 575 combinations.
  - Help pages: sed in five commands, editing in place safely (`-iE`, `-n` with `-i`, `> same-file`), slashes and `&`.
- **New: awk** (Linux). Pick columns, keep matching rows, add up / average / largest (also per group), count lines or values.
  - Separator choices (spaces, commas, tabs, colons, semicolons, bars), skip the headings line, output separator.
  - Programs use only what every awk has, so they work with mawk (Ubuntu and Kubuntu's default), gawk and busybox. gawk 5.3's `--csv` is offered, with a warning that mawk lacks it. The engine note says which awk you have.
  - Checked against mawk 1.3.4 on 480 combinations. Help pages: awk in one minute, which awk, awk traps.
- **New: SET & ECHO** (Windows). Show, set, do arithmetic (`set /a`), ask (`set /p`), cut or replace part of a variable (`%NAME:~0,4%`, `%NAME:old=new%`), and print a message (ECHO).
  - A **Command Prompt / .bat file / .cmd file** switch writes it for where it will run: in a batch file a literal `%` becomes `%%`.
  - Help pages cover quoting (`set "NAME=value"`), `%` vs `%%`, delayed expansion (`!VAR!`), the `.bat` vs `.cmd` ERRORLEVEL difference, ECHO's traps (`echo:`, `^&`, `>file echo`), and `setx` (new windows only, the 1024-character cut, why not to use it on PATH).
  - Each has the PowerShell way and sample output. Prompt lines run here; batch-file forms are for copying.
- **New: systemctl & journalctl** (Linux). Six tasks:
  - Check a service (`status`) and List services (running, failed, all loaded, or installed with whether they start at boot).
  - Start / stop / restart / reload, and Start at boot (`enable` / `disable`, with `--now`).
  - Read the logs: `journalctl -u`, this boot or the one before (`-b`, `-b -1`), `--since`, errors only (`-p err`), last N lines, newest first, kernel only, follow.
  - Timers (`list-timers`).
  - Changing system services needs sudo, so those commands are written for a terminal; *Check it first* runs `status`. *My own services* (`--user`) can be changed right here.
  - Runs set `SYSTEMD_PAGER=cat` so nothing waits for a pager. Exit codes 3 (not running) and 4 (no such service) are explained.
  - Help pages: start vs enable, why did my service fail, who can read the logs.

## 0.8.0 — 18 Dec 2026
- **New: git** (Linux edition; git also runs on Windows). Nine tasks:
  - **What's changed?** (`status`) and **History** (`log --oneline --graph --all -n 20`).
  - **Stage** (`add -A`, `-u` or named files; dry run `add -n`) and **Commit** (`-m`, `-a`; dry run `commit --dry-run`).
  - **Push & pull:** pull with `--ff-only` / `--rebase` / `--no-rebase`, checked first with `fetch --dry-run`; push with `-u`, `--follow-tags`, `push --dry-run`, and `--force-with-lease` as the only (confirmed) force option.
  - **Branches:** list (`branch -a -vv`), new (`switch -c`), switch, delete (`branch -d`).
  - **Undo:** unstage (`restore --staged`), throw away edits (`restore`, confirmed), fix the last commit (`commit --amend`), undo the last commit keeping the work (`reset --soft HEAD~1`), undo a pushed commit (`revert`).
  - **Tags:** list, make (plain or annotated), push, delete here, delete on the remote (`push origin :refs/tags/NAME`, confirmed). Warns to pull before tagging.
  - **Clone,** checked first with `ls-remote`.
  - Every command uses `git -C FOLDER`, so the folder is in what you copy.
  - **Help pages:** how git saves work, "push rejected (fetch first)", moving a tag put on the wrong commit, which undo to use, and running git here.
  - **Never hangs:** runs set `GIT_TERMINAL_PROMPT=0`, `GIT_EDITOR=true` and `GIT_PAGER=cat`. Exit codes 1, 128 and 129 are explained.
- **rsync recipes** added to *Handy recipes*: whole-system backup, dated snapshots with `--link-dest`, backup over ssh, resuming an interrupted copy (`-P`), and copying only the folder structure.
- **New help page: Wiping a drive, hard disks vs SSDs.** Why zeroing an SSD isn't a reliable wipe, and what to use instead: NVMe `nvme format --ses=1/2` or `nvme sanitize`, SATA ATA Secure Erase with `hdparm` (and the "frozen" state), `blkdiscard`, `wipefs -a`, the drive makers' Windows tools, Reset this PC with *Clean data*, and encrypting from the start.
- **Window size:** the native window now opens at 1200 × 1010 when the screen has room, shrinks to fit when it doesn't, and fills small screens (the Steam Deck's 1280 × 800, 1366 × 768 laptops). The minimum is 1000 × 640, lowered automatically on screens too small for it.
- **CI** keeps each push's builds as a download for 30 days (Actions → the run → Artifacts), and no longer fails when GitHub's runner can't reach packages.microsoft.com.
- **New: COPY & XCOPY** (Windows). One entry beside Robocopy, with a switch between the two.
  - **COPY:**
    - copy files;
    - join files into one (`/B` binary or `/A` text);
    - update a file's date (`copy /b file +,,`, the Windows cousin of `touch`).
  - **XCOPY:**
    - sub-folders (`/S`, `/S /E` or structure only with `/T /E`);
    - hidden files `/H`;
    - only newer `/D` or changed since a date `/D:MM-DD-YYYY`;
    - existing only `/U`, `/EXCLUDE:`;
    - folder `/I`, keep going `/C`, keep read-only `/K`;
    - `/V /Z /J`, `/F /Q`.
  - **Dry runs:** XCOPY adds `/L`, and COPY lists its sources with `dir /b`.
  - **Warns about the traps** from Microsoft's references: a missing destination folder becomes a *file*; a wildcard into a non-folder joins everything into one file; XCOPY's "file or directory?" question; hidden files skipped and read-only marks dropped by default; text-mode joins stopping at Ctrl+Z; paths over 255 characters.
  - **Prompts:** both ask before replacing files and nobody can answer here, so running in the app needs `/Y` (and `/I` for XCOPY). The app explains this instead of hanging.
  - **XCOPY's exit codes** (0, 1, 2, 4, 5) are explained.
  - **The PowerShell way:** `Copy-Item … -WhatIf`, `Get-Content | Set-Content`, `LastWriteTime = Get-Date`.
- A task can now have no options at all; the tabs area says so instead of showing unrelated tabs.
- **Native only.** Releases now contain only the native builds, which open in their own window with no browser:
  - **The `.deb`** installs the native program and depends on GTK 3 and WebKitGTK 4.1, so apt installs them.
  - **The Windows `.exe`** uses WebView2.
  - **The browser-window build** is no longer released; it stays in the code for development and the automated interface tests.
  - **`cscommandcoach --version`** now works in the native build.
- Windows edition tested on Windows 11 Pro and Windows Server (Robocopy, FOR, ICACLS, FORFILES, FINDSTR & FIND).
- **grep now includes fgrep and egrep,** the old names for `grep -F` and `grep -E`:
  - **Labels:** the pattern types say which old command each one replaces.
  - **A switch:** *Write it the old way* builds and runs the fgrep / egrep form.
  - **A help page** explains their history: deprecated upstream since 2007; since GNU grep 3.8 they print an "obsolescent" warning, which Fedora shows and Debian/Ubuntu remove.

## 0.7.1 — 11 Dec 2026
- The native build's window could not be made narrower than 1,000 pixels (a minimum set before the layout worked in narrow windows). It now goes down to 440 × 520, matching the layout.
- **Header and footer tidy-up:**
  - **Hint box:** the hint text now sits in a fixed-size box with a fine orange rounded frame, centred in the header. Its size never changes as the text changes; long hints are cut to two lines. In narrow windows it takes its own row.
  - **Help (F1) and About** moved to a small, quiet footer on the left.
  - **Copyright and version** (© 2026 Cameron Stevens · csTechnologies · v0.7.1) sit discreetly on the right of the footer.

## 0.7.0 — 11 Dec 2026
- **New: grep** (Linux).
  - **Options:** pattern type (`-E` extended, the default; plain basic; `-P` Perl-style; `-F` plain text), ignore case, whole words or lines, inverted search, sub-folders with include/exclude, skip binary files, line numbers, count, list files, only the matching part, context lines, a match limit.
  - **Explains grep's exit codes:** 1 means "nothing found", not an error; 2 means an error.
  - **Warns about the traps:**
    - plain grep treats `+ ? | ( ) { }` as ordinary characters (checked with GNU grep 3.11);
    - `*` in a pattern isn't "anything";
    - a file-name wildcard typed as the pattern;
    - a folder without `-r`.
- **New: FINDSTR & FIND** (Windows).
  - One command, with a switch between the two.
  - **Always writes `/R` or `/L`,** so nobody has to remember which is the default.
  - **Shows that spaces separate words** (a line with any of them matches), and that `/C:` keeps a phrase together.
  - **Warns about FINDSTR's missing pattern symbols** (no `+ ? | ( ) { }`).
  - **Runs through cmd exactly as shown,** so FIND gets the quotes it requires.
  - **The PowerShell way:** `Select-String`, which ignores case by default (the opposite of FINDSTR).
- **New: the pattern helper,** shared by both.
  - Building blocks (any character, repeat, one or more, start/end of line, digit, letter, sets, word edge, OR, group) insert the right syntax for the chosen pattern type, or explain why that type doesn't have it.
  - **Live test:** paste sample lines and see which would be shown, with the matches highlighted, before searching anything.
  - The live test agrees with real GNU grep on 344 combinations of pattern, pattern type, `-i` and `-w`.

## 0.6.1 — 7 Dec 2026
- **The command list is back:** click the command name for a drop-down of every command. The **‹ ›** slider, the dots and the **blue light** all stay.
- With the blue light on, your own system's commands come first and the other system's follow under their own heading, in both the list and the slider.
- **Native builds on GitHub releases, for Linux and Windows.** They open in their own window and need no browser: WebKitGTK on Linux, WebView2 on Windows. The Windows native build is new (`./build.sh native-windows`, cross-compiled), and both are now checked on every push.

## 0.6.0 — 6 Dec 2026
- **New: ssh & scp** (Linux). One command with six tasks: Connect, Run a command there, Copy files (scp), Make a key, Install my key, Make a shortcut.
  - **Writes the right port flag for each tool:** ssh and ssh-copy-id use `-p`, scp uses `-P`. With scp, `-p 2222` makes it look for a local file called 2222 (checked).
  - **Test connection** logs in and runs `true`, without changing anything.
  - **Runs here without hanging:** csCommandCoach adds `BatchMode=yes` and a 15-second timeout, and says so. Interactive logins and ssh-copy-id (which needs your password once) are built here and run in a terminal.
  - **Trust a computer the first time** (`StrictHostKeyChecking=accept-new`): accepts a new host key, but still refuses a changed one.
  - **Make a key:** ssh-keygen ed25519 by default. It never overwrites an existing key, and explains passphrase or no passphrase.
  - **Make a shortcut:** adds a `Host` entry to `~/.ssh/config`. It backs up the file first, never edits existing entries, refuses a name already in use, and keeps the file private. It also explains the "first value wins" rule (checked).
  - **The rsync way** for copies.
  - **Help pages:** keys, fingerprints and the "host identification has changed" warning (with `ssh-keygen -R`), common traps, and scp vs rsync vs sftp.
  - Tested against a real OpenSSH 9.6 server.
- **New: FORFILES** (Windows).
  - **Choices:** folder, pattern, sub-folders; age as older than N days, or since or before a date.
  - **Actions:** list, list with details, delete files (folders skipped), remove empty folders, move, or your own command with insertable `@variables`.
  - **List what it would touch** puts `echo` in front of every command.
  - **Warnings:**
    - `/D +7` with days finds nothing; it doesn't mean "last 7 days".
    - Dates must be in this PC's regional format.
    - `*.*` only matches names with a dot.
    - UNC paths aren't accepted.
    - @path and friends already come quoted.
  - **The PowerShell way:** Get-ChildItem / Where-Object / Remove-Item -WhatIf.
- Commands can now show tabs, options and fields only when they're relevant (used by ssh's tasks), and use a different program per task.
- Manual links added for cron, ICACLS, ssh and FORFILES.

## 0.5.2 — 6 Dec 2026
- The command drop-down list is gone; the slider is the only way to change command.
- A blue light to the right of the slider adds the other system's commands: dark is this system's only, lit is both. **Alt+W** toggles it in the Linux edition, **Alt+L** in the Windows edition. The choice is remembered.
- Point at anything in the header and a line under Help and About explains it. The header is a little taller to hold that line, so nothing pops up over the page. In narrow windows the line moves under the slider.
- The header fits at every window width from 420 pixels up (checked at twelve widths).

## 0.5.1 — 6 Dec 2026
- The command picker is now a slider: **‹ cron — Run a command on a schedule ›**.
  - Step with the **‹ ›** arrows or **Alt+← / Alt+→**; it wraps round at the ends.
  - Dots underneath show where you are; click one to jump.
  - The box keeps a fixed width so the arrows don't move, and the name slides in (no motion if your system asks for reduced motion).
  - Narrow windows show just **‹ cron ›**.

## 0.5.0 — 6 Dec 2026
- **New: cron** (Linux).
  - **Schedule builder:** the five time fields and `@` shortcuts, a plain-English description, and the next three run times.
  - **Warnings for the traps:** cron's short PATH (checked: `/usr/bin:/bin` on Ubuntu), `%` meaning new line (escaped automatically), day-of-month OR day-of-week, every-minute accidents, `sudo` in cron, lost output, and clock changes at 2 am.
  - **Use my rsync / find command** buttons put a command you built straight into the schedule, with the program's full path.
  - **Options:** log file or discard output, start folder, `flock` to stop overlapping runs, lower priority.
  - **Add to my crontab** backs up your current crontab, never edits existing lines, adds a dated comment, and skips exact duplicates. **Preview** shows the result without changing anything.
  - **The systemd timer way:** the matching `.service` and `.timer` files, with `Persistent=true` and the commands to enable them. Every generated `OnCalendar` expression was checked with `systemd-analyze calendar`.
- **New: ICACLS** (Windows).
  - **Actions:** show, back up (`/save`), grant / grant:r, deny, remove, inheritance, reset, owner and restore.
  - **Rights and inheritance:** the basic rights, inheritance flags `(OI)(CI)(IO)(NP)`, and SIDs for common accounts (works on any language of Windows).
  - **Scope options:** `/T`, `/C`, `/L` and `/Q`.
  - **Dry run** shows the current permissions. Warnings cover deny, `/inheritance:r`, and `/T` on drives or system folders.
  - **The PowerShell way:** `Get-Acl` / `Set-Acl` with `-WhatIf`.
- The side panel shows "the other way" for any command: PowerShell for Windows commands, systemd timers for cron.
- Commands can relabel the Run and Dry run buttons (e.g. *Add to my crontab* / *Preview*).

## 0.4.0 — 6 Dec 2026
- **Renamed csCopyCoach to csCommandCoach.** The rsync/Robocopy switch is now a list of commands, and each command is its own module in `webui/web/commands/`.
- **Two editions, chosen automatically:** Linux edition ("active man pages") and Windows edition ("Command Prompt & PowerShell"). The other system's commands can be shown in build-and-learn mode.
- **New: `find`** (Linux).
  - Options for where to look, what to match, size and age, actions and output.
  - Presets for common searches.
  - Warnings for its classic traps, checked against GNU findutils 4.9: `-size -1M` rounding, whole days in `-mtime`, and actions placed before tests.
  - Dry run lists the matches instead of deleting or running anything.
- **New: `FOR`** (Windows).
  - Command Prompt `%I` / batch-file `%%I` switch.
  - `/D`, `/R`, `/L` and `/F`, with the `/F` parsing options and quoting rules.
  - Insertable `%~` modifiers.
  - Dry run puts `echo` in front of the DO command.
  - "The PowerShell way" panel, with `-WhatIf` on destructive commands. Robocopy gets a PowerShell note too.
- Command Prompt lines run with `cmd /d /s /c`; any command can be given a folder to run in.
- **Packaging:** a Linux `.deb` (`./build.sh deb`), and a Windows `.exe` with its icon and version details.

## 0.3.0 — 3 Dec 2026
- Fits narrow windows: tab names shorten, then become coloured dots, and below about 920 px the Explain panel slides out from the header.
- Presets became compact pills. **Clear all** moved next to them.
- Thin, navy scrollbars that brighten only when you're over them.

## 0.2.0 — 2 Dec 2026
- Options are grouped on tabs, with counts, and a red Delete & move tab when anything deletes.
- Clicking part of the command opens its tab. `Alt+1`…`Alt+6` switch tabs.

## 0.1.0 — 2 Dec 2026
- First version (csCopyCoach): a visual builder for rsync and Robocopy.
  - Colour-coded command line with explanations for every option.
  - Dry run and delete confirmations.
  - Built-in terminal with estimated progress, speed and time left.
  - F1 help, and an About box with the `>cs_` logo and the Three Sisters skyline.
