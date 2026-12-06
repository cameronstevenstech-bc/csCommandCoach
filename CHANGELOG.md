# Changelog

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
