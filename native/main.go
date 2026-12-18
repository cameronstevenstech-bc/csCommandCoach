// csCommandCoach native build: the same interface in a real desktop window
// using Wails v2 (WebKitGTK on Linux, WebView2 on Windows). No browser needed.
//
// Build with ../build.sh native  (see README.md).
//
// Copyright (c) 2026 Cameron Stevens / csTechnologies — https://cstevens.ca
// Released under the MIT License (see LICENSE).
package main

import (
	"context"
	"fmt"
	"io/fs"
	"log"
	"os"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/linux"
	wruntime "github.com/wailsapp/wails/v2/pkg/runtime"

	"cstevens.ca/cscommandcoach/core"
	"cstevens.ca/cscommandcoach/webui"
)

func main() {
	if len(os.Args) > 1 && (os.Args[1] == "--version" || os.Args[1] == "-v") {
		fmt.Println(core.AppName, core.AppVersion)
		return
	}
	app := core.New("native")
	icon, _ := fs.ReadFile(webui.FS(), "icon-256.png")

	err := wails.Run(&options.App{
		Title: "csCommandCoach",
		// Opens at the preferred size; OnDomReady then fits it to the screen
		// (core.PlanWindow: shrink to fit, fill small screens like the Steam Deck).
		Width:            core.PreferredWidth,
		Height:           core.PreferredHeight,
		MinWidth:         440, // raised to core.MinWidth x core.MinHeight once the screen is known
		MinHeight:        480,
		BackgroundColour: &options.RGBA{R: 0x12, G: 0x23, B: 0x2E, A: 255},
		AssetServer:      &assetserver.Options{Assets: webui.FS()},
		OnStartup: func(ctx context.Context) {
			app.PickerFn = func(start, title string) (string, error) {
				return wruntime.OpenDirectoryDialog(ctx, wruntime.OpenDialogOptions{
					DefaultDirectory:     start,
					Title:                title,
					CanCreateDirectories: true,
				})
			}
			app.URLOpenerFn = func(u string) error { wruntime.BrowserOpenURL(ctx, u); return nil }
			app.ClipboardFn = func(t string) error { return wruntime.ClipboardSetText(ctx, t) }
		},
		OnDomReady: func(ctx context.Context) { fitWindow(ctx) },
		OnBeforeClose: func(ctx context.Context) bool {
			if !app.Busy() {
				return false
			}
			res, _ := wruntime.MessageDialog(ctx, wruntime.MessageDialogOptions{
				Type:          wruntime.QuestionDialog,
				Title:         "A copy is still running",
				Message:       "Quit anyway? The copy will be stopped.",
				Buttons:       []string{"Quit", "Keep running"},
				DefaultButton: "Keep running",
			})
			if res == "Quit" {
				app.Stop()
				return false
			}
			return true
		},
		Bind:  []interface{}{app},
		Linux: &linux.Options{Icon: icon, ProgramName: "csCommandCoach"},
	})
	if err != nil {
		log.Fatal(err)
	}
}

// fitWindow sizes the window for the screen it opened on (see core.PlanWindow).
func fitWindow(ctx context.Context) {
	screens, err := wruntime.ScreenGetAll(ctx)
	if err != nil || len(screens) == 0 {
		return
	}
	s := screens[0]
	for _, sc := range screens {
		if sc.IsCurrent {
			s = sc
			break
		}
	}
	p := core.PlanWindow(s.Size.Width, s.Size.Height)
	wruntime.WindowSetMinSize(ctx, p.MinWidth, p.MinHeight)
	if p.Maximise {
		wruntime.WindowMaximise(ctx)
		return
	}
	wruntime.WindowSetSize(ctx, p.Width, p.Height)
	wruntime.WindowCenter(ctx)
}
