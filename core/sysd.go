package core

import (
	"os"
	"os/exec"
	"runtime"
	"strings"
)

// findSystemd finds systemctl or journalctl (Linux only).
func findSystemd(name string) EngineInfo {
	e := EngineInfo{ID: name, Name: name}
	if runtime.GOOS == "windows" {
		e.WhyNotRun = name + " manages Linux services. On Windows, services are managed with sc.exe or PowerShell's Get-Service / Start-Service."
		return e
	}
	p, err := exec.LookPath(name)
	if err != nil {
		e.WhyNotRun = name + " wasn't found. It's part of systemd, which most Linux systems use (Kubuntu, Ubuntu, Fedora, SteamOS)."
		return e
	}
	e.Path, e.CanRun = p, true
	if out, err := exec.Command(p, "--version").Output(); err == nil { // "systemd 255 (255.4-1ubuntu8)"
		if f := strings.Fields(string(out)); len(f) >= 2 {
			e.Version = f[1]
		}
	}
	return e
}

// engineEnv returns extra environment for engines that would otherwise wait
// for a pager, editor or password prompt nobody can answer here.
func engineEnv(id string) []string {
	switch id {
	case "git":
		return gitEnv()
	case "systemctl", "journalctl":
		return append(os.Environ(), "SYSTEMD_PAGER=cat", "SYSTEMD_COLORS=0", "SYSTEMD_ASK_PASSWORD_AGENT=no")
	}
	return nil
}
