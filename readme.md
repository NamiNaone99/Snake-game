## Snake — mobile-friendly web game

A lightweight, classic Snake game built with HTML, CSS, and JavaScript. Includes mobile touch controls (on-screen arrows and swipe gestures), a lobby for local-network co-op, and is ready to deploy as a static site on Vercel.

### Features
- Responsive canvas that scales to phones and tablets
- Touch arrows, keyboard controls, and swipe gestures
- Pause/resume and quick restart
- Score + best score saved locally
- Host or join a co-op room over your local network/hotspot

### Run locally
Single-player still works with any static server:
```bash
cd /path/to/Snake-game
python -m http.server 4173
# open http://localhost:4173 in your browser
```

For co-op, use the built-in Node server (serves static files and a lightweight WebSocket lobby):
```bash
npm install
npm run dev
# defaults to http://localhost:3000 (or 0.0.0.0:3000 when using npm start)
```

### Play co-op over your hotspot (Termux friendly)
Host phone (Termux):
1) `pkg install nodejs` (if needed)  
2) `git clone https://github.com/NamiNaone99/Snake-game.git && cd Snake-game`  
3) `npm install` (first time only)  
4) `HOST=0.0.0.0 PORT=3000 node server.js`

Guest phone:
1) Connect to the host phone's hotspot  
2) Open the host's IP (common defaults: `192.168.43.1:3000` or `192.168.1.1:3000`) in the browser  

In the lobby:
- Enter a room code (or tap **Random**) and the host IP:PORT if it differs.  
- Host taps **Host room**; Guest taps **Join room** with the same code.  
- When status says "ready", start the game. Player 1 (host) is green; Player 2 (guest) is blue.  
- Restart/Pause requests from the guest are forwarded to the host.

### Deploy to Vercel
This repo already includes a `vercel.json` that serves the static `index.html`.
1. Create a new Vercel project and import this repository.
2. Framework preset: **Other** (static).
3. Build command: _none_ (leave empty). Output directory: `.` (root).
4. Deploy — the site will be available at your Vercel domain.
