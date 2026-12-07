package core

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSSHRunArgs(t *testing.T) {
	got, added := sshRunArgs([]string{"-p", "2222", "me@nas", "df -h"})
	if strings.Join(got[:4], " ") != "-o BatchMode=yes -o ConnectTimeout=15" || len(added) != 2 {
		t.Fatalf("got %q added %q", got, added)
	}
	got, added = sshRunArgs([]string{"-o", "BatchMode=yes", "-o", "ConnectTimeout=5", "nas", "true"})
	if len(added) != 0 || len(got) != 6 {
		t.Fatalf("should not add twice: %q %q", got, added)
	}
}

func TestSSHConfigAdd(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("XDG_CONFIG_HOME", filepath.Join(home, ".config"))
	run := func(block string, dry bool) (int, error, *Job) {
		j := &Job{line: block, done: make(chan struct{})}
		code, err := j.runSSHConfigAdd(dry)
		return code, err, j
	}
	block := "Host nas\n    HostName 192.168.1.20\n    User cameron\n    Port 2222"
	if code, err, _ := run(block, true); code != 0 || err != nil {
		t.Fatalf("dry: %d %v", code, err)
	}
	if _, err := os.Stat(filepath.Join(home, ".ssh", "config")); !os.IsNotExist(err) {
		t.Fatal("dry run wrote the file")
	}
	if code, err, _ := run(block, false); code != 0 || err != nil {
		t.Fatalf("add: %d %v", code, err)
	}
	cfg := filepath.Join(home, ".ssh", "config")
	st, _ := os.Stat(cfg)
	dst, _ := os.Stat(filepath.Join(home, ".ssh"))
	if st.Mode().Perm() != 0o600 || dst.Mode().Perm() != 0o700 {
		t.Fatalf("perms %v %v", st.Mode().Perm(), dst.Mode().Perm())
	}
	if code, _, _ := run("Host NAS\n    HostName other", false); code == 0 {
		t.Fatal("duplicate alias (case-insensitive) was added")
	}
	if code, err, _ := run("Host pi\n    HostName raspberrypi.local", false); code != 0 || err != nil {
		t.Fatalf("second add: %d %v", code, err)
	}
	b, _ := os.ReadFile(cfg)
	if strings.Count(string(b), "Host ") != 2 || !strings.Contains(string(b), "HostName 192.168.1.20") {
		t.Fatalf("config:\n%s", b)
	}
	backups, _ := filepath.Glob(filepath.Join(home, ".config", "cscommandcoach", "ssh-config-backups", "*"))
	if len(backups) != 1 {
		t.Fatalf("want 1 backup (before the second add), got %d", len(backups))
	}
}

func TestKeygenTarget(t *testing.T) {
	d := t.TempDir()
	k := filepath.Join(d, "sub", "id_test")
	if err := checkKeygenTarget([]string{"-t", "ed25519", "-f", k, "-N", ""}); err != nil {
		t.Fatal(err)
	}
	os.WriteFile(k+".pub", []byte("x"), 0o600)
	if err := checkKeygenTarget([]string{"-f", k, "-N", ""}); err == nil {
		t.Fatal("should refuse to overwrite")
	}
	if err := checkKeygenTarget([]string{"-l", "-f", k + ".pub"}); err != nil {
		t.Fatal("fingerprint check should be allowed")
	}
}
