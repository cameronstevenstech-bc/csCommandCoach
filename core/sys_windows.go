//go:build windows

package core

import (
	"os/exec"
	"strings"
	"syscall"
)

const createNoWindow = 0x08000000

// hideWindow stops a console window flashing up when Robocopy starts.
func hideWindow(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
}

// lineCommand runs one Command Prompt line, exactly as typed, with
// cmd /d /s /c "line". The raw command line is passed unchanged, because cmd
// has its own quoting rules that Go's argument escaping would break.
func lineCommand(shell, line string) *exec.Cmd {
	c := exec.Command(shell)
	c.SysProcAttr = &syscall.SysProcAttr{
		CmdLine:       `"` + shell + `" /d /s /c "` + line + `"`,
		HideWindow:    true,
		CreationFlags: createNoWindow,
	}
	return c
}

func nativePickerAvailable() bool { return true }

// nativePick shows the Windows folder dialog through PowerShell.
func nativePick(start, title string) (string, error) {
	esc := func(s string) string { return strings.ReplaceAll(s, "'", "''") }
	script := `Add-Type -AssemblyName System.Windows.Forms;` +
		`$d=New-Object System.Windows.Forms.FolderBrowserDialog;` +
		`$d.Description='` + esc(title) + `';$d.SelectedPath='` + esc(start) + `';$d.ShowNewFolderButton=$true;` +
		`if($d.ShowDialog() -eq 'OK'){[Console]::Out.Write($d.SelectedPath)}`
	cmd := exec.Command("powershell", "-NoProfile", "-STA", "-Command", script)
	hideWindow(cmd)
	out, err := cmd.Output()
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(string(out)), nil
}

func openURL(u string) error {
	return exec.Command("rundll32", "url.dll,FileProtocolHandler", u).Start()
}
