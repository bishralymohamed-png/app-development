# Athlete 360

A personal workout log that runs in the browser. It works offline and can be installed as an app.

- `web/`: the app. Open `web/index.html`, or host the folder (GitHub Pages, Netlify). Usage notes are in `web/README.md`.
- `src/places.js` (places, equipment photos, day-by-day plan, setup) + `src/personal.js` (everything else) + `src/build_personal.py`: the source. Run `python3 src/build_personal.py` to rebuild `web/index.html`.
- `original.html`: the original upload. The build reuses its styles, exercise library and charts.
- `app/` + `src/additions.js` + `src/build.py`: the earlier claude.ai artifact version (`python3 src/build.py`).
