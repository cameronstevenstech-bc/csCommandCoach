package core

// ssh, scp, ssh-keygen and "add to my ssh config" engines (Linux edition),
// and FORFILES (Windows edition).
//
// Facts checked against OpenSSH 9.6 on Ubuntu with a real sshd:
//   - with BatchMode=yes ssh never prompts: an unknown host key fails with
//     "Host key verification failed." and a missing key with "Permission denied";
//     both exit 255, which ssh uses for its own errors.
//   - StrictHostKeyChecking=accept-new adds a new host's key and connects.
//   - scp uses SFTP by default (OpenSSH 9.0+); remote paths with spaces work
//     without extra quoting in that mode. scp -p is "preserve times", so
//     "scp -p 2222 ..." treats 2222 as a local file.
//   - ssh-keygen with no -t makes an ed25519 key; the comment defaults to user@host.

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

func findSSHTool(id, name, why string) EngineInfo {
	e := EngineInfo{ID: id, Name: name}
	if runtime.GOOS == "windows" {
		e.WhyNotRun = "This is the Linux edition's " + name + ". Windows has OpenSSH too (ssh, scp, ssh-keygen), but csCommandCoach runs these from the Linux edition only for now."
		return e
	}
	p, err := exec.LookPath(name)
	if err != nil {
		e.WhyNotRun = why
		return e
	}
	e.Path, e.CanRun = p, true
	if id == "ssh" {
		if out, err := exec.Command(p, "-V").CombinedOutput(); err == nil {
			if f := strings.Fields(string(out)); len(f) > 0 {
				e.Version = strings.TrimSuffix(strings.Replace(f[0], "_", " ", 1), ",") // "OpenSSH 9.6p1"
			}
		}
	}
	return e
}

func findSSH() EngineInfo {
	return findSSHTool("ssh", "ssh", "ssh isn't installed. On Kubuntu/Ubuntu: sudo apt install openssh-client")
}
func findSCP() EngineInfo {
	return findSSHTool("scp", "scp", "scp isn't installed. On Kubuntu/Ubuntu: sudo apt install openssh-client")
}
func findSSHKeygen() EngineInfo {
	return findSSHTool("ssh-keygen", "ssh-keygen", "ssh-keygen isn't installed. On Kubuntu/Ubuntu: sudo apt install openssh-client")
}
func findSSHConfig() EngineInfo {
	e := EngineInfo{ID: "sshconfig", Name: "ssh config"}
	if runtime.GOOS == "windows" {
		e.WhyNotRun = "The Linux edition edits ~/.ssh/config; on Windows the file is %USERPROFILE%\\.ssh\\config."
		return e
	}
	e.CanRun = true
	return e
}

func findForfiles() EngineInfo {
	e := EngineInfo{ID: "forfiles", Name: "forfiles"}
	if runtime.GOOS != "windows" {
		e.WhyNotRun = "FORFILES is a Windows command. On Linux, find does the same job (find FOLDER -name '*.log' -mtime +30)."
		return e
	}
	p, err := exec.LookPath("forfiles")
	if err != nil {
		e.WhyNotRun = "forfiles.exe wasn't found (it's normally in C:\\Windows\\System32)."
		return e
	}
	e.Path, e.CanRun = p, true
	return e
}

// sshRunArgs adds the options that keep ssh and scp from waiting for a
// password or a yes/no answer nobody can type here. They are reported, like
// rsync's progress options, so the user sees exactly what ran.
func sshRunArgs(args []string) ([]string, []string) {
	has := func(opt string) bool {
		for i, a := range args {
			v := a
			if a == "-o" && i+1 < len(args) {
				v = args[i+1]
			} else if strings.HasPrefix(a, "-o") {
				v = a[2:]
			} else {
				continue
			}
			if strings.HasPrefix(strings.ToLower(strings.ReplaceAll(v, " ", "")), strings.ToLower(opt)+"=") {
				return true
			}
		}
		return false
	}
	var add, added []string
	if !has("BatchMode") {
		add = append(add, "-o", "BatchMode=yes")
		added = append(added, "-o BatchMode=yes (never wait for a password here)")
	}
	if !has("ConnectTimeout") {
		add = append(add, "-o", "ConnectTimeout=15")
		added = append(added, "-o ConnectTimeout=15 (give up after 15 seconds if the computer doesn't answer)")
	}
	return append(add, args...), added
}

// checkKeygenTarget refuses to overwrite an existing key: ssh-keygen would ask
// "Overwrite (y/n)?", and nobody can answer that here.
func checkKeygenTarget(args []string) error {
	for i, a := range args {
		if a == "-f" && i+1 < len(args) {
			f := expandHome(args[i+1])
			// -l -f shows a fingerprint (the dry run); nothing is written.
			for _, b := range args {
				if b == "-l" {
					return nil
				}
			}
			for _, p := range []string{f, f + ".pub"} {
				if _, err := os.Stat(p); err == nil {
					return fmt.Errorf("%s already exists. csCommandCoach won't overwrite a key: choose another file name, or delete the old key yourself if you're sure nothing uses it", p)
				}
			}
			if dir := filepath.Dir(f); dir != "" {
				if err := os.MkdirAll(dir, 0o700); err != nil {
					return err
				}
			}
			return nil
		}
	}
	return errors.New("choose a file name for the key (-f)")
}

func expandHome(p string) string {
	if p == "~" || strings.HasPrefix(p, "~/") {
		if h, err := os.UserHomeDir(); err == nil {
			return filepath.Join(h, strings.TrimPrefix(p, "~"))
		}
	}
	return p
}

// sshConfigHosts lists the Host aliases already in a config file.
func sshConfigHosts(text string) map[string]bool {
	out := map[string]bool{}
	for _, l := range strings.Split(text, "\n") {
		f := strings.Fields(strings.TrimSpace(l))
		if len(f) >= 2 && strings.EqualFold(f[0], "host") {
			for _, h := range f[1:] {
				out[strings.ToLower(h)] = true
			}
		}
	}
	return out
}

// runSSHConfigAdd appends a Host block to ~/.ssh/config. It never edits
// existing lines, backs the file up first, refuses an alias that already
// exists, and keeps the folder and file private (700 / 600), as ssh expects.
func (j *Job) runSSHConfigAdd(dry bool) (int, error) {
	block := strings.TrimSpace(strings.ReplaceAll(j.line, "\r", ""))
	if block == "" {
		return 1, errors.New("there's no Host entry to add")
	}
	first := strings.Fields(strings.SplitN(block, "\n", 2)[0])
	if len(first) < 2 || !strings.EqualFold(first[0], "host") {
		return 1, errors.New("the entry must start with a Host line")
	}
	alias := strings.ToLower(first[1])
	home, err := os.UserHomeDir()
	if err != nil {
		return 1, err
	}
	dir := filepath.Join(home, ".ssh")
	path := filepath.Join(dir, "config")
	curB, err := os.ReadFile(path)
	if err != nil && !os.IsNotExist(err) {
		return 1, err
	}
	cur := string(curB)
	j.info("Your ssh config now (%s):", path)
	if strings.TrimSpace(cur) == "" {
		j.add("  (empty: you don't have one yet)", "out")
	}
	for _, l := range strings.Split(strings.TrimRight(cur, "\n"), "\n") {
		if l != "" {
			j.add("  "+l, "out")
		}
	}
	if sshConfigHosts(cur)[alias] {
		j.info("There's already a Host %s entry, so nothing was added. Choose another shortcut name, or edit the file yourself.", first[1])
		return 1, nil
	}
	addition := "\n# Added by csCommandCoach on " + time.Now().Format("2006-01-02 15:04") + "\n" + block + "\n"
	if dry {
		j.info("Dry run: this would be added at the end (nothing has been changed):")
		for _, l := range strings.Split(strings.Trim(addition, "\n"), "\n") {
			j.add("+ "+l, "out")
		}
		return 0, nil
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return 1, err
	}
	if cur != "" {
		bdir, err := backupDir("ssh-config-backups")
		if err != nil {
			return 1, err
		}
		b := filepath.Join(bdir, "config-"+time.Now().Format("20060102-150405")+".txt")
		if err := os.WriteFile(b, curB, 0o600); err != nil {
			return 1, err
		}
		j.info("Backed up your previous config to %s", b)
	}
	next := cur
	if next != "" && !strings.HasSuffix(next, "\n") {
		next += "\n"
	}
	if next == "" {
		addition = strings.TrimLeft(addition, "\n")
	}
	if err := os.WriteFile(path, []byte(next+addition), 0o600); err != nil {
		return 1, err
	}
	_ = os.Chmod(path, 0o600)
	j.info("Added. Try it: ssh %s", first[1])
	return 0, nil
}

// backupDir returns ~/.config/cscommandcoach/<name>, creating it.
func backupDir(name string) (string, error) {
	base, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	d := filepath.Join(base, "cscommandcoach", name)
	return d, os.MkdirAll(d, 0o700)
}
