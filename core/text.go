package core

// grep (Linux edition). Checked with GNU grep 3.11: exit 0 = lines found,
// 1 = nothing found, 2 = an error (even when some lines were found).
// FINDSTR and FIND (Windows edition) run through the cmd engine, exactly as shown.

import (
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

func findGrep() EngineInfo { return findGrepNamed("grep") }

// findGrepNamed finds grep, or its old aliases fgrep (= grep -F) and egrep (= grep -E).
func findGrepNamed(name string) EngineInfo {
	e := EngineInfo{ID: name, Name: name}
	if runtime.GOOS == "windows" {
		e.WhyNotRun = "grep is a Linux command. On Windows, FINDSTR and PowerShell's Select-String do the same job."
		return e
	}
	p, err := exec.LookPath(name)
	if err != nil {
		e.WhyNotRun = name + " wasn't found. grep is part of every Linux system; fgrep and egrep are old aliases some systems no longer install (use grep -F / grep -E)."
		return e
	}
	if name != "grep" { // a two-line script that runs grep; report grep's version
		if g, err := exec.LookPath("grep"); err == nil {
			if out, err := exec.Command(g, "--version").Output(); err == nil {
				first := strings.TrimSpace(strings.SplitN(string(out), "\n", 2)[0])
				if f := strings.Fields(first); len(f) > 0 {
					e.Version = f[len(f)-1]
				}
			}
		}
		e.Path, e.CanRun = p, true
		return e
	}
	e.Path, e.CanRun = p, true
	if out, err := exec.Command(p, "--version").Output(); err == nil {
		// "grep (GNU grep) 3.11" -> "3.11 (GNU)"
		first := strings.TrimSpace(strings.SplitN(string(out), "\n", 2)[0])
		if f := strings.Fields(first); len(f) > 0 {
			e.Version = f[len(f)-1]
			if strings.Contains(first, "GNU") {
				e.Version += " (GNU)"
			}
		}
	}
	return e
}

func grepExit(code int) Exit {
	switch code {
	case 0:
		return Exit{Code: 0, OK: true, Meaning: "Found matching lines."}
	case 1:
		return Exit{Code: 1, OK: true, Meaning: "Nothing matched. That's not an error: grep uses code 1 for 'no lines found'. Try the pattern on sample lines, or tick Ignore case."}
	}
	return Exit{Code: code, Meaning: "grep met an error (code 2): a file it couldn't read, a folder without -r, or a pattern it couldn't understand. Any lines it found are shown above; the message just above says what went wrong."}
}

// sed and awk (Linux edition). sed's exit codes are from the GNU sed manual:
// 0 success, 1 invalid command or pattern, 2 an input file couldn't be opened
// (sed carried on with the rest), 4 an I/O error (sed stopped).
// "awk" is whichever program the system links it to: mawk on Ubuntu/Kubuntu desktops,
// gawk on Fedora (and on Ubuntu wherever gawk is installed), busybox awk on some small systems.

func findSed() EngineInfo {
	e := EngineInfo{ID: "sed", Name: "sed"}
	if runtime.GOOS == "windows" {
		e.WhyNotRun = "sed is a Linux command. On Windows, PowerShell's -replace does the same job."
		return e
	}
	p, err := exec.LookPath("sed")
	if err != nil {
		e.WhyNotRun = "sed wasn't found. It's part of every Linux system."
		return e
	}
	e.Path, e.CanRun = p, true
	if out, err := exec.Command(p, "--version").Output(); err == nil {
		first := strings.TrimSpace(strings.SplitN(string(out), "\n", 2)[0])
		if f := strings.Fields(first); len(f) > 0 {
			e.Version = f[len(f)-1]
			if strings.Contains(first, "GNU") {
				e.Version += " (GNU)"
			}
		}
	}
	return e
}

// awkFlavour names the awk behind a path: "gawk", "mawk", "busybox" or "awk".
func awkFlavour(p string) string {
	real := p
	if r, err := filepath.EvalSymlinks(p); err == nil {
		real = r
	}
	base := filepath.Base(real)
	for _, n := range []string{"gawk", "mawk", "busybox", "original-awk", "nawk"} {
		if strings.HasPrefix(base, n) {
			return n
		}
	}
	return "awk"
}

func findAwk() EngineInfo {
	e := EngineInfo{ID: "awk", Name: "awk"}
	if runtime.GOOS == "windows" {
		e.WhyNotRun = "awk is a Linux command. On Windows, PowerShell's Import-Csv and ForEach-Object do the same jobs."
		return e
	}
	p, err := exec.LookPath("awk")
	if err != nil {
		e.WhyNotRun = "awk wasn't found. Install it with: sudo apt install gawk (or mawk)."
		return e
	}
	e.Path, e.CanRun = p, true
	fl := awkFlavour(p)
	e.Version = fl
	if fl == "gawk" || fl == "mawk" {
		arg := "--version"
		if fl == "mawk" {
			arg = "-Wversion" // older mawk releases don't know --version
		}
		if out, err := exec.Command(p, arg).Output(); err == nil {
			first := strings.TrimSpace(strings.SplitN(string(out), "\n", 2)[0])
			// "GNU Awk 5.2.1, API 3.2, ..." or "mawk 1.3.4 20240123 ..."
			f := strings.Fields(strings.SplitN(first, ",", 2)[0])
			if len(f) > 0 {
				v := f[len(f)-1]
				if fl == "mawk" && len(f) > 1 {
					v = f[1]
				}
				e.Version = v + " (" + fl + ")"
			}
		}
	}
	return e
}

func sedExit(code int) Exit {
	switch code {
	case 0:
		return Exit{Code: 0, OK: true, Meaning: "Finished. (sed says 0 even when nothing matched: compare the output, or use Preview, to see what changed.)"}
	case 1:
		return Exit{Code: 1, Meaning: "sed didn't understand the script: usually the pattern, or a / inside it. Nothing was changed. The message just above says where."}
	case 2:
		return Exit{Code: 2, Meaning: "An input file couldn't be opened (wrong name, or no permission). sed carried on with any others."}
	case 4:
		return Exit{Code: 4, Meaning: "sed hit an input/output error and stopped (for example, the disk is full or the folder is read-only)."}
	}
	return Exit{Code: code, Meaning: "sed stopped with this code; the message just above says why."}
}

func awkExit(code int) Exit {
	if code == 0 {
		return Exit{Code: 0, OK: true, Meaning: "Finished."}
	}
	return Exit{Code: code, Meaning: "awk reported an error: usually a syntax error in the program, or a file it couldn't open. The message just above shows where."}
}
