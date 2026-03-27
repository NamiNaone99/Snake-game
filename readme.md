## Snake — mobile-friendly web game

A lightweight, classic Snake game built with HTML, CSS, and JavaScript. Includes mobile touch controls (on-screen arrows and swipe gestures) and is ready to deploy as a static site on Vercel.

### Features
- Responsive canvas that scales to phones and tablets
- Touch arrows, keyboard controls, and swipe gestures
- Pause/resume and quick restart
- Score + best score saved locally

### Run locally
No build step required.
```bash
cd /path/to/Snake-game
python -m http.server 4173
# open http://localhost:4173 in your browser
```

### Deploy to Vercel
This repo already includes a `vercel.json` that serves the static `index.html`.
1. Create a new Vercel project and import this repository.
2. Framework preset: **Other** (static).
3. Build command: _none_ (leave empty). Output directory: `.` (root).
4. Deploy — the site will be available at your Vercel domain.
