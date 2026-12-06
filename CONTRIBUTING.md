# Contributing to csCommandCoach

Thanks for helping. csCommandCoach is a learning tool, so **accuracy comes first**: every explanation should be true, plainly worded, and checked.

## Ground rules
- **Fact-check every option** against the official manual (GNU, Microsoft Learn, the rsync man page) or by trying it. If behaviour differs between versions or systems (GNU vs BSD find, Windows 10 vs 11), say so.
- **Plain language.** Each option has a *what it does* and a *how it changes the result*. Write them for someone new to the command line.
- **Safety first.** Anything that deletes or changes files must be marked `risk: "danger"` or reported by the command's `danger()`. It must have a working dry run, and must warn about wide targets such as `/`, a drive root or a home folder. See the "Destructive commands" list in the roadmap.
- **No new dependencies** in the window build: it uses the Go standard library and plain HTML/CSS/JS only.

## Adding a command
1. Create `webui/web/commands/<name>.js` that calls `registerCommand({...})`. `find.js` is a good example.
   - **What it shows:** `options`, `groups` (tabs), `presets` and `fields` (the boxes at the top).
   - **What it does:** `build(ctx)` (writes the command line), `summary(ctx)` (plain-English bullets and warnings), `danger(ctx)` and the dry-run behaviour.
   - **Teaching extras:** `explain(id)` for the program, paths and keywords; `help(info)` for its own F1 pages; and, for Windows commands, `powershell(ctx)`.
2. Add a `<script src="commands/<name>.js">` line to `webui/web/index.html`.
3. If csCommandCoach should *run* it, add an engine in `core/app.go`: find the program, set `CanRun` and `WhyNotRun`, and explain its exit codes in `core/job.go`.
4. Run `./build.sh test`, then try the command in the app: every preset, a dry run, and a narrow window.

## Building
See the README: `./build.sh`, `./build.sh deb`, `./build.sh native`, `./build.sh test`.

## Reporting a problem
Open an issue with your system (Kubuntu 26.04, Windows 11 …), the command shown in the app, what you expected and what happened.
