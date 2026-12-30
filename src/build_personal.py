#!/usr/bin/env python3
"""Builds web/index.html: the personal, standalone browser app.
Reuses the original's styles, exercise library, diagrams and charts; the app logic is src/personal.js."""
import pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
orig = (root / "original.html").read_text(encoding="utf-8")
lines = orig.split("\n")
app = (root / "src" / "places.js").read_text(encoding="utf-8") + "\n" + (root / "src" / "personal.js").read_text(encoding="utf-8")


def between(start_pat, end_pat, include_end=False):
    s = next(i for i, l in enumerate(lines) if re.search(start_pat, l))
    e = next(i for i in range(s + 1, len(lines)) if re.search(end_pat, lines[i]))
    return "\n".join(lines[s:e + 1 if include_end else e])


css_small = re.search(r"<style>(.*?)</style>", orig, re.S).group(1)
css_main = between(r"^<style>$", r"^</style>$")[len("<style>"):]
utils = between(r"^/\* =+ utilities", r"^/\* =+ icons")
icons = between(r"^const IC=\{", r"^const ico=")
anat = between(r"^/\* =+ muscles & anatomy", r"^/\* =+ exercise library")
anat = "\n".join(l for l in anat.split("\n") if not l.startswith("const ROUTES"))
lib = between(r"^/\* =+ exercise library", r"^/\* =+ program definitions")
workouts = between(r"^const X=", r"^const PLANS=")
charts = between(r"^/\* =+ charts", r"^/\* =+ audio, rest timer")
beep = next(l for l in lines if l.startswith("function beep()"))
beep = "let audioCtx=null;\n" + beep

extra_css = r"""
/* personal app additions */
.grid.home{grid-template-columns:repeat(12,minmax(0,1fr))}
.c8{grid-column:span 8}
@media (max-width:1100px){.grid.home>.c8,.grid.home>.c4{grid-column:span 12}}
.big{font:700 3.4rem/1 var(--display)}.big small{font-size:1.4rem;color:var(--muted)}
.rgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;margin-top:10px}
.rbtn{display:flex;flex-direction:column;gap:2px;text-align:left;padding:14px;border-radius:12px;border:1px solid var(--line);background:var(--surface2);color:var(--fg);cursor:pointer;min-height:72px;font:inherit}
.rbtn b{font:700 1.25rem/1.1 var(--display);letter-spacing:.02em}.rbtn span{font-size:.8rem;color:var(--muted)}
.rbtn:hover,.rbtn:focus-visible{border-color:var(--accent)}
.rbtn.empty{border-style:dashed;background:transparent}
.heat{display:flex;gap:3px;overflow-x:auto}.hcol{display:flex;flex-direction:column;gap:3px;flex:1;min-width:10px}
.hd{display:block;aspect-ratio:1;border-radius:3px;background:var(--surface2);min-width:10px}
.hd.on{background:var(--accent)}.hd.today{outline:1px solid var(--fg)}.hd.fut{opacity:.25}
.srow{display:grid;grid-template-columns:26px minmax(0,1.1fr) minmax(0,1fr) minmax(0,1fr) 44px;gap:6px;align-items:center;margin-top:6px}
.srow.one{grid-template-columns:26px minmax(0,1.1fr) minmax(0,2fr) 44px}
.srow.head{font-size:.68rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-top:12px}
.srow.head span:last-child{text-align:center}
.srow .sn{font-weight:700;text-align:center;color:var(--muted)}
.srow .prev{background:none;border:1px dashed var(--line);border-radius:8px;color:var(--muted);font:inherit;font-size:.8rem;padding:8px 4px;min-height:40px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.srow .prev:disabled{cursor:default;border-color:transparent}
.srow input[type=number]{min-height:40px;text-align:center}
.srow input.done{width:30px;height:30px;justify-self:center;accent-color:var(--accent)}
.srow.fin input[type=number]{border-color:var(--accent-line);background:var(--accent-soft)}
.scard{margin-bottom:14px}.btn.ic{min-width:36px;padding-inline:0;justify-content:center}
.exnote{margin-top:10px;min-height:44px;width:100%}
.titlein{font:700 1.7rem/1.1 var(--display);letter-spacing:.02em;text-transform:uppercase;background:transparent;border:0;border-bottom:1px dashed var(--line);border-radius:0;padding:2px 0;width:100%;color:var(--fg)}
.btn.wide{width:100%;justify-content:center;margin-top:4px}
.chip select{background:transparent;border:0;color:inherit;font:inherit;padding:0 0 0 4px;min-height:0;width:auto}
.pick{max-width:560px}.plist{max-height:min(52vh,460px);overflow-y:auto;display:flex;flex-direction:column;gap:4px}
.pitem{display:flex;justify-content:space-between;align-items:center;gap:8px;text-align:left;padding:11px 12px;border:1px solid var(--line);border-radius:10px;background:var(--surface2);color:var(--fg);cursor:pointer;font:inherit}
.pitem:hover,.pitem:focus-visible{border-color:var(--accent)}
.ritem{border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--surface)}
.rfields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:8px}
.rfields label{display:flex;flex-direction:column;gap:4px;font-size:.72rem;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
.hx{padding:8px 0;border-top:1px solid var(--line)}.hx:first-child{border-top:0}
.grid.hist{grid-template-columns:minmax(0,320px) minmax(0,1fr);align-items:start}
@media (max-width:800px){.grid.hist{grid-template-columns:minmax(0,1fr)}}
.mcal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;text-align:center}
.mday{padding:7px 0;border-radius:8px;font-size:.85rem;background:var(--surface2)}
.mday.on{background:var(--accent);color:var(--accent-ink);font-weight:700}.mday.today{outline:1px solid var(--fg)}
.hhead{display:flex;gap:10px;align-items:center;justify-content:space-between;width:100%;background:none;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:0}
.hhead>div{flex:1;min-width:0}
.mbar{display:grid;grid-template-columns:110px minmax(0,1fr) 40px;gap:10px;align-items:center;margin:6px 0;font-size:.88rem}.mbar b{text-align:right}
.tbl{width:100%;border-collapse:collapse;font-size:.9rem}.tbl th,.tbl td{padding:8px 6px;border-bottom:1px solid var(--line);text-align:left}
.tbl .n{text-align:right;white-space:nowrap}.tbl th{font-size:.72rem;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}
.scroll{overflow-x:auto}
.chip .x{background:none;border:0;color:var(--muted);cursor:pointer;font-size:1rem;padding:0 0 0 4px}
.chat{display:flex;flex-direction:column;min-height:min(70vh,640px)}.chat .msgs{flex:1}
.msg.err{border-color:var(--bad);color:var(--bad)}
.resume{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:60;display:flex;align-items:center;gap:12px;padding:8px 8px 8px 16px;border-radius:999px;border:1px solid var(--accent);background:var(--surface);color:var(--fg);box-shadow:var(--shadow);cursor:pointer;font:inherit;max-width:calc(100vw - 24px)}
.resume .rn{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:40vw}.resume .rmini{color:var(--accent)}.resume .rmini:empty{display:none}
.resume .dot{width:10px;height:10px;border-radius:50%;background:var(--accent);animation:pulse 1.4s infinite}
@keyframes pulse{50%{opacity:.3}}
.locbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:-4px 0 14px}.locbar .lbl{display:flex;align-items:center;gap:4px;margin:0}.locbar select{width:auto;min-width:170px;min-height:36px}
.locbar svg,.btn svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;vertical-align:-3px}
.today{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin-top:10px}.big2{font:700 2.8rem/1 var(--display);letter-spacing:.02em}
.btn.lg{padding:14px 24px;font-size:1.05rem;min-height:50px}.btn.dis{opacity:.5;pointer-events:none}
.days{display:flex;flex-direction:column;gap:6px}.wk{display:grid;grid-template-columns:28px minmax(0,1fr);gap:6px;align-items:center}.wl{font-size:.68rem;color:var(--muted);letter-spacing:.06em}
.wd{display:grid;gap:6px}
.day{position:relative;height:44px;border-radius:10px;border:1px solid var(--line);background:var(--surface2);color:var(--fg);font:700 1rem var(--display);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
.day.done{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}.day .ck{font-size:1.35rem;line-height:1;font-family:system-ui,sans-serif}
.day.cur{border:2px solid var(--accent);box-shadow:0 0 0 3px var(--accent-soft);color:var(--accent)}
.day.lock{opacity:.5;cursor:not-allowed}.day .lk{position:absolute;top:4px;right:4px;width:11px;height:11px;fill:none;stroke:currentColor;stroke-width:2.2}
.dayok{display:flex;gap:14px;align-items:center}.bigck{display:grid;place-items:center;width:52px;height:52px;border-radius:50%;background:var(--accent);color:var(--accent-ink);font-size:1.8rem;flex:none}
.pstrip{display:flex;gap:8px;overflow-x:auto;margin-top:8px}.pstrip .ph{position:relative;flex:none}.pstrip img{width:96px;height:96px;object-fit:cover;border-radius:10px;border:1px solid var(--line);display:block}
.pstrip .x{position:absolute;top:3px;right:3px;background:rgba(0,0,0,.65);color:#fff;border:0;border-radius:50%;width:26px;height:26px;cursor:pointer;font-size:1rem;line-height:1}
.spin{display:inline-block;width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:sp .8s linear infinite;vertical-align:-2px}@keyframes sp{to{transform:rotate(360deg)}}
.mday{position:relative}.mday .ck{position:absolute;top:-5px;right:-3px;font-style:normal;font-size:.65rem;width:15px;height:15px;line-height:15px;border-radius:50%;background:var(--fg);color:var(--bg);font-weight:700}
.onb-wrap{max-width:760px;margin:0 auto}.steps{display:flex;gap:6px;margin-bottom:18px}.steps i{flex:1;height:4px;border-radius:2px;background:var(--line)}.steps i.on{background:var(--accent)}
body.onb #nav,body.onb #tabs,body.onb .topbar .menu-btn,body.onb .topbar a{visibility:hidden}body.onb #tabs{display:none}
.lcard .tiny{display:block;margin-top:4px}
#tabs{display:none}
@media (max-width:900px){
  #tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));position:fixed;left:0;right:0;bottom:0;z-index:45;background:var(--surface);border-top:1px solid var(--line);padding:4px 4px max(4px,env(safe-area-inset-bottom,0px))}
  #tabs a{display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 0;color:var(--muted);text-decoration:none;font-size:.68rem}
  #tabs a svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #tabs a[aria-current=page]{color:var(--accent)}
  main{padding-bottom:110px}
  .resume{bottom:calc(74px + env(safe-area-inset-bottom,0px))}
}
@media (max-width:560px){.srow{grid-template-columns:22px minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) 38px;gap:4px}.srow.one{grid-template-columns:22px minmax(0,1fr) minmax(0,1.6fr) 38px}.srow .prev{font-size:.72rem}.mbar{grid-template-columns:86px minmax(0,1fr) 34px}}
"""

shell = """<div class="app">
  <aside class="rail" id="rail" aria-label="Main navigation">
    <div class="brand"><b>ATHLETE <i>360</i></b><span>Personal training log</span></div>
    <nav class="nav" id="nav"></nav>
    <div class="rail-foot"><button class="btn sm pri" data-act="install" id="installBtn" hidden>Install app</button><div class="tiny muted">Saved on this device.</div></div>
  </aside>
  <div style="min-width:0">
    <div class="topbar">
      <button class="btn sm menu-btn" data-act="menu" aria-label="Open menu" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>Menu</button>
      <div class="brand"><b>ATHLETE <i>360</i></b></div>
      <a class="btn sm" href="#settings" aria-label="Settings">Settings</a>
    </div>
    <main id="main" tabindex="-1"></main>
  </div>
</div>
<nav id="tabs" aria-label="Quick navigation"></nav>
<div id="resumeHost"></div><div id="scrimHost"></div><div id="sessionHost"></div><div id="modalHost"></div><div id="restHost"></div><div id="toastHost"></div>"""

fonts = re.search(r'(<link rel="preconnect".*?display=swap">)', orig, re.S).group(1)

html = f"""<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Athlete 360</title>
<meta name="description" content="Personal workout log: your own routines, set logging with rest timer, history, progress charts and an optional AI coach. Works offline.">
<meta name="theme-color" content="#0a0b0a">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Athlete 360">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="icon-180.png">
{fonts}
<style>{css_small}</style>
<style>{css_main}
{extra_css}</style>
</head><body>
{shell}
<script>
'use strict';
{utils}
{icons}
{anat}
{lib}
{workouts}
{charts}
{beep}
{app}
</script>
</body></html>
"""
out = root / "web" / "index.html"
out.parent.mkdir(exist_ok=True)
out.write_text(html, encoding="utf-8")
print("wrote", out, len(html), "bytes")
