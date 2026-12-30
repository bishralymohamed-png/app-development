# Athlete 360 — personal workout log

A website that runs entirely in your browser. No account and no server; it works offline after the first visit.

## Use it
- **Quickest:** double-click `index.html`. Everything works, except "Install as app" (that needs a web address).
- **As a phone app:** put this folder on any free static host, e.g. drag the folder onto https://app.netlify.com/drop, then open the link on your phone.
  - iPhone (Safari): Share → Add to Home Screen
  - Android (Chrome): menu → Install app
  - Desktop Chrome/Edge: install icon in the address bar

## What's inside
- First-time setup that starts you from the beginning: your name and units, where you train, then your plan
- Day-by-day plan (Day 1, Day 2, …): each finished day gets a check mark, and the next day stays locked until every set of the current day is ticked. Settings → Start over from Day 1 resets the check marks (history is kept)
- Places: take a photo of the equipment in each room. With an API key the app recognises the equipment and ticks it; without one you tick it yourself. Workouts swap exercises for ones you can do there
- Save a place's position, and "Find where I am" (or opening the app there) switches to that place. Location needs the app on a web address (https), not opened as a file
- Your own routines (5 starter ones you can edit or delete) and empty "log as you go" workouts
- Set logging with previous-session values, weight suggestions, auto rest timer, screen kept awake
- Personal records, history calendar, strength (est. 1RM), weekly volume, sets per muscle, bodyweight
- 54-exercise library with muscle diagrams, plus your own custom exercises
- Optional AI coach: paste an Anthropic API key (Settings → AI Coach). It is stored only in this browser.

## Your data
Saved in this browser's storage on this device. Use Settings → Export backup regularly; Import restores it (also onto another device). Data from the old 12-week version is carried over automatically on the same browser.
