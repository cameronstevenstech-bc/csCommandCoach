package core

import (
	"bufio"
	"bytes"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// ---------- rsync ----------

// rsyncRunArgs adds what the GUI needs to show overall progress. The user's
// own options are kept; anything added is reported in the terminal.
func rsyncRunArgs(args []string) ([]string, []string) {
	var added []string
	has := func(f string) bool {
		for _, a := range args {
			if a == f || strings.HasPrefix(a, f+"=") {
				return true
			}
		}
		return false
	}
	// Options must come before the source and destination for clarity.
	n := len(args)
	paths := 0
	for i := n - 1; i >= 0 && paths < 2; i-- {
		if strings.HasPrefix(args[i], "-") {
			break
		}
		paths++
	}
	opts, tail := append([]string(nil), args[:n-paths]...), args[n-paths:]
	if !has("--info") {
		opts = append(opts, "--info=progress2")
		added = append(added, "--info=progress2 (one overall progress line instead of one per file)")
	}
	if !has("--no-inc-recursive") && !has("--no-i-r") {
		opts = append(opts, "--no-inc-recursive")
		added = append(added, "--no-inc-recursive (rsync counts everything first, so the percentage is steadier)")
	}
	return append(opts, tail...), added
}

// e.g. "    123,456,789  45%   12.34MB/s    0:01:02 (xfr#12, to-chk=40/120)"
var reRsyncProg = regexp.MustCompile(`^\s*([\d,.]+[KMGTP]?)\s+(\d+)%\s+(\S+/s)\s+(\d+):(\d\d):(\d\d)(?:\s+\(xfr#(\d+),\s+(?:ir|to)-chk=(\d+)/(\d+)\))?`)

type rsyncParser struct{ rate rateMeter }

func (r *rsyncParser) progressOnly(t string) bool { return reRsyncProg.MatchString(t) }

func (r *rsyncParser) line(text string, transient bool, p *Progress, j *Job) {
	m := reRsyncProg.FindStringSubmatch(text)
	if m == nil {
		if !strings.HasPrefix(text, " ") && p.Phase != "done" {
			// rsync prints file names when -v is on; show the latest one.
			if !strings.HasPrefix(text, "sending") && !strings.HasPrefix(text, "sent ") && !strings.HasPrefix(text, "total size") {
				p.Current = text
			}
		}
		return
	}
	p.Phase = "copying"
	pct, _ := strconv.Atoi(m[2])
	p.Percent = float64(pct)
	p.BytesDone = parseSize(m[1])
	p.Rate = m[3]
	h, _ := strconv.Atoi(m[4])
	mi, _ := strconv.Atoi(m[5])
	s, _ := strconv.Atoi(m[6])
	if m[7] != "" {
		left, _ := strconv.Atoi(m[8])
		tot, _ := strconv.Atoi(m[9])
		p.FilesTotal, p.FilesDone = tot, tot-left
		// When the counts are complete, rsync's time field switches from
		// "time left" to "time taken".
		if left == 0 {
			p.ETASeconds = 0
			return
		}
	}
	// rsync's own time field isn't a reliable "time left" for the whole job,
	// so the estimate is worked out from the measured speed instead.
	_, _, _ = h, mi, s
	if pct > 0 && pct < 100 {
		p.BytesTotal = int64(float64(p.BytesDone) * 100 / float64(pct))
		if bps := r.rate.add(p.BytesDone); bps > 0 {
			p.ETASeconds = float64(p.BytesTotal-p.BytesDone) / bps
		}
	}
}

func parseSize(s string) int64 {
	s = strings.ReplaceAll(s, ",", "")
	mult := 1.0
	if s != "" {
		switch s[len(s)-1] {
		case 'K':
			mult = 1 << 10
		case 'M':
			mult = 1 << 20
		case 'G':
			mult = 1 << 30
		case 'T':
			mult = 1 << 40
		case 'P':
			mult = 1 << 50
		}
		if mult > 1 {
			s = s[:len(s)-1]
		}
	}
	f, _ := strconv.ParseFloat(s, 64)
	return int64(f * mult)
}

// ---------- Robocopy ----------

func robocopyHas(args []string, flag string) bool {
	flag = strings.ToUpper(flag)
	for _, a := range args {
		u := strings.ToUpper(a)
		if u == flag || strings.HasPrefix(u, flag+":") {
			return true
		}
	}
	return false
}

func robocopyRunArgs(args []string) ([]string, []string) {
	var added []string
	out := append([]string(nil), args...)
	if !robocopyHas(out, "/BYTES") {
		out = append(out, "/BYTES")
		added = append(added, "/BYTES (sizes in plain bytes so progress can be added up)")
	}
	logs := robocopyHas(out, "/LOG") || robocopyHas(out, "/LOG+") || robocopyHas(out, "/UNILOG") || robocopyHas(out, "/UNILOG+")
	if logs && !robocopyHas(out, "/TEE") {
		out = append(out, "/TEE")
		added = append(added, "/TEE (with /LOG alone Robocopy shows nothing on screen, so progress couldn't be watched)")
	}
	return out, added
}

// robocopyPrescan runs the same command with /L (list only) to learn how
// many bytes and files will really be copied. It strips logging options so
// the user's log file isn't overwritten by the rehearsal.
func (j *Job) robocopyPrescan() {
	var pre []string
	for _, a := range j.args {
		u := strings.ToUpper(a)
		if strings.HasPrefix(u, "/LOG") || strings.HasPrefix(u, "/UNILOG") || u == "/TEE" || u == "/ETA" {
			continue
		}
		pre = append(pre, a)
	}
	for _, f := range []string{"/L", "/NFL", "/NDL", "/NJH", "/NP"} {
		if !robocopyHas(pre, f) {
			pre = append(pre, f)
		}
	}
	j.mu.Lock()
	j.prog.Phase = "scanning"
	j.prog.Note = "Counting what needs copying (Robocopy /L rehearsal)…"
	j.mu.Unlock()
	j.info("Estimating: %s", DisplayCommand("robocopy", pre))
	cmd := exec.Command(j.engine.Path, pre...)
	hideWindow(cmd)
	t0 := time.Now()
	out, _ := cmd.Output()
	files, bytesTotal, ok := parseRobocopySummary(out)
	j.mu.Lock()
	j.prog.Note = ""
	if ok {
		j.prog.BytesTotal, j.prog.FilesTotal = bytesTotal, files
	} else {
		j.prog.Note = "Couldn't read Robocopy's summary (it may be in another language), so only file names are shown, not a percentage."
	}
	j.prog.Phase = "copying"
	j.mu.Unlock()
	if ok {
		j.info("Estimate: %d files, %s to copy (counted in %.1fs).", files, humanBytes(bytesTotal), time.Since(t0).Seconds())
	}
}

var (
	reRoboBytes = regexp.MustCompile(`(?m)^\s*Bytes\s*:\s*(\d+)\s+(\d+)`)
	reRoboFiles = regexp.MustCompile(`(?m)^\s*Files\s*:\s*(\d+)\s+(\d+)`)
	reRoboPct   = regexp.MustCompile(`^\s*(\d+(?:\.\d+)?)%\s*$`)
	reRoboFile  = regexp.MustCompile(`^\s*(New File|Newer|Older|Changed|Tweaked|Same|Modified|Lonely|\*EXTRA File|\*Mismatch)?\s*(\d+)\s+(\S.*)$`)
)

func parseRobocopySummary(out []byte) (int, int64, bool) {
	out = bytes.ReplaceAll(out, []byte("\r"), nil)
	sc := bufio.NewScanner(bytes.NewReader(out))
	var text strings.Builder
	for sc.Scan() {
		text.WriteString(sc.Text() + "\n")
	}
	b := reRoboBytes.FindStringSubmatch(text.String())
	f := reRoboFiles.FindStringSubmatch(text.String())
	if b == nil {
		return 0, 0, false
	}
	copied, _ := strconv.ParseInt(b[2], 10, 64)
	files := 0
	if f != nil {
		files, _ = strconv.Atoi(f[2])
	}
	return files, copied, true
}

func (r *robocopyParser) progressOnly(t string) bool { return reRoboPct.MatchString(t) }

type robocopyParser struct {
	doneBytes int64 // completed files
	curSize   int64
	curPct    float64
	curOpen   bool
	rate      rateMeter
}

func (r *robocopyParser) line(text string, transient bool, p *Progress, j *Job) {
	if m := reRoboPct.FindStringSubmatch(text); m != nil {
		pct, _ := strconv.ParseFloat(m[1], 64)
		r.curPct = pct
		r.update(p)
		return
	}
	m := reRoboFile.FindStringSubmatch(text)
	if m == nil {
		return
	}
	label, name := strings.TrimSpace(m[1]), strings.TrimSpace(m[3])
	if strings.Contains(label, "Dir") || strings.HasSuffix(name, `\`) || strings.HasSuffix(name, "/") {
		return // directory line (count, not bytes)
	}
	if label == "*EXTRA File" || label == "Same" || label == "Lonely" {
		return // not copied
	}
	size, _ := strconv.ParseInt(m[2], 10, 64)
	r.finishCurrent(p)
	r.curSize, r.curPct, r.curOpen = size, 0, true
	p.Current = name
	r.update(p)
}

func (r *robocopyParser) finishCurrent(p *Progress) {
	if r.curOpen {
		r.doneBytes += r.curSize
		p.FilesDone++
	}
	r.curOpen = false
}

func (r *robocopyParser) update(p *Progress) {
	p.Phase = "copying"
	done := r.doneBytes + int64(float64(r.curSize)*r.curPct/100)
	p.BytesDone = done
	if p.BytesTotal > 0 {
		pct := float64(done) * 100 / float64(p.BytesTotal)
		if pct > 99.9 {
			pct = 99.9
		}
		p.Percent = pct
		bps := r.rate.add(done)
		if bps > 0 {
			p.Rate = humanBytes(int64(bps)) + "/s"
			p.ETASeconds = float64(p.BytesTotal-done) / bps
		}
	}
}

// rateMeter keeps a smoothed bytes-per-second figure.
type rateMeter struct {
	lastT time.Time
	lastB int64
	bps   float64
}

func (m *rateMeter) add(b int64) float64 {
	now := time.Now()
	if m.lastT.IsZero() {
		m.lastT, m.lastB = now, b
		return 0
	}
	dt := now.Sub(m.lastT).Seconds()
	if dt < 0.5 {
		return m.bps
	}
	inst := float64(b-m.lastB) / dt
	if m.bps == 0 {
		m.bps = inst
	} else {
		m.bps = 0.8*m.bps + 0.2*inst
	}
	m.lastT, m.lastB = now, b
	return m.bps
}

func humanBytes(b int64) string {
	units := []string{"B", "KB", "MB", "GB", "TB"}
	f := float64(b)
	i := 0
	for f >= 1024 && i < len(units)-1 {
		f /= 1024
		i++
	}
	if i == 0 {
		return strconv.FormatInt(b, 10) + " B"
	}
	return strconv.FormatFloat(f, 'f', 1, 64) + " " + units[i]
}

// ---------- any other command ----------

// lineParser has no percentage to offer; it counts output lines so you can see
// the command is working.
type lineParser struct{}

func (l *lineParser) progressOnly(string) bool { return false }
func (l *lineParser) line(text string, transient bool, p *Progress, j *Job) {
	p.Phase = "running"
	if !transient {
		p.Lines++
		p.Current = text
	}
}

// ---------- showing a command ----------

// DisplayCommand shows the command the way you'd type it: bash quoting for
// rsync, cmd.exe quoting for Robocopy.
func DisplayCommand(engine string, args []string) string {
	parts := []string{engine}
	for _, a := range args {
		if engine == "robocopy" || engine == "forfiles" {
			parts = append(parts, cmdQuote(a))
		} else if engine == "find" && (a == "(" || a == ")" || a == ";") {
			parts = append(parts, `\`+a) // as typed in a shell: \( \) \;
		} else {
			parts = append(parts, shQuote(a))
		}
	}
	return strings.Join(parts, " ")
}

var shSafe = regexp.MustCompile(`^[A-Za-z0-9_./:=@,+%-]+$`)

var (
	reLongOpt = regexp.MustCompile(`^(--[A-Za-z][\w-]*=)(.*)$`)
	reRoboOpt = regexp.MustCompile(`^(/[A-Za-z+]+:)(.+)$`)
)

// shQuote quotes for bash. For --option=value only the value is quoted,
// e.g. --exclude='*.tmp'.
func shQuote(s string) string {
	if m := reLongOpt.FindStringSubmatch(s); m != nil && !shSafe.MatchString(s) {
		return m[1] + shQuote1(m[2])
	}
	return shQuote1(s)
}

func shQuote1(s string) string {
	if s != "" && shSafe.MatchString(s) {
		return s
	}
	return "'" + strings.ReplaceAll(s, "'", `'\''`) + "'"
}

// cmdQuote quotes for Command Prompt, e.g. /LOG:"C:\My Logs\copy.log".
func cmdQuote(s string) string {
	if m := reRoboOpt.FindStringSubmatch(s); m != nil {
		return m[1] + cmdQuote1(m[2])
	}
	return cmdQuote1(s)
}

func cmdQuote1(s string) string {
	if s != "" && !strings.ContainsAny(s, " \t&()[]{}^=;!'+,`~") {
		return s
	}
	return `"` + s + `"`
}
