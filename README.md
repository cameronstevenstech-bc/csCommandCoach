# csCommandCoach

**Build, understand and run the command-line tools people find tricky.** A free, open-source learning tool that's also practical, by Cameron Stevens / [csTechnologies](https://cstevens.ca). It was called csCopyCoach up to version 0.3.0.

![find: options on tabs, a colour-coded command, and an Explain panel](docs/screenshots/find.png)

| rsync running, with estimated progress | FOR, with the PowerShell way |
|---|---|
| ![rsync copy in the built-in terminal](docs/screenshots/rsync-run.png) | ![FOR /F reading a CSV column, with its PowerShell equivalent](docs/screenshots/for-powershell.png) |

## Download

Get the latest files from the **[Releases](../../releases)** page:

| File | For |
|---|---|
| `cscommandcoach_VERSION_amd64.deb` | Kubuntu, Ubuntu (22.04 and later), Debian, Mint, Pop!_OS (64-bit). Installs the libraries it needs. |
| `cscommandcoach-linux-amd64` | any 64-bit Linux with GTK 3 and WebKitGTK 4.1, no install needed |
| `cscommandcoach-windows-amd64.exe` | Windows 11 and Windows Server (64-bit; uses WebView2). Tested on Windows 11 Pro and Windows Server. |
| `SHA256SUMS.txt` | checksums to verify the downloads |

- Pick a command from the list at the top, fill in the folders or text it works on, and tick options grouped on tabs.
- The command builds up as you go, coloured by what each part does. Anything that deletes or changes files is red and underlined, and its tab turns red.
- Point at any option, or any part of the command, to see what it does and how it changes the result. A plain-English panel sums up the whole command and warns about risky combinations and well-known traps.
- **Copy** the command, **Dry run** it, or **Run** it in a built-in terminal. Copies show a progress bar, speed and time left.
- Windows commands show **the PowerShell way** alongside, and cron shows **the systemd timer way**.
- Click the command name for the list of commands, or use **‹ ›** to step between them (or **Alt+←** / **Alt+→**, or click a dot). The blue light to the right adds the other system's commands: lit is on, dark is off (**Alt+W** in the Linux edition, **Alt+L** in the Windows edition).
- Point at anything in the header (or at Help, About, Simulation and Settings in the footer) and the orange-framed box at the top right explains it.
- **F1** opens the help: general pages, pages for the current command, and its full option reference. **About** shows csTechnologies and cstevens.ca.
- **Simulation mode is on by default.** The green **Simulation** light in the footer (or **Alt+S**, or **Settings**) switches it. While it's on, Run becomes **Simulate**: you see the command and realistic sample output, and nothing runs or changes. Switch it off to run commands for real.
- **Guardrails:** anything risky asks "Are you sure?" first. Commands that delete or overwrite with no way back also ask "Are you really sure?" and only run once you type the word shown.
- Fits narrow windows. The tabs shorten, the Explain panel slides out from the header, and the scrollbars stay thin and navy.

## Editions and commands

Each computer gets its own edition, chosen automatically:

| | Linux edition ("active man pages") | Windows edition ("Command Prompt & PowerShell") |
|---|---|---|
| Copying | **rsync** | **Robocopy** |
| Searching / loops | **find** | **FOR** |
| Scheduling / permissions | **cron** (with the systemd-timer way) | **ICACLS** |
| Classic copying | (rsync above) | **COPY & XCOPY** |
| Remote computers / clean-ups | **ssh & scp** (connect, run, copy, keys, shortcuts) | **FORFILES** |
| Searching inside files | **grep**, including fgrep and egrep (with the pattern helper) | **FINDSTR & FIND** (with the pattern helper) |
| Projects | **git** (status, history, stage, commit, push & pull, branches, undo, tags, clone) | (git runs on Windows too: switch on the blue light) |
| Services and logs / variables | **systemctl & journalctl** | **SET & ECHO** (variables, `%` vs `%%`, .bat vs .cmd, setx) |
| Editing text | **sed** (find and replace, with Preview and `-i.bak`) and **awk** (columns, filters, totals) | (PowerShell's -replace and Import-Csv are shown with them) |
| Coming next | Processes (ps, pgrep, pkill), apt, ip, tar, ffmpeg, sudo, xargs, ln, rm, dd | sfc & DISM, TASKLIST & TASKKILL, winget, netsh & ipconfig, SCHTASKS, net use, MKLINK, DIR, DEL & RMDIR, diskpart, bcdedit |

The full plan is in the project's `cscommandcoach/ROADMAP.md`. Click the blue light beside the slider (it lights up) to explore the other system's commands. They can be built and learned, but not run, on this computer.

On Linux, `rcopy` is a small RDMA network test program, not a Robocopy equivalent; rsync is.

## Install

**Linux (.deb):** double-click `cscommandcoach_0.5.0_amd64.deb`, or run

```bash
sudo apt install ./cscommandcoach_VERSION_amd64.deb
```

It adds `cscommandcoach` and an app-menu entry with the `>cs_` icon. Remove it with `sudo apt remove cscommandcoach`.

**Windows:** run `cscommandcoach-windows-amd64.exe`. No installer yet.

csCommandCoach opens in its own window (GTK + WebKitGTK on Linux, WebView2 on Windows); no web browser is needed.

## Building

```bash
./build.sh native          # the app for Linux -> dist/cscommandcoach-native
./build.sh native-windows  # the app for Windows (cross-compiled) -> dist/cscommandcoach-native.exe
./build.sh deb             # Linux .deb of the native build -> dist/cscommandcoach_VERSION_amd64.deb
./build.sh test            # tests, including real rsync and find runs
./build.sh                 # developer build only: the same interface served to a browser window
                           # (used by the automated interface tests; not released)
```

- **Requirements:** Go (go.mod targets 1.22; built and tested with 1.24). The `.deb` also needs `dpkg-deb`, which every Debian/Ubuntu system has.
- **Windows icon:** the `.exe` gets its icon when `x86_64-w64-mingw32-windres` is installed (`sudo apt install binutils-mingw-w64-x86-64`). The ready-made `rsrc_windows_amd64.syso` is included, so a plain `go build` for Windows has the icon too.
- **Native builds:** need `sudo apt install libgtk-3-dev libwebkit2gtk-4.1-dev` first. The Windows one cross-compiles from Linux (no extra tools).

## Project layout

```
native/main.go       the app: native Wails build (separate Go module)
main.go              developer build (HTTP on 127.0.0.1 + a browser app window), used for automated tests
core/                finding programs, folder dialogs, running, progress, exit codes (+ tests)
webui/web/
  index.html, style.css, app.js     the shared interface
  registry.js                       how commands plug in, shared quoting helpers
  commands/copy.js                  rsync and Robocopy
  commands/find.js                  find
  commands/cron.js                  cron, with the systemd timer way
  commands/for.js                   FOR, with the PowerShell way
  commands/icacls.js                ICACLS, with the PowerShell way
  commands/ssh.js                   ssh, scp, ssh-keygen, ssh-copy-id and ~/.ssh/config shortcuts
  commands/forfiles.js              FORFILES, with the PowerShell way
  commands/pattern.js               the pattern helper and live test shared by grep and FINDSTR
  commands/grep.js                  grep
  commands/findstr.js               FINDSTR & FIND, with the PowerShell way
  commands/wincopy.js               COPY & XCOPY, with the PowerShell way
  help.js, brand.js, fonts/         F1 help and About, the >cs_ logo, fonts
winres/              Windows icon and version details
packaging/           AppStream metadata for software centres (developer name, description, licence)
```

**Adding a command:** create a file in `webui/web/commands/` that calls `registerCommand({...})`, with its options, presets, input fields, `build`, `summary`, optional `danger`, `explain`, `powershell` and `help`. Then add a `<script>` line for it in `index.html`. If it needs to run, add an engine in `core/app.go`. The tabs, Explain panel, help reference and terminal come for free.

## What happens when you press Run

- Commands run directly, without a shell, so paths with spaces are passed safely. Command Prompt lines (FOR) run with `cmd /d /s /c`, exactly as shown.
- To show progress, copies get a few extra options, listed at the top of the terminal: `--info=progress2 --no-inc-recursive` for rsync, `/BYTES` (and `/TEE` with a log) for Robocopy. **Copy command** gives you the command without them.
- Anything that deletes or changes files asks first, with a **Dry run first** button. How each command dry-runs:
  - rsync: `-n`
  - Robocopy: `/L`
  - find: the action is swapped for `-print`, so you see the list
  - FOR: `echo` goes in front of the DO command
  - cron: **Preview** shows your crontab with the new line, without saving
  - ICACLS: shows the current permissions
  - ssh & scp: **Test connection** logs in and runs `true`; making a key: shows the existing key's fingerprint; shortcuts: **Preview**
  - FORFILES: puts `echo` in front of the command, so you see each one
- Progress and time left are estimates.
- Exit codes are translated into plain language.
- Passwords can't be typed in for you. Use SSH keys, or copy the command into a terminal.

## Testing status (0.20.0)

| Area | Status |
|---|---|
| Interface: rsync, find | Tested: real runs, dry runs, delete confirmations, progress, the command list, help, narrow layouts |
| find traps (`-size` rounding, `-mtime` whole days, `-delete` order) | Checked against GNU findutils 4.9 |
| cron | Schedules, traps and next runs tested; **Add to my crontab** and **Preview** tested against a real crontab (backup, no edits to existing lines, duplicates skipped); cron's PATH checked on a real cron daemon; every systemd `OnCalendar` checked with `systemd-analyze` |
| ssh & scp | Every task tested in the interface against a real OpenSSH 9.6 server: test connection (unknown host fails, accept-new works), remote command, scp of a folder with spaces, ssh-keygen (and refusing to overwrite), **Add to my ssh config** (backup, private file, duplicate names refused). The -p/-P trap, BatchMode and the "first value wins" config rule checked on real tools. ssh-copy-id is built only (it needs a password typed in a terminal) |
| grep | Run in the interface against real files with GNU grep 3.11 (found, nothing found, sub-folders, file lists). The live test's pattern conversion agrees with GNU grep on 344 combinations |
| FINDSTR & FIND | Command building, warnings and the live test checked against Microsoft's findstr reference. Run on Windows 11 Pro and Windows Server (native build) by Cameron, Dec 2026 |
| FORFILES | Command building, dry runs and warnings checked in the interface against Microsoft's forfiles reference. Run on Windows 11 Pro and Windows Server (native build) by Cameron, Dec 2026 |
| ICACLS | Command building checked in the interface against Microsoft's icacls reference. Run on Windows 11 Pro and Windows Server (native build) by Cameron, Dec 2026 |
| `.deb` (native) | Built and installed by GitHub on every push (proves its GTK/WebKitGTK dependencies resolve); the native Linux app runs on Kubuntu 26.04 (Cameron, Dec 2026) |
| Robocopy and FOR command building | Checked in the interface. FOR syntax checked against Microsoft's FOR reference |
| Windows `.exe` (native, WebView2) | Runs on Windows 11 Pro and Windows Server (Cameron, Dec 2026): Robocopy, FOR, ICACLS, FORFILES, FINDSTR & FIND |
| systemctl & journalctl | Command building and samples checked in the interface; this test environment has no running systemd, so real runs are for Kubuntu |
| SET & ECHO | Checked against Microsoft's set, setx and echo references; real runs are for Windows |
| sed & awk | The app's previews agree with GNU sed 4.9 on 575 combinations and mawk 1.3.4 on 480; real runs in the interface (Preview, `-i.bak` edit, per-group totals) |
| Simulation & guardrails | Every preset simulated; both guardrail steps tested with a real rsync Mirror |
| Native builds | Compiled by GitHub for every push and release; Linux runs on Kubuntu 26.04, Windows on Windows 11 Pro and Windows Server |

## Contributing and releases

See [CONTRIBUTING.md](CONTRIBUTING.md). The main rule: every explanation is fact-checked against the official manual or by trying it. What changed in each version is in [CHANGELOG.md](CHANGELOG.md).

GitHub Actions run the tests and builds on every push. To publish a release, set `AppVersion` in `core/app.go` (and `winres/cscommandcoach.rc`), add the version to `CHANGELOG.md`, then push a matching tag:

```bash
git tag v0.20.0 && git push origin v0.20.0
```

The Release workflow attaches the files above to the release. It also tries the native Wails build, which needs GitHub's runner and doesn't need your machine.

## Licence

MIT, © 2026 Cameron Stevens. Fonts: Space Grotesk and JetBrains Mono, under the SIL Open Font License 1.1. Built with Claude by csTechnologies.
