# Budgetr

A simple budget and expense tracker for your phone. It's a web app you add to your iPhone's
Home Screen, where it runs full-screen like a normal app. All data stays on the device.

**Features**

- Add expenses and income (amount, category, note, date)
- Categories with a monthly amount each, showing what's left and what's over
- Pick each category's color (18 presets or any hex color) and icon (emoji)
- Repeating transactions (paycheck, rent, subscriptions): weekly, every 2 weeks, monthly or yearly.
  Budgetr adds each one on its date.
- Overview: what's left to spend, a spending donut chart, and "allocated but not used" vs. overspent
- A marker on each budget bar showing how far through the month you are, so you can see if you're
  spending faster than planned
- Plan view: income vs. money allocated to categories
- Light and dark mode, works offline, backup export/import with a reminder every 2 weeks

## Preview on your Mac

No install needed. From this folder:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000> in **Safari** and choose **Develop → Enter Responsive Design Mode**
(⌃⌘R), then pick an iPhone. If there's no Develop menu, turn it on in
Safari → Settings → Advanced → "Show features for web developers".

### On your actual phone (same Wi-Fi)

Start the server with `python3 -m http.server 8000 --bind 0.0.0.0`, find your Mac's address with
`ipconfig getifaddr en0`, and open `http://<that address>:8000` in Safari on your iPhone.
This is good for trying it out. Data saved this way is separate from the installed app, and
offline mode needs https (below).

## Install on your iPhone

The app needs to be hosted at an https address. GitHub Pages does this for free from this repo:

1. Push to GitHub, then on github.com open the repo's **Settings → Pages**.
2. Under "Build and deployment", set Source to **Deploy from a branch**, branch **main**, folder **/ (root)**.
3. After a minute it's live at `https://<your-username>.github.io/budget-app/`.
4. Open that address in **Safari** on your iPhone, tap **Share → Add to Home Screen**.

Updates: push to main, then close and reopen the app (sometimes twice) to get the new version.
You don't need to re-add it, and your data is kept.

**Your data** lives only on the phone, inside the installed app. It is not part of the code, so
updating the app doesn't touch it. It is lost if you delete the Home Screen app or the address
changes (for example, renaming the repo). Use Settings (gear icon) → **Export backup** → Save to
Files now and then; the app reminds you after 2 weeks. Web apps can't save to Files on their own.

When the saved data format changes, `normalize()` in `js/store.js` upgrades old data (and old
backups) on load. Keep it that way so updates never lose anything; the tests cover it.

## Code

No build step and no dependencies: plain HTML, CSS and JavaScript modules.

| Path | What it is |
|---|---|
| `index.html` | Page shell: header, tab bar |
| `css/styles.css` | All styling, light/dark colors |
| `js/logic.js` | Pure logic: dates, money, repeating schedules, monthly summaries |
| `js/store.js` | Saving/loading (localStorage), backup validation |
| `js/app.js` | The screens, forms and chart |
| `js/theme.js` | Category color presets and icon choices |
| `sw.js` | Service worker for offline use |
| `manifest.webmanifest`, `icons/` | Home Screen app name and icon (`python3 tools/make_icons.py` redraws the icon) |

Tests for the logic: `./tests/run.sh` (uses macOS's built-in JavaScript engine).
