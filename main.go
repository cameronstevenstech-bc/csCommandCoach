// csCommandCoach — a visual command builder and runner for rsync and Robocopy.
//
// This is the "window" build: standard library only. It serves the interface
// on 127.0.0.1 (protected by a random token) and opens it in a Chromium-family
// browser's app window (Chrome, Chromium, Edge or Brave). If none is found it
// opens your default browser. The native build lives in ./native.
//
// Copyright (c) 2026 Cameron Stevens / csTechnologies — https://cstevens.ca
// Released under the MIT License (see LICENSE).
package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sync"
	"time"

	"cstevens.ca/cscommandcoach/core"
	"cstevens.ca/cscommandcoach/webui"
)

func main() {
	port := flag.Int("port", 0, "port to listen on (0 = any free port)")
	noWindow := flag.Bool("no-window", false, "don't open a window; just print the address")
	browser := flag.String("browser", "", "path to a Chromium-family browser to use for the window")
	install := flag.Bool("install-desktop", false, "add csCommandCoach to your application menu (Linux) and exit")
	version := flag.Bool("version", false, "print the version and exit")
	flag.Parse()

	if *version {
		fmt.Println(core.AppName, core.AppVersion)
		return
	}
	if *install {
		if err := installDesktop(); err != nil {
			log.Fatal(err)
		}
		return
	}

	app := core.New("window")
	tok := token()
	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", *port))
	if err != nil {
		log.Fatal(err)
	}
	url := fmt.Sprintf("http://%s/?t=%s", ln.Addr().String(), tok)

	var lastPing time.Time
	var pingMu sync.Mutex
	mux := http.NewServeMux()
	mux.Handle("/", noCache(http.FileServer(http.FS(webui.FS()))))
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.Header.Get("X-Token") != tok {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		pingMu.Lock()
		lastPing = time.Now()
		pingMu.Unlock()
		var args []json.RawMessage
		_ = json.NewDecoder(r.Body).Decode(&args)
		res, err := dispatch(app, r.URL.Path[len("/api/"):], args)
		w.Header().Set("Content-Type", "application/json")
		if err != nil {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		_ = json.NewEncoder(w).Encode(res)
	})
	srv := &http.Server{Handler: mux}
	go func() { _ = srv.Serve(ln) }()

	if *noWindow {
		fmt.Println("csCommandCoach is at", url)
		select {}
	}

	win := openWindow(*browser, url)
	quit := func() {
		if app.Busy() {
			log.Println("Window closed while a copy is running; waiting for it to finish.")
			app.Wait()
		}
		os.Exit(0)
	}
	if win != nil {
		t0 := time.Now()
		err := win.Wait()
		// A browser that hands the window to an already running copy of
		// itself exits at once; then fall back to the heartbeat below.
		if time.Since(t0) > 4*time.Second {
			_ = err
			quit()
		}
	}
	// Heartbeat: the page polls every second or so. Quit once it stops.
	for {
		time.Sleep(5 * time.Second)
		pingMu.Lock()
		lp := lastPing
		pingMu.Unlock()
		if !lp.IsZero() && time.Since(lp) > 30*time.Second {
			quit()
		}
	}
}

func dispatch(app *core.App, name string, args []json.RawMessage) (any, error) {
	str := func(i int) string {
		var s string
		if i < len(args) {
			_ = json.Unmarshal(args[i], &s)
		}
		return s
	}
	switch name {
	case "Info":
		return app.Info(), nil
	case "ListDirs":
		var hidden bool
		if len(args) > 1 {
			_ = json.Unmarshal(args[1], &hidden)
		}
		return app.ListDirs(str(0), hidden), nil
	case "Browse":
		return app.Browse(str(0), str(1))
	case "Start":
		var req core.RunRequest
		if len(args) > 0 {
			if err := json.Unmarshal(args[0], &req); err != nil {
				return nil, err
			}
		}
		return app.Start(req)
	case "Poll":
		var since int
		if len(args) > 0 {
			_ = json.Unmarshal(args[0], &since)
		}
		return app.Poll(since), nil
	case "Stop":
		return app.Stop(), nil
	case "OpenURL":
		return nil, app.OpenURL(str(0))
	case "Ping":
		return true, nil
	}
	return nil, fmt.Errorf("unknown call %q", name)
}

func noCache(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		h.ServeHTTP(w, r)
	})
}

func token() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func configDir() string {
	d, err := os.UserConfigDir()
	if err != nil {
		d = os.TempDir()
	}
	d = filepath.Join(d, "cscommandcoach")
	_ = os.MkdirAll(d, 0o755)
	return d
}

func findBrowser() string {
	names := []string{"google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
		"microsoft-edge", "microsoft-edge-stable", "brave-browser", "vivaldi"}
	for _, n := range names {
		if p, err := exec.LookPath(n); err == nil {
			return p
		}
	}
	var paths []string
	switch runtime.GOOS {
	case "windows":
		pf, pf86, la := os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), os.Getenv("LocalAppData")
		paths = []string{
			filepath.Join(pf86, `Microsoft\Edge\Application\msedge.exe`),
			filepath.Join(pf, `Microsoft\Edge\Application\msedge.exe`),
			filepath.Join(pf, `Google\Chrome\Application\chrome.exe`),
			filepath.Join(pf86, `Google\Chrome\Application\chrome.exe`),
			filepath.Join(la, `Google\Chrome\Application\chrome.exe`),
		}
	case "darwin":
		paths = []string{"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
			"/Applications/Chromium.app/Contents/MacOS/Chromium",
			"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"}
	default:
		paths = []string{"/snap/bin/chromium", "/var/lib/flatpak/exports/bin/org.chromium.Chromium"}
	}
	for _, p := range paths {
		if st, err := os.Stat(p); err == nil && !st.IsDir() {
			return p
		}
	}
	return ""
}

// openWindow starts the browser in app mode with its own profile, so the
// window has no tabs or address bar and closing it quits csCommandCoach.
func openWindow(browser, url string) *exec.Cmd {
	if browser == "" {
		browser = findBrowser()
	}
	if browser == "" {
		log.Println("No Chromium-family browser found; opening your default browser. Close csCommandCoach with Ctrl+C here, or just close the tab.")
		openDefault(url)
		return nil
	}
	cmd := exec.Command(browser, "--app="+url,
		"--user-data-dir="+filepath.Join(configDir(), "window-profile"),
		"--window-size=1360,900", "--class=csCommandCoach", "--no-first-run",
		"--no-default-browser-check", "--disable-features=Translate")
	if err := cmd.Start(); err != nil {
		log.Println("Couldn't start", browser, err)
		openDefault(url)
		return nil
	}
	return cmd
}

func openDefault(url string) {
	switch runtime.GOOS {
	case "windows":
		_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		_ = exec.Command("open", url).Start()
	default:
		_ = exec.Command("xdg-open", url).Start()
	}
}

// installDesktop adds a launcher with the >cs_ icon to the Linux app menu.
func installDesktop() error {
	if runtime.GOOS != "linux" {
		return fmt.Errorf("--install-desktop is for Linux")
	}
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	exe, _ = filepath.EvalSymlinks(exe)
	home, _ := os.UserHomeDir()
	iconDir := filepath.Join(home, ".local/share/icons/hicolor/256x256/apps")
	appDir := filepath.Join(home, ".local/share/applications")
	_ = os.MkdirAll(iconDir, 0o755)
	_ = os.MkdirAll(appDir, 0o755)
	icon, err := fs.ReadFile(webui.FS(), "icon-256.png")
	if err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(iconDir, "cscommandcoach.png"), icon, 0o644); err != nil {
		return err
	}
	desk := fmt.Sprintf(`[Desktop Entry]
Type=Application
Name=csCommandCoach
GenericName=Command-line coach
Comment=Build, learn and run tricky commands: rsync, find, Robocopy, FOR and more
Exec="%s"
Icon=cscommandcoach
Terminal=false
Categories=Utility;FileTools;
StartupWMClass=csCommandCoach
`, exe)
	p := filepath.Join(appDir, "cscommandcoach.desktop")
	if err := os.WriteFile(p, []byte(desk), 0o644); err != nil {
		return err
	}
	fmt.Println("Added", p)
	return nil
}
