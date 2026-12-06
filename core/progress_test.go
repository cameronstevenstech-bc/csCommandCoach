package core

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestRsyncProgressLine(t *testing.T) {
	var p Progress
	r := &rsyncParser{}
	r.line("     52,428,800  50%   10.00MB/s    0:00:05 (xfr#3, to-chk=7/12)", true, &p, nil)
	if p.Percent != 50 || p.FilesTotal != 12 || p.FilesDone != 5 || p.BytesTotal != 104857600 {
		t.Fatalf("bad parse: %+v", p)
	}
	r.line("        104.86M 100%   10.00MB/s    0:00:10 (xfr#12, to-chk=0/12)", true, &p, nil)
	if p.Percent != 100 || p.ETASeconds != 0 {
		t.Fatalf("bad final parse: %+v", p)
	}
}

func TestRobocopyParser(t *testing.T) {
	summary := "\r\n------------------------------------------------------------------------------\r\n\r\n" +
		"               Total    Copied   Skipped  Mismatch    FAILED    Extras\r\n" +
		"    Dirs :         3         2         1         0         0         0\r\n" +
		"   Files :        10         4         6         0         0         1\r\n" +
		"   Bytes :   5000000   4000000   1000000         0         0       100\r\n"
	files, b, ok := parseRobocopySummary([]byte(summary))
	if !ok || files != 4 || b != 4000000 {
		t.Fatalf("summary: %d %d %v", files, b, ok)
	}
	p := Progress{BytesTotal: 4000000}
	r := &robocopyParser{}
	r.line("\t                   4\tC:\\src\\", false, &p, nil)
	r.line("\t    New File  \t\t   1000000\ta.bin", false, &p, nil)
	r.line("  50%", true, &p, nil)
	if p.BytesDone != 500000 {
		t.Fatalf("half file: %+v", p)
	}
	r.line("\t    Newer     \t\t   3000000\tb.bin", false, &p, nil)
	r.line("\t*EXTRA File \t\t       100\told.txt", false, &p, nil)
	r.line("  10%", true, &p, nil)
	if p.BytesDone != 1300000 || p.FilesDone != 1 || p.Current != "b.bin" {
		t.Fatalf("second file: %+v", p)
	}
}

func TestQuoting(t *testing.T) {
	got := DisplayCommand("rsync", []string{"-a", "--exclude=*.tmp", "/home/me/My Files/", "it's"})
	want := `rsync -a --exclude='*.tmp' '/home/me/My Files/' 'it'\''s'`
	if got != want {
		t.Fatalf("rsync quoting\n got %s\nwant %s", got, want)
	}
	got = DisplayCommand("robocopy", []string{`C:\My Files`, `D:\Backup`, "/E", "/R:2", `/LOG:C:\My Logs\a.log`})
	if got != `robocopy "C:\My Files" D:\Backup /E /R:2 /LOG:"C:\My Logs\a.log"` {
		t.Fatalf("robocopy quoting: %s", got)
	}
}

func TestRobocopyExit(t *testing.T) {
	if e := robocopyExit(3); !e.OK || !strings.Contains(e.Meaning, "extra files") {
		t.Fatal(e)
	}
	if e := robocopyExit(9); e.OK {
		t.Fatal(e)
	}
}

// TestRsyncRealRun copies real files with the system rsync and checks the
// progress parser sees the run through to 100%.
func TestRsyncRealRun(t *testing.T) {
	if _, err := exec.LookPath("rsync"); err != nil {
		t.Skip("no rsync")
	}
	dir := t.TempDir()
	src, dst := filepath.Join(dir, "src"), filepath.Join(dir, "dst")
	os.MkdirAll(filepath.Join(src, "sub"), 0o755)
	for i := 0; i < 20; i++ {
		os.WriteFile(filepath.Join(src, "sub", "f"+string(rune('a'+i))), make([]byte, 2<<20), 0o644)
	}
	a := New("test")
	if _, err := a.Start(RunRequest{Engine: "rsync", Args: []string{"-a", "-h", "--bwlimit=20M", src + "/", dst}}); err != nil {
		t.Fatal(err)
	}
	var mid bool
	for i := 0; i < 200 && a.Busy(); i++ {
		s := a.Poll(0)
		if s.Progress.Percent > 0 && s.Progress.Percent < 100 {
			mid = true
		}
		time.Sleep(50 * time.Millisecond)
	}
	s := a.Poll(0)
	if s.Exit == nil || !s.Exit.OK || s.Progress.Percent != 100 {
		t.Fatalf("final status: %+v", s)
	}
	if !mid {
		t.Log("note: never saw a mid-run percentage (copy too fast)")
	}
	if _, err := os.Stat(filepath.Join(dst, "sub", "ft")); err != nil {
		t.Fatal("file not copied")
	}
	t.Logf("command: %s; lines: %d; final: %+v", s.Command, len(s.Lines), s.Progress)
}

// TestFindRealRun runs the system find through the generic runner.
func TestFindRealRun(t *testing.T) {
	if _, err := exec.LookPath("find"); err != nil {
		t.Skip("no find")
	}
	dir := t.TempDir()
	os.MkdirAll(filepath.Join(dir, "a", "b"), 0o755)
	for _, n := range []string{"x.jpg", "a/y.JPG", "a/b/z.txt"} {
		os.WriteFile(filepath.Join(dir, n), []byte("hi"), 0o644)
	}
	a := New("test")
	if _, err := a.Start(RunRequest{Engine: "find", Args: []string{dir, "-type", "f", "-iname", "*.jpg"}}); err != nil {
		t.Fatal(err)
	}
	a.Wait()
	s := a.Poll(0)
	if s.Exit == nil || !s.Exit.OK || s.Progress.Lines != 2 {
		t.Fatalf("find status: %+v lines=%v", s.Exit, s.Lines)
	}
}

func TestRunDirMustExist(t *testing.T) {
	a := New("test")
	if _, err := a.Start(RunRequest{Engine: "find", Args: []string{"."}, Dir: "/no/such/dir"}); err == nil {
		t.Fatal("expected an error for a missing run-in folder")
	}
}

// TestCrontabDryRun previews an addition without changing the crontab.
func TestCrontabDryRun(t *testing.T) {
	if _, err := exec.LookPath("crontab"); err != nil {
		t.Skip("no crontab")
	}
	a := New("test")
	if _, err := a.Start(RunRequest{Engine: "crontab", Line: "0 2 * * 0 echo hello", Dry: true}); err != nil {
		t.Fatal(err)
	}
	a.Wait()
	s := a.Poll(0)
	found := false
	for _, l := range s.Lines {
		if strings.Contains(l.Text, "+ 0 2 * * 0 echo hello") {
			found = true
		}
	}
	if s.Exit == nil || !s.Exit.OK || !found {
		t.Fatalf("dry run: %+v %+v", s.Exit, s.Lines)
	}
}
