package core

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

// findCrontab looks for the crontab program (Linux and macOS).
func findCrontab() EngineInfo {
	e := EngineInfo{ID: "crontab", Name: "crontab"}
	if runtime.GOOS == "windows" {
		e.WhyNotRun = "cron is a Linux and macOS scheduler. On Windows the equivalent is Task Scheduler (SCHTASKS)."
		return e
	}
	p, err := exec.LookPath("crontab")
	if err != nil {
		e.WhyNotRun = "crontab isn't installed. On Kubuntu/Ubuntu: sudo apt install cron"
		return e
	}
	e.Path, e.CanRun = p, true
	return e
}

// readCrontab returns the user's current crontab ("" when they have none).
func readCrontab(path string) (string, error) {
	var out, errb bytes.Buffer
	c := exec.Command(path, "-l")
	c.Stdout, c.Stderr = &out, &errb
	if err := c.Run(); err != nil {
		if strings.Contains(strings.ToLower(errb.String()), "no crontab") {
			return "", nil
		}
		return "", fmt.Errorf("crontab -l failed: %v %s", err, strings.TrimSpace(errb.String()))
	}
	return out.String(), nil
}

// runCrontabAdd adds one line to the user's crontab. It never removes or edits
// existing lines, saves a backup first, and skips the change if the exact line
// is already there. In a dry run it only shows what the crontab would become.
func (j *Job) runCrontabAdd(dry bool) (int, error) {
	line := strings.TrimSpace(j.line)
	if line == "" || strings.ContainsAny(line, "\r\n") {
		return 1, errors.New("the crontab line must be a single line")
	}
	cur, err := readCrontab(j.engine.Path)
	if err != nil {
		return 1, err
	}
	j.info("Your crontab now (crontab -l):")
	if strings.TrimSpace(cur) == "" {
		j.add("  (empty: you don't have a crontab yet)", "out")
	}
	for _, l := range strings.Split(strings.TrimRight(cur, "\n"), "\n") {
		if l != "" {
			j.add("  "+l, "out")
		}
	}
	for _, l := range strings.Split(cur, "\n") {
		if strings.TrimSpace(l) == line {
			j.info("That exact line is already in your crontab, so nothing was added.")
			return 0, nil
		}
	}
	stamp := time.Now().Format("2006-01-02 15:04")
	addition := "# Added by csCommandCoach on " + stamp + "\n" + line + "\n"
	if dry {
		j.info("Dry run: this would be added at the end (nothing has been changed):")
		for _, l := range strings.Split(strings.TrimRight(addition, "\n"), "\n") {
			j.add("+ "+l, "out")
		}
		return 0, nil
	}
	backup, err := saveCrontabBackup(cur)
	if err != nil {
		return 1, err
	}
	if backup != "" {
		j.info("Backed up your previous crontab to %s", backup)
	}
	next := cur
	if next != "" && !strings.HasSuffix(next, "\n") {
		next += "\n"
	}
	next += addition
	c := exec.Command(j.engine.Path, "-")
	c.Stdin = strings.NewReader(next)
	var errb bytes.Buffer
	c.Stderr = &errb
	j.mu.Lock()
	j.cmd = c
	j.mu.Unlock()
	if err := c.Run(); err != nil {
		return 1, fmt.Errorf("crontab refused the new table: %s", strings.TrimSpace(errb.String()))
	}
	j.info("Added. Your crontab is now:")
	after, _ := readCrontab(j.engine.Path)
	for _, l := range strings.Split(strings.TrimRight(after, "\n"), "\n") {
		j.add("  "+l, "out")
	}
	j.info("To change or remove it later: crontab -e (edit). Careful: crontab -r deletes your whole crontab without asking.")
	return 0, nil
}

func saveCrontabBackup(cur string) (string, error) {
	if strings.TrimSpace(cur) == "" {
		return "", nil
	}
	d, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	d = filepath.Join(d, "cscommandcoach", "crontab-backups")
	if err := os.MkdirAll(d, 0o700); err != nil {
		return "", err
	}
	p := filepath.Join(d, "crontab-"+time.Now().Format("20060102-150405")+".txt")
	return p, os.WriteFile(p, []byte(cur), 0o600)
}
