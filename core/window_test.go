package core

import "testing"

func TestPlanWindow(t *testing.T) {
	cases := []struct {
		w, h int
		want WindowPlan
	}{
		{1920, 1080, WindowPlan{1200, 970, 1000, 640, false}},  // full HD at 100%: as tall as fits
		{2560, 1440, WindowPlan{1200, 1010, 1000, 640, false}}, // room for the full size
		{1536, 864, WindowPlan{1200, 754, 1000, 640, false}},   // full HD at 125%
		{1280, 800, WindowPlan{1200, 690, 1000, 640, true}},    // Steam Deck: fill the screen
		{1280, 720, WindowPlan{1200, 610, 1000, 610, true}},    // smallest in Steam's survey
		{1366, 768, WindowPlan{1200, 658, 1000, 640, true}},    // budget laptops
		{800, 1280, WindowPlan{760, 1010, 760, 640, true}},     // portrait handheld
		{0, 0, WindowPlan{1200, 1010, 1000, 640, false}},       // unknown
	}
	for _, c := range cases {
		if got := PlanWindow(c.w, c.h); got != c.want {
			t.Errorf("%dx%d: got %+v, want %+v", c.w, c.h, got, c.want)
		}
	}
}
