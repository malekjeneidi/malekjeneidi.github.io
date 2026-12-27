"""Writes the shared head, menu and footer into every page, so they stay the same. Page bodies live in pages/*.html."""
from pathlib import Path
import re
W = Path(__file__).parent; ROOT = W.parent.parent; URL = "https://malekjeneidi.github.io/first-pass/"
ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23ffd21f'/%3E%3Ccircle cx='16' cy='16' r='10' fill='%2314110a'/%3E%3Crect x='17' y='11' width='5' height='5' fill='%23ff4f3a'/%3E%3C/svg%3E"
MENU = [("index", "Story"), ("make", "How chips are made"), ("eye", "The AI inspector"), ("run", "Run the line"), ("lab", "Train an alarm"), ("dashboard", "Dashboard"), ("methods", "Methods")]
PAGES = {
    "index": ("First Pass: teaching AI to catch broken chips, by Malek Jeneidi", "AI runs on chips, and some come out broken. AI inspectors, control charts and a cost rule, tested on real chip factory data. An industrial engineering project by Malek Jeneidi.", ["page.css"], ["data.js", "sensors.js", "eye.js", "story.js", "page.js"], "#why", "Skip the 3D story"),
    "make": ("How an AI chip is made | First Pass", "From sand to data center in 3D: silicon, EUV lithography, layers, testing, and why one bad step can cost half a billion dollars.", ["page.css", "make.css"], ["eye.js", "make.js", "make-page.js"], "#math", "Skip the 3D story"),
    "eye": ("The AI inspector | First Pass", "Draw a defect on a wafer and an AI names it live. Trained on real wafers and tested on production lots it had never seen.", ["page.css", "eye.css"], ["eye.js", "inspector.js"], "#draw", "Skip to the wafer"),
    "run": ("Run the line | First Pass", "You run a chip factory for four real weeks. Ship everything, trust the alarm or check every unit, then see how your plan ranks against all 81.", ["page.css", "run.css"], ["data.js", "run.js"], "#choose", "Skip to the decision"),
    "lab": ("Train an alarm | First Pass", "Train a failure alarm in your browser on real factory data, then test it the usual way and on units that came later.", ["page.css", "lab.css"], ["readings.js", "data.js", "lab.js"], "#lab", "Skip to the lab"),
    "dashboard": ("Dashboard | First Pass", "Replay 1,567 real units, set the inspection level and see what gets caught, what it costs and which sensors drift.", ["page.css", "dashboard.css"], ["data.js", "sensors.js", "dashboard.js"], "#replay", "Skip to the replay"),
    "methods": ("Methods and limits | First Pass", "What was done, what was decided in advance, and what this study can't show.", ["page.css", "dashboard.css"], [], "main", "Skip to the text"),
}
for name, (title, text, css, js, skip, skip_text) in PAGES.items():
    f = W / "pages" / f"{name}.html"
    if not f.exists(): continue
    if name == "methods": skip = "#text"
    menu = "".join(f'<a href="{n}.html"{" aria-current=page" if n == name else ""}>{t}</a>' for n, t in MENU)
    (ROOT / f"{name}.html").write_text(f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>
<meta name="description" content="{text}">
<meta name="theme-color" content="#0c0b09">
<link rel="canonical" href="{URL}{name}.html">
<meta property="og:type" content="website"><meta property="og:site_name" content="Malek Jeneidi"><meta property="og:url" content="{URL}{name}.html">
<meta property="og:title" content="{title}"><meta property="og:description" content="{text}">
<meta property="og:image" content="{URL}preview.jpg"><meta property="og:image:alt" content="A silicon wafer of 1,567 tiles in a yellow-lit chip factory, with failed units in red">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{ICON}">
<link rel="preload" href="fonts/saira.woff2" as="font" type="font/woff2" crossorigin>
{"".join(f'<link rel="stylesheet" href="{c}">' for c in css)}
<script>document.documentElement.className='js'</script>
{"".join(f'<script defer src="{j}"></script>' for j in js)}
</head><body class="{name}">
<a class="skip" href="{skip}">{skip_text}</a>
<nav class="top" aria-label="First Pass"><a class="logo" href="index.html">First Pass</a><div>{menu}</div><a class="home" href="../index.html">Malek Jeneidi</a></nav>
{f.read_text().strip()}
<div id="tip" hidden></div>
</body></html>
""")
    print("wrote", name)
