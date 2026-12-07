# Changelog

## 0.5.2 — 6 Dec 2026
- The command drop-down list is gone; the slider is the only way to change command.
- A red/green light to the left of the slider adds the other system's commands: red is this system's only, green is both. **Alt+W** toggles it in the Linux edition, **Alt+L** in the Windows edition. The choice is remembered.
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
