//go:build !windows

package core

import (
	"errors"
	"os/exec"
	"runtime"
	"strings"
)

func hideWindow(cmd *exec.Cmd) {}

// lineCommand runs a Command Prompt line. That's Windows only; findCmd
// reports it as unavailable elsewhere, so this is never reached.
func lineCommand(shell, line string) *exec.Cmd { return exec.Command("false") }

func nativePickerAvailable() bool {
	if runtime.GOOS == "darwin" {
		return true
	}
	for _, p := range []string{"kdialog", "zenity"} {
		if _, err := exec.LookPath(p); err == nil {
			return true
		}
	}
	return false
}

// nativePick uses the desktop's own folder dialog: kdialog on KDE (Kubuntu),
// zenity on GNOME and others, AppleScript on macOS.
func nativePick(start, title string) (string, error) {
	var cmd *exec.Cmd
	switch {
	case runtime.GOOS == "darwin":
		cmd = exec.Command("osascript", "-e",
			`POSIX path of (choose folder with prompt "`+strings.ReplaceAll(title, `"`, "")+`" default location (POSIX file "`+strings.ReplaceAll(start, `"`, "")+`"))`)
	case look("kdialog"):
		cmd = exec.Command("kdialog", "--title", title, "--getexistingdirectory", start)
	case look("zenity"):
		cmd = exec.Command("zenity", "--file-selection", "--directory", "--title="+title, "--filename="+strings.TrimRight(start, "/")+"/")
	default:
		return "", errors.New("no-native-picker")
	}
	out, err := cmd.Output()
	if err != nil {
		if _, ok := err.(*exec.ExitError); ok {
			return "", nil // cancelled
		}
		return "", err
	}
	p := strings.TrimRight(string(out), "\r\n")
	if len(p) > 1 {
		p = strings.TrimRight(p, "/")
	}
	return p, nil
}

func look(p string) bool { _, err := exec.LookPath(p); return err == nil }

func openURL(u string) error {
	if runtime.GOOS == "darwin" {
		return exec.Command("open", u).Start()
	}
	return exec.Command("xdg-open", u).Start()
}
