package core

import (
	"os"
	"os/exec"
	"runtime"
	"strings"
)

// findGit finds git. It runs on both systems (Git for Windows on Windows).
func findGit() EngineInfo {
	e := EngineInfo{ID: "git", Name: "git"}
	p, err := exec.LookPath("git")
	if err != nil {
		if runtime.GOOS == "windows" {
			e.WhyNotRun = "git isn't installed. Get Git for Windows from git-scm.com, or run: winget install --id Git.Git -e"
		} else {
			e.WhyNotRun = "git isn't installed. On Kubuntu/Ubuntu: sudo apt install git"
		}
		return e
	}
	e.Path, e.CanRun = p, true
	if out, err := exec.Command(p, "--version").Output(); err == nil { // "git version 2.43.0"
		if f := strings.Fields(string(out)); len(f) >= 3 {
			e.Version = f[2]
		}
	}
	return e
}

// gitEnv keeps git from waiting for things nobody can answer here: a password
// prompt, an editor (merge messages) or a pager.
func gitEnv() []string {
	return append(os.Environ(), "GIT_TERMINAL_PROMPT=0", "GIT_EDITOR=true", "GIT_PAGER=cat")
}
