// The pattern helper shared by grep (Linux) and FINDSTR (Windows): building blocks
// that insert the right syntax for the chosen flavour, and a live test that runs the
// pattern on sample lines in the window. It converts each flavour to a JavaScript
// regular expression; the conversions were checked against GNU grep 3.11 and
// Microsoft's findstr reference (see the comments below).
"use strict";

// Flavours: "bre" (plain grep), "ere" (grep -E), "pcre" (grep -P), "fixed" (grep -F),
// "findstr" (FINDSTR /R), "literal" (FINDSTR /L, FIND).
const PAT_FLAVOUR_NAMES = { bre: "basic regex (grep)", ere: "extended regex (grep -E)", pcre: "Perl regex (grep -P)", fixed: "plain text (grep -F)", findstr: "FINDSTR regex", literal: "plain text" };

const POSIX_CLASS = { alpha: "A-Za-z", digit: "0-9", alnum: "A-Za-z0-9", upper: "A-Z", lower: "a-z", space: "\\s", blank: " \\t", punct: "!-\\/:-@\\[-`{-~", xdigit: "0-9A-Fa-f" };
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");

// Copies a [...] bracket expression, turning POSIX [:name:] classes into ranges.
function patBracket(src, i) {
  let j = i + 1, out = "[";
  if (src[j] === "^") { out += "^"; j++; }
  if (src[j] === "]") { out += "\\]"; j++; }
  for (; j < src.length && src[j] !== "]"; j++) {
    const m = src.slice(j).match(/^\[:(\w+):\]/);
    if (m && POSIX_CLASS[m[1]]) { out += POSIX_CLASS[m[1]]; j += m[0].length - 1; continue; }
    out += src[j] === "\\" ? "\\\\" : src[j];
  }
  if (j >= src.length) throw new Error("a [ has no closing ]");
  return [out + "]", j];
}

// Converts one pattern to the source of a JavaScript regular expression.
function patToJS(src, flavour) {
  if (flavour === "fixed" || flavour === "literal") return reEsc(src);
  if (flavour === "pcre") return src;
  let out = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i], n = src[i + 1];
    if (c === "[") { const [b, j] = patBracket(src, i); out += b; i = j; continue; }
    if (c === "\\" && n !== undefined) {
      i++;
      if (n === "<") { out += "\\b(?=\\w)"; continue; }
      if (n === ">") { out += "\\b(?<=\\w)"; continue; }
      if (flavour === "bre" && "+?|(){}".includes(n)) { out += n; continue; } // BRE: \+ \? \| \( \) \{ \} are operators
      if (flavour !== "findstr" && "bBwWsS".includes(n)) { out += "\\" + n; continue; } // GNU extensions
      out += reEsc(n); continue;
    }
    if (flavour === "bre" && "+?|(){}".includes(c)) { out += "\\" + c; continue; } // BRE: plain + ? | ( ) { } are ordinary characters
    if (flavour === "findstr" && "+?|(){}".includes(c)) { out += "\\" + c; continue; } // FINDSTR has no + ? | ( ) { }
    out += c;
  }
  return out;
}

// Builds the matcher for the options grep or FINDSTR would use.
// opts: { flavour, ignoreCase, word, line, invert, anyOf (FINDSTR's space-separated list) }
function patMatcher(pattern, opts) {
  const parts = opts.anyOf ? pattern.split(/ +/).filter(Boolean) : [pattern];
  if (!parts.length) return null;
  let body = parts.map(p => patToJS(p, opts.flavour)).map(s => `(?:${s})`).join("|");
  if (opts.word) body = `(?<![\\w])(?:${body})(?![\\w])`;
  if (opts.begin) body = `^(?:${body})`;
  if (opts.end) body = `(?:${body})$`;
  if (opts.line) body = `^(?:${body})$`;
  return new RegExp(body, "g" + (opts.ignoreCase ? "i" : ""));
}

// The live test: each sample line, whether it would be shown, and what matched.
function patTestHTML(pattern, sample, opts) {
  const lines = (sample || "").split("\n").filter((l, i, a) => l !== "" || i < a.length - 1);
  if (!lines.length || !pattern) return "";
  let re;
  try { re = patMatcher(pattern, opts); } catch (e) {
    return `<p><b>Pattern test:</b> this pattern isn't valid (${escH(e.message.replace(/^Invalid regular expression: /, ""))}). grep would stop with an error.</p>`;
  }
  if (!re) return "";
  let shown = 0;
  const rows = lines.map(l => {
    re.lastIndex = 0;
    const hit = re.test(l), show = opts.invert ? !hit : hit;
    if (show) shown++;
    let html = escH(l);
    if (hit && !opts.invert) {
      re.lastIndex = 0; let last = 0, out = "", m;
      while ((m = re.exec(l)) && m[0] !== undefined) {
        out += escH(l.slice(last, m.index)) + `<mark>${escH(m[0])}</mark>`; last = m.index + m[0].length;
        if (m[0] === "") re.lastIndex++;
      }
      html = out + escH(l.slice(last));
    }
    return `<tr class="${show ? "yes" : "no"}"><td>${show ? "✓" : "·"}</td><td>${html || "&nbsp;"}</td></tr>`;
  }).join("");
  return `<p><b>Pattern test</b> on your sample lines (${PAT_FLAVOUR_NAMES[opts.flavour]}${opts.ignoreCase ? ", any case" : ""}${opts.invert ? ", lines that don't match" : ""}): <b>${shown}</b> of ${lines.length} would be shown.</p><table class="ptest">${rows}</table>`;
}

// Building-block cards for the "Pattern helper" tab. flavourOf(o) gives the current flavour.
// Each inserts the right syntax for that flavour into the pattern field, or explains why it can't.
function patBlocks(group, into, flavourOf) {
  const B = (id, label, what, by) => ({
    id: "pb_" + id, g: group, label, type: "insert", into, risk: "safe", noPad: true,
    flag: o => { const f = flavourOf(o); if (f === "fixed" || f === "literal") return "—"; const t = by[f] !== undefined ? by[f] : by.all; return t === undefined ? "—" : t; },
    what, effect: "Click Insert to add it at the cursor in your pattern. A dash means this pattern type doesn't have it.",
    insText: o => { const f = flavourOf(o); if (f === "fixed" || f === "literal") return null; const t = by[f] !== undefined ? by[f] : by.all; return t === undefined ? null : t; },
    noText: "", show: () => true,
  });
  const blocks = [
    B("any", "Any one character", "Matches any single character. To match a real dot, use \\.", { all: "." }),
    B("star", "Repeat: zero or more", "The thing before it, any number of times, including none. .* means 'anything'.", { all: "*" }),
    B("plus", "Repeat: one or more", "The thing before it, at least once. Plain grep writes \\+, grep -E and -P write +. FINDSTR has no + (write it twice: xx*).", { bre: "\\+", ere: "+", pcre: "+" }),
    B("opt", "Optional (zero or one)", "The thing before it, once or not at all. Plain grep writes \\?, grep -E and -P write ?. FINDSTR has no ?.", { bre: "\\?", ere: "?", pcre: "?" }),
    B("start", "Start of the line", "^ at the start of a pattern means 'only at the beginning of a line'.", { all: "^" }),
    B("end", "End of the line", "$ at the end of a pattern means 'only at the end of a line'.", { all: "$" }),
    B("digit", "A digit", "Any one of 0 to 9.", { all: "[0-9]", pcre: "\\d" }),
    B("letter", "A letter", "Any one letter, A to Z.", { all: "[A-Za-z]" }),
    B("set", "One of these", "Any one of the characters in the brackets. Edit abc to the ones you want.", { all: "[abc]" }),
    B("notset", "None of these", "Any one character except those in the brackets.", { all: "[^abc]" }),
    B("word", "Word edge", "The start or end of a word, so cat doesn't match inside scatter.", { bre: "\\<", ere: "\\<", pcre: "\\b", findstr: "\\<" }),
    B("or", "This OR that", "Either side matches. Plain grep writes \\|, grep -E and -P write |. FINDSTR: separate the words with spaces instead (and don't use /C:).", { bre: "\\|", ere: "|", pcre: "|" }),
    B("group", "Group", "Brackets group things, e.g. to repeat or OR a part. Plain grep writes \\( \\), grep -E and -P write ( ). FINDSTR has no groups.", { bre: "\\(\\)", ere: "()", pcre: "()" }),
  ];
  blocks.forEach(b => { b.noText = "Not available with this pattern type: " + b.what.split(". ").slice(1).join(". "); });
  return blocks;
}

const PAT_HELP = `
  <h2>Patterns: the building blocks</h2>
  <table>
    <tr><td><code>.</code></td><td>any one character</td><td><code>\\.</code> a real dot</td></tr>
    <tr><td><code>*</code></td><td>the thing before, zero or more times</td><td><code>.*</code> anything at all</td></tr>
    <tr><td><code>+</code></td><td>one or more (grep -E/-P; plain grep: <code>\\+</code>; FINDSTR: none)</td><td><code>[0-9]+</code> a number</td></tr>
    <tr><td><code>^</code> <code>$</code></td><td>start / end of the line</td><td><code>^#</code> lines starting with #</td></tr>
    <tr><td><code>[abc]</code> <code>[^abc]</code></td><td>one of / none of these characters</td><td><code>[Ee]rror</code></td></tr>
    <tr><td><code>|</code></td><td>this or that (grep -E/-P; plain grep: <code>\\|</code>)</td><td><code>error|warning</code></td></tr>
  </table>
  <h3>The traps</h3>
  <ul>
    <li><b>Wildcards aren't patterns.</b> In file names (<code>ls *.txt</code>, <code>dir *.txt</code>), <code>*</code> means "anything". In a pattern, <code>*</code> means "repeat the thing before me", and "anything" is <code>.*</code>.</li>
    <li><b>Plain grep vs grep -E.</b> Plain grep uses basic patterns, where <code>+ ? | ( ) { }</code> are ordinary characters unless you put a backslash before them: <code>grep 'ca+t'</code> finds the text "ca+t", while <code>grep -E 'ca+t'</code> finds cat, caat… Checked with GNU grep 3.11.</li>
    <li><b>Quote your pattern</b> in single quotes (Linux), or the shell may change <code>* $ \\</code> before grep sees it.</li>
    <li><b>FINDSTR's patterns are small:</b> only <code>. * ^ $ [ ] \\&lt; \\&gt;</code>. Spaces separate several words (any of them matches) unless you use <code>/C:</code>. Patterns copied from the web often silently fail; PowerShell's <code>Select-String</code> understands full patterns.</li>
  </ul>`;
