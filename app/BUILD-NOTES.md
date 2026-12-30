# ATHLETE 360 — app build

- `app/` is the finished app: an installable web app (PWA) that works offline.
- `original.html` is your upload, untouched.
- `src/additions.js` + `src/build.py` turn the original into `app/index.html` (`python3 src/build.py`).

## Put it on your phone as a real app
1. Host the `app/` folder on any HTTPS static host (GitHub Pages, Netlify Drop, Cloudflare Pages, Vercel). Netlify Drop is easiest: drag the `app` folder onto app.netlify.com/drop.
2. Open the link on your phone.
   - iPhone (Safari): Share → Add to Home Screen.
   - Android (Chrome): menu → Install app (or the "Install app" button in the app's sidebar / Settings).
3. It opens full screen with its own icon and keeps working offline.

When self-hosted, data is saved on that device (export a backup in Settings). The AI coach and account sync need the claude.ai version, where they work automatically. Self-hosted, the coach uses its offline rule-based answers.
