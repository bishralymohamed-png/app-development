#!/usr/bin/env python3
"""Builds app/index.html from original.html + src/additions.js."""
import pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
src = (root / "original.html").read_text(encoding="utf-8")
add = (root / "src" / "additions.js").read_text(encoding="utf-8")


def sub(old, new, count=1):
    global src
    n = src.count(old)
    if n != count:
        sys.exit(f"expected {count} match(es), found {n}: {old[:90]!r}")
    src = src.replace(old, new)


def rsub(pattern, new):
    global src
    src, n = re.subn(pattern, lambda m: new, src, count=1, flags=re.S)
    if n != 1:
        sys.exit(f"regex did not match: {pattern[:90]!r}")


# ---- proper <head>: title/meta/manifest/app icons in head, body starts before the app ----
sub("<!doctype html><html><head><meta charset=utf8>", '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">')
sub("img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style></head><body>\n",
    "img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style>\n")
rsub(r'<meta name="claude:search" content="[^"]*">',
     '<meta name="claude:search" content="ATHLETE 360 is a 12-week strength, muscle-building and sprint/jump training app. '
     'Follow push/pull/legs or full-body plans, log sets with a rest timer, track progress charts, nutrition, recovery check-ins '
     'and athletic tests, and ask an AI coach that reads your logs. Dark athletic look with electric green accents; '
     'installable like a gym log or workout tracker app.">\n'
     '<meta name="theme-color" content="#0a0b0a">\n'
     '<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes">\n'
     '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Athlete 360">\n'
     '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.svg" type="image/svg+xml">'
     '<link rel="apple-touch-icon" href="icon-180.png">\n'
     '<script type="application/json" id="claude-artifacts-manifest">{"permissions":["notifications"]}</script>')
sub('<div class="app">\n', '</head><body>\n<div class="app">\n')

# ---- rail: install button ----
sub('<button class="btn sm" data-act="theme" id="themeBtn">Theme</button>',
    '<button class="btn sm pri" data-act="install" id="installBtn" hidden>Install app</button>'
    '<button class="btn sm" data-act="theme" id="themeBtn">Theme</button>')
sub('aria-label="Open training assistant">Assistant</button>', 'aria-label="Open AI coach">Coach</button>')

# ---- storage: timestamp + cloud queue; status note ----
sub("function save(){ try{localStorage.setItem(KEY,JSON.stringify(ST)); }catch(e){ if(storeOk){storeOk=false; updateStoreNote();} } }",
    "function save(){ ST.updatedAt=Date.now(); try{localStorage.setItem(KEY,JSON.stringify(ST)); }catch(e){ if(storeOk){storeOk=false; updateStoreNote();} } cloudQueue(); }")
rsub(r"function updateStoreNote\(\)\{.*?\n",
     "function storeText(){return CLOUD.status==='synced'?'Synced to your Claude account. It follows you to any device where you open this app.':"
     "CLOUD.status==='syncing'?'Syncing with your Claude account…':CLOUD.status==='error'?'Sync paused. Your data is safe in this browser and will sync when the connection is back.':"
     "storeOk?'Saved on this device. Export a backup in Settings now and then.':'Browser storage is blocked here. Your data lasts until you close this page. Export a backup in Settings.'}\n"
     "function updateStoreNote(){const el=$('#storeNote'); if(el) el.textContent=storeText(); const d=$('#dataNote'); if(d) d.textContent=storeText()}\n")
# loadState reuses normalizeState
rsub(r"  const d=defaults\(\);\n  if\(s&&typeof s==='object'\)\{.*?return d;\n\}",
     "  return normalizeState(s);\n}")

# ---- replace old saveFile, assistant drawer + ask with new versions ----
rsub(r"async function saveFile\(filename,data\)\{.*?\n\}\n", "")
rsub(r"function renderDrawer\(\)\{.*?\nfunction ask\(q\)\{[^\n]*\n", "")

# ---- settings page: data panel text + install panel ----
sub("Data is saved in this browser only, so export a backup now and then, especially before clearing site data.</p>",
    "</p><p class=\"small\" id=\"dataNote\">${esc(storeText())}</p>")
sub("Everything stays in this browser unless you export it.", "Your data stays private to you.")
sub("  h+=`<div style=\"height:16px\"></div>`+panel('Your data'",
    "  h+=`<div style=\"height:16px\"></div>`+installPanel();\n  h+=`<div style=\"height:16px\"></div>`+panel('Your data'")

# ---- events ----
sub("    case'assistClose':VW.drawer=false;renderDrawer();break;",
    "    case'assistClose':VW.drawer=false;if(AI.ctrl)AI.ctrl.abort();renderDrawer();break;\n"
    "    case'assistStop':if(AI.ctrl)AI.ctrl.abort();break;\n"
    "    case'assistClear':ST.assist=[];save();renderDrawer();break;\n"
    "    case'install':doInstall();break;")
sub("function notify(msg){toast(msg);try{",
    "function notify(msg){toast(msg);if(desktopNotify(msg))return;try{")
sub("async function askNotifyPerm(){try{",
    "async function askNotifyPerm(){try{if(INST.state==='app'&&INST.desk.permissions){await INST.desk.permissions.request(['notifications']);return}}catch(e){}try{")

# ---- new modules go right before the router; init kicks off async features ----
sub("/* ========== router & theme ========== */", add.strip() + "\n\n/* ========== router & theme ========== */")
sub("route(false);\nif(ST.active)renderRest();\n</script>",
    "route(false);\nif(ST.active)renderRest();\nrenderInstall();\ncloudInit();aiInit();installInit();\n</script>")

out = root / "app" / "index.html"
out.parent.mkdir(exist_ok=True)
out.write_text(src, encoding="utf-8")
print("wrote", out, len(src), "bytes")
