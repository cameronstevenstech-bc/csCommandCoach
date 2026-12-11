package core

// grep (Linux edition). Checked with GNU grep 3.11: exit 0 = lines found,
// 1 = nothing found, 2 = an error (even when some lines were found).
// FINDSTR and FIND (Windows edition) run through the cmd engine, exactly as shown.

import (
	"os/exec"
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
