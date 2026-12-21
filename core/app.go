// Package core holds everything csCommandCoach does apart from drawing the
// window: finding the programs, browsing folders, running a command and
// estimating its progress. Both front ends (the browser-window build and the
// native Wails build) call the same methods on App.
//
// Copyright (c) 2026 Cameron Stevens / csTechnologies — https://cstevens.ca
// Released under the MIT License (see LICENSE).
package core

import (
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
)

const (
	AppName    = "csCommandCoach"
	AppVersion = "0.20.0"
	AppURL     = "https://cstevens.ca"
)

// App is bound to the front end. Exported methods are the API.
type App struct {
	// Optional hooks a shell can supply (the Wails build sets these).
	PickerFn    func(start, title string) (string, error)
	URLOpenerFn func(url string) error
	ClipboardFn func(text string) error
	Shell       string // "window" or "native"

	mu  sync.Mutex
	job *Job
}

func New(shell string) *App { return &App{Shell: shell} }

// EngineInfo describes one copy engine on this computer.
type EngineInfo struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Path      string `json:"path"`
	Version   string `json:"version"`
	CanRun    bool   `json:"canRun"`
	WhyNotRun string `json:"whyNotRun,omitempty"`
}

// Info is what the front end needs at start-up.
type Info struct {
	App     string       `json:"app"`
	Version string       `json:"version"`
	URL     string       `json:"url"`
	OS      string       `json:"os"`
	Shell   string       `json:"shell"`
	Home    string       `json:"home"`
	Engines []EngineInfo `json:"engines"`
	Default string       `json:"defaultEngine"`
	PathSep string       `json:"pathSep"`
	CanPick bool         `json:"canPick"`
	Busy    bool         `json:"busy"`
}

func (a *App) Info() Info {
	home, _ := os.UserHomeDir()
	in := Info{App: AppName, Version: AppVersion, URL: AppURL, OS: runtime.GOOS, Shell: a.Shell,
		Home: home, PathSep: string(os.PathSeparator), CanPick: a.PickerFn != nil || nativePickerAvailable()}
	in.Engines = []EngineInfo{findRsync(), findRobocopy(), findFind(), findCmd(), findCrontab(), findIcacls(),
		findSSH(), findSCP(), findSSHKeygen(), findSSHConfig(), findForfiles(), findGrep(),
		findGrepNamed("fgrep"), findGrepNamed("egrep"), findGit(), findSystemd("systemctl"), findSystemd("journalctl"), findSed(), findAwk()}
	in.Default = "rsync"
	if runtime.GOOS == "windows" {
		in.Default = "robocopy"
	}
	a.mu.Lock()
	in.Busy = a.job != nil && a.job.running()
	a.mu.Unlock()
	return in
}

func findRsync() EngineInfo {
	e := EngineInfo{ID: "rsync", Name: "rsync"}
	if p, err := exec.LookPath("rsync"); err == nil {
		e.Path, e.CanRun = p, true
		if out, err := exec.Command(p, "--version").Output(); err == nil {
			first := strings.SplitN(string(out), "\n", 2)[0]
			f := strings.Fields(first)
			for i, w := range f {
				if w == "version" && i+1 < len(f) {
					e.Version = f[i+1] // first "version" is rsync's; the second is the protocol
					break
				}
			}
		}
	} else if runtime.GOOS == "windows" {
		e.WhyNotRun = "rsync isn't installed on this Windows computer. You can still build and copy the command, for example to run in WSL or Git Bash."
	} else {
		e.WhyNotRun = "rsync isn't installed. On Kubuntu/Ubuntu: sudo apt install rsync"
	}
	return e
}

func findRobocopy() EngineInfo {
	e := EngineInfo{ID: "robocopy", Name: "Robocopy"}
	if runtime.GOOS != "windows" {
		e.WhyNotRun = "Robocopy is a Windows program, so on this computer csCommandCoach can build and copy the command but not run it."
		return e
	}
	if p, err := exec.LookPath("robocopy"); err == nil {
		e.Path, e.CanRun = p, true
	} else {
		e.WhyNotRun = "robocopy.exe wasn't found on the PATH."
	}
	return e
}

// findFind looks for find on Linux and macOS. (Windows has a different
// program called FIND, for searching text, which must not be confused with it.)
func findFind() EngineInfo {
	e := EngineInfo{ID: "find", Name: "find"}
	if runtime.GOOS == "windows" {
		e.WhyNotRun = "This is the Linux find. Windows's own FIND command searches text inside files and works quite differently."
		return e
	}
	p, err := exec.LookPath("find")
	if err != nil {
		e.WhyNotRun = "find wasn't found on this computer."
		return e
	}
	e.Path, e.CanRun = p, true
	if out, err := exec.Command(p, "--version").Output(); err == nil { // GNU find; BSD find has no --version
		f := strings.Fields(strings.SplitN(string(out), "\n", 2)[0])
		if len(f) > 0 {
			e.Version = f[len(f)-1]
		}
	}
	return e
}

// isCmdLine reports engines that run one Command Prompt line exactly as shown.
func isCmdLine(id string) bool { return id == "cmd" || id == "wincopy" || id == "xcopy" }

// findCmd is the Windows Command Prompt, which runs FOR and other built-ins.
func findCmd() EngineInfo {
	e := EngineInfo{ID: "cmd", Name: "Command Prompt"}
	if runtime.GOOS != "windows" {
		e.WhyNotRun = "This is built into the Windows Command Prompt, so on this computer csCommandCoach can build and copy it but not run it."
		return e
	}
	p := os.Getenv("ComSpec")
	if p == "" {
		p, _ = exec.LookPath("cmd")
	}
	if p == "" {
		e.WhyNotRun = "cmd.exe wasn't found."
		return e
	}
	e.Path, e.CanRun = p, true
	return e
}

// findIcacls is the Windows permissions tool.
func findIcacls() EngineInfo {
	e := EngineInfo{ID: "icacls", Name: "icacls"}
	if runtime.GOOS != "windows" {
		e.WhyNotRun = "ICACLS changes Windows (NTFS) permissions, so on this computer csCommandCoach can build and copy it but not run it."
		return e
	}
	p, err := exec.LookPath("icacls")
	if err != nil {
		e.WhyNotRun = "icacls.exe wasn't found on the PATH."
		return e
	}
	e.Path, e.CanRun = p, true
	return e
}

// ---------- folders ----------

type DirEntry struct {
	Name string `json:"name"`
	Path string `json:"path"`
	Link bool   `json:"link,omitempty"`
}

type DirList struct {
	Path    string     `json:"path"`
	Parent  string     `json:"parent"`
	Entries []DirEntry `json:"entries"`
	Places  []DirEntry `json:"places"`
	Error   string     `json:"error,omitempty"`
}

// ListDirs lists sub-folders for the built-in folder picker.
func (a *App) ListDirs(path string, hidden bool) DirList {
	home, _ := os.UserHomeDir()
	if strings.TrimSpace(path) == "" {
		path = home
	}
	path = filepath.Clean(path)
	dl := DirList{Path: path, Places: places(home)}
	if p := filepath.Dir(path); p != path {
		dl.Parent = p
	}
	ents, err := os.ReadDir(path)
	if err != nil {
		dl.Error = err.Error()
		return dl
	}
	for _, e := range ents {
		name := e.Name()
		if !hidden && strings.HasPrefix(name, ".") {
			continue
		}
		full := filepath.Join(path, name)
		isLink := e.Type()&os.ModeSymlink != 0
		if e.IsDir() || (isLink && isDir(full)) {
			dl.Entries = append(dl.Entries, DirEntry{Name: name, Path: full, Link: isLink})
		}
	}
	sort.Slice(dl.Entries, func(i, j int) bool {
		return strings.ToLower(dl.Entries[i].Name) < strings.ToLower(dl.Entries[j].Name)
	})
	return dl
}

func isDir(p string) bool { st, err := os.Stat(p); return err == nil && st.IsDir() }

func places(home string) []DirEntry {
	var out []DirEntry
	add := func(name, p string) {
		if p != "" && isDir(p) {
			out = append(out, DirEntry{Name: name, Path: p})
		}
	}
	add("Home", home)
	if runtime.GOOS == "windows" {
		for c := 'C'; c <= 'Z'; c++ {
			add(string(c)+":", string(c)+`:\`)
		}
		return out
	}
	add("Computer (/)", "/")
	if u := os.Getenv("USER"); u != "" {
		add("Removable drives", "/media/"+u)
		add("Removable drives", "/run/media/"+u)
	}
	add("/mnt", "/mnt")
	add("/storage", "/storage")
	return out
}

// Browse opens the native folder dialog. It returns "" if the user cancels.
func (a *App) Browse(start, title string) (string, error) {
	start = resolveStart(start)
	if a.PickerFn != nil {
		return a.PickerFn(start, title)
	}
	return nativePick(start, title)
}

// resolveStart follows symlinks so dialogs don't reject linked folders
// (the same problem fstab Manager hit with ~/Downloads -> /storage/Downloads).
func resolveStart(start string) string {
	if start == "" {
		start, _ = os.UserHomeDir()
	}
	for p := start; p != "" && p != filepath.Dir(p); p = filepath.Dir(p) {
		if r, err := filepath.EvalSymlinks(p); err == nil && isDir(r) {
			return r
		}
	}
	return start
}

// ---------- jobs ----------

// RunRequest asks for a command to be run. Args excludes the program name.
// Line is used instead of Args for Command Prompt lines (engine "cmd"), and
// Dir, if set, is the folder the command runs in.
type RunRequest struct {
	Engine string   `json:"engine"`
	Args   []string `json:"args"`
	Line   string   `json:"line"`
	Dir    string   `json:"dir"`
	Dry    bool     `json:"dry"`
}

func (a *App) Start(req RunRequest) (StartResult, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.job != nil && a.job.running() {
		return StartResult{}, errors.New("a copy is already running; stop it or wait for it to finish")
	}
	var eng EngineInfo
	switch req.Engine {
	case "rsync":
		eng = findRsync()
	case "robocopy":
		eng = findRobocopy()
	case "find":
		eng = findFind()
	case "cmd":
		eng = findCmd()
	case "wincopy", "xcopy": // COPY and XCOPY: run through cmd exactly as shown, with their own exit codes
		eng = findCmd()
		eng.ID, eng.Name = req.Engine, map[string]string{"wincopy": "COPY", "xcopy": "XCOPY"}[req.Engine]
	case "crontab":
		eng = findCrontab()
	case "icacls":
		eng = findIcacls()
	case "ssh":
		eng = findSSH()
	case "scp":
		eng = findSCP()
	case "ssh-keygen":
		eng = findSSHKeygen()
		if err := checkKeygenTarget(req.Args); err != nil {
			return StartResult{}, err
		}
	case "sshconfig":
		eng = findSSHConfig()
	case "forfiles":
		eng = findForfiles()
	case "grep", "fgrep", "egrep":
		eng = findGrepNamed(req.Engine)
	case "git":
		eng = findGit()
	case "systemctl", "journalctl":
		eng = findSystemd(req.Engine)
	case "sed":
		eng = findSed()
	case "awk":
		eng = findAwk()
	default:
		return StartResult{}, errors.New("unknown engine " + req.Engine)
	}
	if !eng.CanRun {
		return StartResult{}, errors.New(eng.WhyNotRun)
	}
	if err := checkLocalSource(req.Engine, req.Args); err != nil {
		return StartResult{}, err
	}
	if req.Dir != "" && !isDir(req.Dir) {
		return StartResult{}, errors.New("the 'run in' folder doesn't exist: " + req.Dir)
	}
	if (isCmdLine(req.Engine) || req.Engine == "crontab" || req.Engine == "sshconfig") && strings.TrimSpace(req.Line) == "" {
		return StartResult{}, errors.New("there's no command to run")
	}
	j, err := startJob(eng, req)
	if err != nil {
		return StartResult{}, err
	}
	a.job = j
	return StartResult{Command: j.display, Added: j.added}, nil
}

type StartResult struct {
	Command string   `json:"command"`
	Added   []string `json:"added"`
}

func (a *App) Poll(since int) Status {
	a.mu.Lock()
	j := a.job
	a.mu.Unlock()
	if j == nil {
		return Status{}
	}
	return j.status(since)
}

func (a *App) Stop() bool {
	a.mu.Lock()
	j := a.job
	a.mu.Unlock()
	if j == nil {
		return false
	}
	return j.stop()
}

// Busy reports whether a copy is running (the window shell uses it before quitting).
func (a *App) Busy() bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.job != nil && a.job.running()
}

// Wait blocks until any running job finishes.
func (a *App) Wait() {
	a.mu.Lock()
	j := a.job
	a.mu.Unlock()
	if j != nil {
		<-j.done
	}
}

func (a *App) OpenURL(u string) error {
	if !strings.HasPrefix(u, "https://") && !strings.HasPrefix(u, "http://") {
		return errors.New("only web links can be opened")
	}
	if a.URLOpenerFn != nil {
		return a.URLOpenerFn(u)
	}
	return openURL(u)
}

func (a *App) CopyText(t string) error {
	if a.ClipboardFn != nil {
		return a.ClipboardFn(t)
	}
	return errors.New("unsupported")
}

// checkLocalSource gives a clear message for a missing source folder, rather
// than leaving it to the program's exit code.
func checkLocalSource(engine string, args []string) error {
	if engine != "rsync" && engine != "robocopy" {
		return nil
	}
	var src string
	if engine == "rsync" {
		if len(args) < 2 {
			return errors.New("a source and a destination are needed")
		}
		src = args[len(args)-2]
		if i := strings.Index(src, ":"); i > 0 && !strings.ContainsAny(src[:i], `/\`) {
			return nil // remote (host:path): can't check from here
		}
	} else if len(args) > 0 {
		src = args[0]
		if strings.HasPrefix(src, `\\`) {
			return nil // network share: let Robocopy report it
		}
	}
	if src == "" {
		return nil
	}
	if _, err := os.Stat(src); err != nil {
		return errors.New("the source folder doesn't exist or can't be opened: " + src)
	}
	return nil
}
