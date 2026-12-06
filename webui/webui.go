// Package webui embeds the user interface shared by both builds.
package webui

import (
	"embed"
	"io/fs"
)

//go:embed all:web
var files embed.FS

// FS is the web folder (index.html at its root).
func FS() fs.FS {
	sub, err := fs.Sub(files, "web")
	if err != nil {
		panic(err)
	}
	return sub
}
