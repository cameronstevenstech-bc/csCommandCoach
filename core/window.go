package core

// Window sizing for the native build (agreed 18 Dec 2026): open at Cameron's
// "logical" size when the screen has room, shrink to fit when it doesn't, and
// fill small screens such as the Steam Deck (1280 x 800) and 1366 x 768 laptops.
const (
	PreferredWidth  = 1200
	PreferredHeight = 1010
	MinWidth        = 1000
	MinHeight       = 640
	smallScreenW    = 1366 // at or below this width, or
	smallScreenH    = 800  // at or below this height, the window is maximised
	marginW         = 80   // room left around the window
	marginH         = 110  // room for a taskbar or panel and the title bar
)

// WindowPlan is how the native window should open on a screen of the given
// logical size (Wails' Screen.Size).
type WindowPlan struct {
	Width, Height       int
	MinWidth, MinHeight int
	Maximise            bool
}

func PlanWindow(screenW, screenH int) WindowPlan {
	p := WindowPlan{Width: PreferredWidth, Height: PreferredHeight, MinWidth: MinWidth, MinHeight: MinHeight}
	if screenW <= 0 || screenH <= 0 { // unknown screen: keep the preferred size
		return p
	}
	// never demand more than the screen can give
	p.MinWidth = minInt(MinWidth, screenW-marginW/2)
	p.MinHeight = minInt(MinHeight, screenH-marginH)
	if p.MinWidth < 440 {
		p.MinWidth = 440
	}
	if p.MinHeight < 480 {
		p.MinHeight = 480
	}
	if screenW <= smallScreenW || screenH <= smallScreenH {
		p.Maximise = true
	}
	p.Width = maxInt(p.MinWidth, minInt(PreferredWidth, screenW-marginW))
	p.Height = maxInt(p.MinHeight, minInt(PreferredHeight, screenH-marginH))
	return p
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}
func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
