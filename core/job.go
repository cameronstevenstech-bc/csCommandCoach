package core

import (
	"bufio"
	"bytes"
	"fmt"
	"io"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"sync"
	"time"
)

// Line is one line of terminal output.
type Line struct {
	N      int    `json:"n"`
	Text   string `json:"text"`
	Stream string `json:"stream"` // out, err, info
}

// Progress is an estimate. It is never guaranteed: rsync and Robocopy skip
// files that are already up to date, and transfer speed changes as they go.
type Progress struct {
	Phase         string  `json:"phase"`   // scanning, copying, done
	Percent       float64 `json:"percent"` // -1 when unknown
	BytesDone     int64   `json:"bytesDone"`
	BytesTotal    int64   `json:"bytesTotal"`
	FilesDone     int     `json:"filesDone"`
	FilesTotal    int     `json:"filesTotal"`
	Rate          string  `json:"rate"`
	ETASeconds    float64 `json:"etaSeconds"` // -1 when unknown
	ElapsedSecond float64 `json:"elapsed"`
	Current       string  `json:"current"`
	Lines         int     `json:"lines"`
	Note          string  `json:"note,omitempty"`
}

type Exit struct {
	Code    int    `json:"code"`
	OK      bool   `json:"ok"`
	Meaning string `json:"meaning"`
}

type Status struct {
	Active   bool     `json:"active"`
	Running  bool     `json:"running"`
	Engine   string   `json:"engine"`
	Command  string   `json:"command"`
	Added    []string `json:"added"`
	Lines    []Line   `json:"lines"`
	Next     int      `json:"next"`
	Dropped  int      `json:"dropped"`
	Progress Progress `json:"progress"`
	Exit     *Exit    `json:"exit,omitempty"`
	Stopped  bool     `json:"stopped"`
}

const maxLines = 20000

type Job struct {
	engine  EngineInfo
	args    []string
	line    string
	dir     string
	dry     bool
	added   []string
	display string

	mu      sync.Mutex
	lines   []Line
	first   int // number of the first kept line
	total   int
	prog    Progress
	start   time.Time
	cmd     *exec.Cmd
	exit    *Exit
	stopped bool
	done    chan struct{}
	parser  progressParser
}

type progressParser interface {
	line(text string, transient bool, p *Progress, j *Job)
	// progressOnly reports lines that only carry progress, which are shown
	// in the progress bar instead of the log.
	progressOnly(text string) bool
}

func startJob(eng EngineInfo, req RunRequest) (*Job, error) {
	j := &Job{engine: eng, done: make(chan struct{}), start: time.Now(), dir: req.Dir, dry: req.Dry}
	j.prog = Progress{Phase: "starting", Percent: -1, ETASeconds: -1}
	run := append([]string(nil), req.Args...)
	switch eng.ID {
	case "rsync":
		run, j.added = rsyncRunArgs(run)
		j.parser = &rsyncParser{}
	case "robocopy":
		run, j.added = robocopyRunArgs(run)
		j.parser = &robocopyParser{}
	case "ssh", "scp":
		run, j.added = sshRunArgs(run)
		j.parser = &lineParser{}
	default:
		j.parser = &lineParser{}
	}
	j.args = run
	if isCmdLine(eng.ID) || eng.ID == "crontab" || eng.ID == "sshconfig" {
		j.line = req.Line
		j.display = req.Line
	} else {
		j.display = DisplayCommand(eng.ID, run)
	}
	go j.run()
	return j, nil
}

func (j *Job) running() bool {
	select {
	case <-j.done:
		return false
	default:
		return true
	}
}

func (j *Job) info(format string, a ...any) { j.add(fmt.Sprintf(format, a...), "info") }

func (j *Job) add(text, stream string) {
	j.mu.Lock()
	defer j.mu.Unlock()
	j.lines = append(j.lines, Line{N: j.total, Text: text, Stream: stream})
	j.total++
	if len(j.lines) > maxLines {
		cut := len(j.lines) - maxLines
		j.lines = append([]Line(nil), j.lines[cut:]...)
		j.first += cut
	}
}

func (j *Job) run() {
	defer close(j.done)
	if j.engine.ID == "robocopy" {
		j.robocopyPrescan()
	}
	if j.engine.ID == "crontab" || j.engine.ID == "sshconfig" {
		j.mu.Lock()
		j.prog.Phase = "running"
		j.mu.Unlock()
		var code int
		var err error
		what := "Your crontab"
		if j.engine.ID == "crontab" {
			code, err = j.runCrontabAdd(j.dry)
		} else {
			code, err = j.runSSHConfigAdd(j.dry)
			what = "Your ssh config"
		}
		if err != nil {
			j.info("%v", err)
		}
		j.mu.Lock()
		ex := Exit{Code: code, OK: code == 0}
		ex.Meaning = map[bool]string{true: "Done.", false: what + " was not changed."}[code == 0]
		if err != nil {
			ex.Meaning = what + " was not changed: " + err.Error()
		}
		j.exit = &ex
		j.prog.Phase = "done"
		j.prog.Percent = 100
		j.mu.Unlock()
		return
	}
	j.mu.Lock()
	if j.stopped {
		j.exit = &Exit{Code: -1, Meaning: "Stopped before the copy started."}
		j.mu.Unlock()
		return
	}
	var cmd *exec.Cmd
	if isCmdLine(j.engine.ID) {
		cmd = lineCommand(j.engine.Path, j.line) // sets its own hidden-window flags
	} else {
		cmd = exec.Command(j.engine.Path, j.args...)
		hideWindow(cmd)
	}
	cmd.Dir = j.dir
	cmd.Stdin = nil
	if env := engineEnv(j.engine.ID); env != nil {
		cmd.Env = env
	}
	stdout, _ := cmd.StdoutPipe()
	stderr, _ := cmd.StderrPipe()
	j.cmd = cmd
	if j.prog.Phase == "starting" {
		j.prog.Phase = "running"
	}
	j.mu.Unlock()

	j.info("$ %s", j.display)
	if err := cmd.Start(); err != nil {
		j.info("Could not start: %v", err)
		j.mu.Lock()
		j.exit = &Exit{Code: -1, Meaning: err.Error()}
		j.mu.Unlock()
		return
	}
	var wg sync.WaitGroup
	wg.Add(2)
	go func() { defer wg.Done(); j.pump(stdout, "out") }()
	go func() { defer wg.Done(); j.pump(stderr, "err") }()
	ticker := time.NewTicker(500 * time.Millisecond)
	go func() {
		for range ticker.C {
			j.mu.Lock()
			j.prog.ElapsedSecond = time.Since(j.start).Seconds()
			j.mu.Unlock()
		}
	}()
	wg.Wait()
	err := cmd.Wait()
	ticker.Stop()
	code := 0
	if err != nil {
		if ee, ok := err.(*exec.ExitError); ok {
			code = ee.ExitCode()
		} else {
			code = -1
		}
	}
	j.mu.Lock()
	ex := explainExit(j.engine.ID, code)
	if j.stopped && !ex.OK {
		ex.Meaning = "Stopped by you. " + ex.Meaning
	}
	j.exit = &ex
	j.prog.Phase = "done"
	j.prog.ElapsedSecond = time.Since(j.start).Seconds()
	j.prog.ETASeconds = 0
	if ex.OK && !j.stopped {
		j.prog.Percent = 100
	}
	j.mu.Unlock()
	j.info("Finished with exit code %d: %s", code, ex.Meaning)
}

// pump splits output on both \n and \r. Text ending in \r is a progress
// update that will be overwritten, so it is parsed but not logged.
func (j *Job) pump(r io.Reader, stream string) {
	br := bufio.NewReaderSize(r, 64*1024)
	var buf bytes.Buffer
	flush := func(transient bool) {
		text := strings.TrimRight(buf.String(), " \t")
		buf.Reset()
		if strings.TrimSpace(text) == "" {
			return
		}
		j.mu.Lock()
		j.parser.line(text, transient, &j.prog, j)
		j.mu.Unlock()
		if !transient && !j.parser.progressOnly(text) {
			j.add(text, stream)
		}
	}
	for {
		b, err := br.ReadByte()
		if err != nil {
			flush(false)
			return
		}
		switch b {
		case '\n':
			flush(false)
		case '\r':
			// \r\n is a normal Windows line end.
			if nb, err := br.Peek(1); err == nil && nb[0] == '\n' {
				continue
			}
			flush(true)
		default:
			buf.WriteByte(b)
		}
	}
}

func (j *Job) status(since int) Status {
	j.mu.Lock()
	defer j.mu.Unlock()
	s := Status{Active: true, Running: j.exit == nil, Engine: j.engine.ID, Command: j.display,
		Added: j.added, Progress: j.prog, Exit: j.exit, Stopped: j.stopped, Next: j.total}
	if since < j.first {
		s.Dropped = j.first - since
		since = j.first
	}
	if since < j.total {
		from := since - j.first
		s.Lines = append([]Line(nil), j.lines[from:]...)
		if len(s.Lines) > 2000 { // keep each poll small
			s.Lines = s.Lines[:2000]
			s.Next = s.Lines[len(s.Lines)-1].N + 1
		}
	}
	return s
}

func (j *Job) stop() bool {
	j.mu.Lock()
	defer j.mu.Unlock()
	if j.exit != nil {
		return false
	}
	j.stopped = true
	if j.cmd == nil || j.cmd.Process == nil {
		return true
	}
	p := j.cmd.Process
	if runtime.GOOS == "windows" {
		_ = p.Kill()
		return true
	}
	// rsync finishes the current file cleanly on SIGINT (exit code 20).
	_ = p.Signal(os.Interrupt)
	go func() {
		select {
		case <-j.done:
		case <-time.After(8 * time.Second):
			_ = p.Kill()
		}
	}()
	return true
}

// ---------- exit codes ----------

func explainExit(engine string, code int) Exit {
	switch engine {
	case "robocopy":
		return robocopyExit(code)
	case "systemctl":
		switch code {
		case 0:
			return Exit{Code: 0, OK: true, Meaning: "Finished. For a status check, 0 means the service is running."}
		case 3:
			return Exit{Code: 3, Meaning: "The service isn't running (stopped, failed or never started). Its last log lines are shown above; Read its logs shows more."}
		case 4:
			return Exit{Code: 4, Meaning: "No such service. Check the name (List services shows them all), or tick 'My own services' for one that runs as you."}
		}
		return Exit{Code: code, Meaning: "systemctl reported a problem; the message is just above. 'Access denied' or 'Interactive authentication required' means it needs sudo: copy the command into a terminal."}
	case "journalctl":
		if code == 0 {
			return Exit{Code: 0, OK: true, Meaning: "Finished. If you expected more, you may only be allowed to see your own logs: see Help → Who can read the logs."}
		}
		return Exit{Code: code, Meaning: "journalctl reported a problem; the message is just above."}
	case "git":
		switch code {
		case 0:
			return Exit{Code: 0, OK: true, Meaning: "Finished."}
		case 1:
			return Exit{Code: 1, Meaning: "git had nothing to do or found differences (for example 'nothing to commit'). Read the message just above; often nothing is wrong."}
		case 128:
			return Exit{Code: 128, Meaning: "git stopped with a fatal error: most often 'not a git repository' (wrong folder), a rejected push, or a sign-in it couldn't ask for here. The reason is printed just above."}
		case 129:
			return Exit{Code: 129, Meaning: "git didn't understand an option (usage error). This git may be older than the command expects."}
		}
		return Exit{Code: code, Meaning: "git reported a problem; the reason is printed just above."}
	case "find":
		if code == 0 {
			return Exit{Code: 0, OK: true, Meaning: "Finished. Every folder was searched."}
		}
		return Exit{Code: code, Meaning: "find reported a problem, most often 'Permission denied' on folders you can't read. The results it printed are still correct; scroll up for the messages."}
	case "icacls":
		if code == 0 {
			return Exit{Code: 0, OK: true, Meaning: "Finished. icacls lists how many files it processed and how many failed just above."}
		}
		return Exit{Code: code, Meaning: "icacls couldn't process some files (often 'Access is denied'; run as administrator for system folders). Scroll up for the messages."}
	case "grep", "fgrep", "egrep":
		return grepExit(code)
	case "sed":
		return sedExit(code)
	case "awk":
		return awkExit(code)
	case "ssh":
		if code == 0 {
			return Exit{Code: 0, OK: true, Meaning: "Finished: connected, logged in, and the remote command succeeded."}
		}
		if code == 255 {
			return Exit{Code: code, Meaning: "ssh itself failed: it couldn't connect, log in, or trust the computer's host key. The message just above says which. 'Permission denied' usually means your key isn't installed there yet (ssh-copy-id); 'Host key verification failed' means you haven't connected before (or its key changed)."}
		}
		return Exit{Code: code, Meaning: "Connected and logged in; the remote command itself finished with this code."}
	case "scp":
		if code == 0 {
			return Exit{Code: 0, OK: true, Meaning: "Copied."}
		}
		if code == 255 {
			return Exit{Code: code, Meaning: "scp couldn't connect or log in. The message just above says why (often 'Permission denied': your key isn't installed there yet)."}
		}
		return Exit{Code: code, Meaning: "Some files weren't copied. Look just above for 'No such file or directory' (a wrong path) or 'not a regular file' (a folder copied without -r)."}
	case "ssh-keygen":
		if code == 0 {
			return Exit{Code: 0, OK: true, Meaning: "Done."}
		}
		return Exit{Code: code, Meaning: "ssh-keygen reported a problem; the message above says what. For a fingerprint check, 'No such file' just means that key doesn't exist yet."}
	case "forfiles":
		if code == 0 {
			return Exit{Code: 0, OK: true, Meaning: "Finished."}
		}
		return Exit{Code: code, Meaning: "FORFILES finished with an error code. If it printed 'No files found', nothing matched the folder, pattern and age; otherwise scroll up for its message."}
	case "xcopy": // from Microsoft's xcopy reference
		m := map[int]string{
			0: "Files were copied without error.",
			1: "No files were found to copy: check the source path and pattern.",
			2: "You pressed Ctrl+C to stop XCOPY.",
			4: "XCOPY couldn't start: not enough memory or disk space, a drive name it doesn't know, or a mistake in the command (the message above says which).",
			5: "A disk write error happened: the destination may be full, read-only, or failing.",
		}
		if t, ok := m[code]; ok {
			return Exit{Code: code, OK: code == 0, Meaning: t}
		}
		return Exit{Code: code, Meaning: "XCOPY finished with an unexpected code; scroll up for its messages."}
	case "wincopy":
		if code == 0 {
			return Exit{Code: 0, OK: true, Meaning: "Finished. COPY's last line says how many files it copied."}
		}
		return Exit{Code: code, Meaning: "COPY reported a problem (for example 'The system cannot find the file specified', or a file copied onto itself). The message above says what."}
	case "cmd":
		if code == 0 {
			return Exit{Code: 0, OK: true, Meaning: "Finished."}
		}
		return Exit{Code: code, Meaning: "The last command the loop ran finished with this code. Many commands use a non-zero code for 'not found' or an error; scroll up for messages."}
	}
	m := map[int]string{
		0:   "Success.",
		1:   "Syntax or usage error: an option or path wasn't understood.",
		2:   "Protocol incompatibility between the two rsync programs.",
		3:   "Errors selecting input/output files or folders (often a missing source or a destination that can't be created).",
		4:   "Requested action not supported by this rsync.",
		5:   "Error starting the client-server protocol.",
		10:  "Error in socket I/O (network problem).",
		11:  "Error in file I/O (disk full, or a file couldn't be written).",
		12:  "Error in the rsync data stream (often a dropped SSH connection).",
		13:  "Errors with program diagnostics.",
		14:  "Error in IPC code.",
		20:  "Stopped: rsync received an interrupt signal.",
		21:  "Some error returned by waitpid().",
		22:  "Couldn't allocate memory.",
		23:  "Partial transfer due to error: some files weren't copied, usually because of permissions or a missing file. Scroll up for the lines starting with 'rsync:'.",
		24:  "Partial transfer because some source files vanished while copying (normal if files were being changed or deleted).",
		25:  "Stopped deleting because the --max-delete limit was reached.",
		30:  "Timeout in data send/receive.",
		35:  "Timeout waiting for daemon connection.",
		255: "The remote connection (ssh) failed. Check the host name and that SSH keys are set up; this tool can't type passwords for you.",
	}
	msg, ok := m[code]
	if !ok {
		msg = "Unrecognised exit code."
	}
	return Exit{Code: code, OK: code == 0, Meaning: msg}
}

func robocopyExit(code int) Exit {
	if code < 0 {
		return Exit{Code: code, Meaning: "Robocopy didn't run to completion."}
	}
	if code == 0 {
		return Exit{Code: 0, OK: true, Meaning: "Nothing needed copying: the destination was already up to date. No failures."}
	}
	var parts []string
	if code&1 != 0 {
		parts = append(parts, "files were copied")
	}
	if code&2 != 0 {
		parts = append(parts, "extra files exist in the destination that aren't in the source")
	}
	if code&4 != 0 {
		parts = append(parts, "some mismatched files or folders were found")
	}
	if code&8 != 0 {
		parts = append(parts, "some files or folders could NOT be copied (see the ERROR lines)")
	}
	if code&16 != 0 {
		parts = append(parts, "a serious error stopped Robocopy (bad option, or no access to the source or destination)")
	}
	msg := strings.Join(parts, "; ") + "."
	msg = strings.ToUpper(msg[:1]) + msg[1:]
	if code < 8 {
		msg += " Robocopy codes below 8 mean success."
	} else {
		msg += " Robocopy codes of 8 or more mean at least one failure."
	}
	return Exit{Code: code, OK: code < 8, Meaning: msg}
}
