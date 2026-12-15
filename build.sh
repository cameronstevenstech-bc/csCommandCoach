#!/usr/bin/env bash
# csCommandCoach build script.
#
#   ./build.sh            window build for Linux and Windows -> dist/
#   ./build.sh deb        Linux .deb package (window build)   -> dist/cscommandcoach_VERSION_amd64.deb
#   ./build.sh native     native Wails build for this Linux machine -> dist/cscommandcoach-native
#   ./build.sh test       run the tests (uses your real rsync and find)
#
# Window build: needs only Go (go.mod targets 1.22; tested with 1.24).  .deb: also needs dpkg-deb (part of every Debian/Ubuntu).
# Windows icon: if x86_64-w64-mingw32-windres is installed, the .exe gets the >cs_ icon
#   (sudo apt install binutils-mingw-w64-x86-64); otherwise it's built without one.
# Native build: also needs  sudo apt install libgtk-3-dev libwebkit2gtk-4.1-dev
set -euo pipefail
cd "$(dirname "$0")"
VERSION=$(grep -oP 'AppVersion = "\K[^"]+' core/app.go)
mkdir -p dist

window() {
  echo "csCommandCoach $VERSION — window build"
  CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o dist/cscommandcoach .
  if command -v x86_64-w64-mingw32-windres >/dev/null; then
    PRE=""; command -v x86_64-w64-mingw32-gcc >/dev/null || PRE="--preprocessor=cpp"
    (cd winres && x86_64-w64-mingw32-windres $PRE -O coff -o ../rsrc_windows_amd64.syso cscommandcoach.rc) \
      || echo "note: couldn't build the Windows icon resource; the .exe will have no icon"
  fi
  CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w -H windowsgui" -o dist/cscommandcoach.exe .
  ls -lh dist/cscommandcoach dist/cscommandcoach.exe
}

# The .deb installs the native build (its own window, no browser). Decided 14 Dec 2026:
# the browser-window build is no longer released; it stays in the code for development
# and the automated interface tests. Build the native program first: ./build.sh native
deb() {
  [ -x dist/cscommandcoach-native ] || { echo "dist/cscommandcoach-native is missing: run ./build.sh native first (needs libgtk-3-dev and libwebkit2gtk-4.1-dev)."; exit 1; }
  P=dist/deb/cscommandcoach_${VERSION}_amd64
  rm -rf dist/deb && mkdir -p "$P/DEBIAN" "$P/usr/bin" "$P/usr/share/applications" \
    "$P/usr/share/icons/hicolor/256x256/apps" "$P/usr/share/doc/cscommandcoach"
  install -m 0755 dist/cscommandcoach-native "$P/usr/bin/cscommandcoach"
  install -m 0644 webui/web/icon-256.png "$P/usr/share/icons/hicolor/256x256/apps/cscommandcoach.png"
  # AppStream metadata: gives software centres the developer name, description and licence
  install -D -m 0644 packaging/ca.cstevens.cscommandcoach.metainfo.xml "$P/usr/share/metainfo/ca.cstevens.cscommandcoach.metainfo.xml"
  cat > "$P/usr/share/applications/cscommandcoach.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=csCommandCoach
GenericName=Command-line coach
Comment=Build, learn and run tricky commands: rsync, find and more
Exec=/usr/bin/cscommandcoach
Icon=cscommandcoach
Terminal=false
Categories=Utility;FileTools;
Keywords=rsync;find;command;terminal;learn;backup;
StartupWMClass=csCommandCoach
DESK
  { echo "csCommandCoach $VERSION — Copyright (c) 2026 Cameron Stevens / csTechnologies — https://cstevens.ca"; echo; cat LICENSE; } \
    > "$P/usr/share/doc/cscommandcoach/copyright"
  SIZE=$(du -sk "$P/usr" | cut -f1)
  cat > "$P/DEBIAN/control" <<CTRL
Package: cscommandcoach
Version: $VERSION
Section: utils
Priority: optional
Architecture: amd64
Maintainer: Cameron Stevens <camerons@live.ca>
Installed-Size: $SIZE
Depends: libgtk-3-0t64 | libgtk-3-0, libwebkit2gtk-4.1-0
Recommends: rsync
Homepage: https://cstevens.ca
Description: build, learn and run tricky command-line tools
 csCommandCoach builds command lines for rsync, find and other tools people
 find tricky, explains every option in plain language, warns about risky
 combinations, and can run the command with a dry run first.
 .
 It opens in its own window (GTK and WebKitGTK); no web browser is needed.
CTRL
  dpkg-deb --build --root-owner-group "$P" "dist/cscommandcoach_${VERSION}_amd64.deb" >/dev/null
  rm -rf dist/deb
  ls -lh "dist/cscommandcoach_${VERSION}_amd64.deb"
}

case "${1:-window}" in
  window) window ;;
  deb) deb ;;
  native)
    echo "csCommandCoach $VERSION — native (Wails) build"
    cd native
    grep -q wailsapp go.mod || go get github.com/wailsapp/wails/v2@v2.10.2
    go mod tidy
    # webkit2_41: Kubuntu/Ubuntu 24.04+ ship WebKitGTK 4.1, not 4.0.
    go build -trimpath -tags desktop,production,webkit2_41 -ldflags "-s -w" -o ../dist/cscommandcoach-native .
    ls -lh ../dist/cscommandcoach-native
    ;;
  native-windows)
    # Wails on Windows uses WebView2 through plain Go (no cgo), so it cross-compiles from Linux.
    echo "csCommandCoach $VERSION — native (Wails) build for Windows"
    cd native
    grep -q wailsapp go.mod || go get github.com/wailsapp/wails/v2@v2.10.2
    go mod tidy
    cp ../rsrc_windows_amd64.syso ./rsrc_windows_amd64.syso   # icon + version info
    GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -tags desktop,production \
      -ldflags "-s -w -H windowsgui" -o ../dist/cscommandcoach-native.exe .
    rm -f rsrc_windows_amd64.syso
    ls -lh ../dist/cscommandcoach-native.exe
    ;;
  test) go vet ./... && go test ./core/ -v ;;
  *) echo "usage: $0 [window|deb|native|native-windows|test]"; exit 1 ;;
esac
