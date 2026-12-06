// csTechnologies brand: the Ready Prompt mark with the Three Sisters skyline.
// The skyline is the same traced outline used in the Fernie wallpaper series.
const SISTERS = [0.000,0.032,0.075,0.104,0.148,0.193,0.224,0.271,0.307,0.331,0.342,0.363,0.374,0.396,0.423,0.450,0.472,0.514,0.545,0.559,0.652,0.676,0.717,0.742,0.761,0.802,0.831,0.850,0.873,0.929,0.943,0.987,1.000,0.997,0.917,0.813,0.780,0.711,0.633,0.625,0.500,0.447,0.440,0.467,0.529,0.653,0.682,0.709,0.733,0.742,0.753,0.758,0.786,0.791,0.788,0.780,0.776,0.769,0.769,0.752,0.702,0.600,0.593,0.644,0.669,0.683,0.687,0.687,0.686,0.681,0.668,0.659,0.645,0.637,0.637,0.684,0.721,0.738,0.760,0.802];

// mark(size) returns the >cs_ logo as HTML (same proportions as the wallpapers).
function mark(size, o = {}) {
  const ink = o.ink || "#12232E", accent = o.accent || "#E07A2E", text = o.text || "#F5F6F4",
        peaks = o.peaks || "#2A4D5E", snow = o.snow || "#B9D3DC";
  const n = SISTERS.length;
  const ln = "M " + SISTERS.map((v, i) => ((i / (n - 1)) * 212 - 2).toFixed(1) + " " + (198 - v * 58).toFixed(1)).join(" L ");
  const b = Math.max(2, Math.round(size * 6 / 220)), rad = Math.round(size * 50 / 220);
  const fs = (size * 70 / 220).toFixed(1), top = Math.round(size * 46 / 220);
  return `<div class="mark" style="width:${size}px;height:${size}px;border:${b}px solid ${accent};border-radius:${rad}px;background:${ink}">` +
    `<svg viewBox="0 0 208 208" aria-hidden="true"><path d="${ln} L 210 210 L -2 210 Z" fill="${peaks}"/><path d="${ln}" fill="none" stroke="${snow}" stroke-width="2.5" stroke-linejoin="round"/></svg>` +
    `<div class="prompt" style="top:${top}px;font-size:${fs}px;color:${text}"><span style="color:${accent}">&gt;</span>cs<span style="color:${accent}">_</span></div></div>`;
}

// skyline() returns the Three Sisters outline as a wide SVG for backgrounds.
function skyline(fill = "#1C3646", stroke = "#B9D3DC") {
  const n = SISTERS.length;
  const ln = "M " + SISTERS.map((v, i) => ((i / (n - 1)) * 1000).toFixed(1) + " " + (280 - v * 200).toFixed(1)).join(" L ");
  return `<svg class="skyline" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true"><path d="${ln} L 1000 300 L 0 300 Z" fill="${fill}"/><path d="${ln}" fill="none" stroke="${stroke}" stroke-width="1.5" opacity="0.55" vector-effect="non-scaling-stroke"/></svg>`;
}
