(() => {
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const speedEl = document.getElementById("speed");
  const modeEl = document.getElementById("mode");
  const messageEl = document.getElementById("message");
  const restartBtn = document.getElementById("restart");
  const toggleBtn = document.getElementById("toggle");
  const touchButtons = document.querySelectorAll("[data-dir]");
  const lobbyStatusEl = document.getElementById("lobby-status");
  const roomInput = document.getElementById("room");
  const serverInput = document.getElementById("server");
  const hostBtn = document.getElementById("host-room");
  const joinBtn = document.getElementById("join-room");
  const leaveBtn = document.getElementById("leave-room");
  const randomRoomBtn = document.getElementById("room-random");

  const GRID = 20;
  const INITIAL_LENGTH = 4;
  const BASE_SPEED = 130; // ms per tick, lower is faster

  let cellSize = 18;
  let running = false;
  let paused = false;
  let snake = [];
  let partnerSnake = [];
  let direction = { x: 1, y: 0 };
  let partnerDirection = { x: -1, y: 0 };
  let queuedDirection = { x: 1, y: 0 };
  let partnerQueued = { x: -1, y: 0 };
  let food = { x: 10, y: 10 };
  let score = 0;
  let best = 0;
  let tickId = null;
  let currentSpeed = BASE_SPEED;
  let touchStart = null;
  let mode = "solo"; // 'solo' | 'host' | 'client'
  let roomCode = "";
  let peerReady = false;
  let ws = null;

  const directions = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  const playerColors = {
    p1: { head: "#a3e635", body: "rgba(163, 230, 53, 0.9)" },
    p2: { head: "#38bdf8", body: "rgba(56, 189, 248, 0.85)" },
  };

  const opposite = (a, b) => a.x + b.x === 0 && a.y + b.y === 0;
  const drawRounded = (x, y, w, h, r, color) => {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, radius);
    } else {
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h - radius);
      ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
    }
    ctx.fillStyle = color;
    ctx.fill();
  };

  const randomRoom = () => `snake-${Math.floor(Math.random() * 9000 + 1000)}`;
  const defaultServer = () => window.location.host || "localhost:3000";
  const isCoop = () => mode === "host" || mode === "client";
  const hasPartner = () => isCoop() && peerReady;

  function resizeCanvas() {
    const padding = 32;
    const maxBoard = Math.min(window.innerWidth - padding, 520);
    const maxHeight = window.innerHeight - 260;
    const targetSize = Math.max(240, Math.min(maxBoard, maxHeight));
    const newCell = Math.max(10, Math.floor(targetSize / GRID));
    const visualSize = newCell * GRID;
    const ratio = window.devicePixelRatio || 1;

    canvas.width = visualSize * ratio;
    canvas.height = visualSize * ratio;
    canvas.style.width = `${visualSize}px`;
    canvas.style.height = `${visualSize}px`;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    cellSize = newCell;
    draw();
  }

  function init() {
    best = getBestScore();
    bestEl.textContent = best.toString();
    roomInput.value = randomRoom();
    serverInput.value = defaultServer();
    modeEl.textContent = "Solo";
    lobbyStatusEl.textContent = "Solo mode";
    attachEvents();
    resetGame();
    resizeCanvas();
    draw();
  }

  function getBestScore() {
    try {
      const stored = localStorage.getItem("snake-best");
      return stored ? Number(stored) : 0;
    } catch (e) {
      return 0;
    }
  }

  function setBestScore(value) {
    best = Math.max(best, value);
    bestEl.textContent = best.toString();
    try {
      localStorage.setItem("snake-best", String(best));
    } catch (e) {
      // ignore storage issues
    }
  }

  function resetGame() {
    stop();
    const startX = Math.floor(GRID / 2);
    const startY = Math.floor(GRID / 2);
    snake = Array.from({ length: INITIAL_LENGTH }, (_, i) => ({
      x: startX - i,
      y: startY,
    }));
    direction = { x: 1, y: 0 };
    queuedDirection = { ...direction };
    if (isCoop() && peerReady) {
      partnerSnake = Array.from({ length: INITIAL_LENGTH }, (_, i) => ({
        x: startX + i,
        y: startY,
      }));
      partnerDirection = { x: -1, y: 0 };
      partnerQueued = { ...partnerDirection };
    } else {
      partnerSnake = [];
    }
    score = 0;
    currentSpeed = BASE_SPEED;
    speedEl.textContent = "Normal";
    placeFood();
    updateScore();
    message(isCoop() && mode === "client" ? "Waiting for host..." : "Tap an arrow or use your keyboard to start.", true);
    paused = false;
    toggleBtn.textContent = mode === "client" ? "Ready" : "Start";
    if (mode === "host") {
      syncState();
    }
  }

  function updateScore(delta = 0) {
    score += delta;
    scoreEl.textContent = score.toString();
    if (score > 0 && score % 5 === 0) {
      currentSpeed = Math.max(70, currentSpeed - 5);
      speedEl.textContent = currentSpeed <= 80 ? "Fast" : "Normal";
      if (running) {
        restartLoop();
      }
    }
  }

  function placeFood() {
    const openSpaces = [];
    const occupied = isCoop() ? [...snake, ...partnerSnake] : snake;
    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        if (!occupied.some((segment) => segment.x === x && segment.y === y)) {
          openSpaces.push({ x, y });
        }
      }
    }
    if (!openSpaces.length) return;
    food = openSpaces[Math.floor(Math.random() * openSpaces.length)];
  }

  function start() {
    if (mode === "client") {
      send({ type: "control", action: "start" });
      message("Waiting for host to start…", true);
      return;
    }
    if (running) return;
    paused = false;
    running = true;
    toggleBtn.textContent = "Pause";
    message("", false);
    restartLoop();
    if (mode === "host") {
      syncState();
    }
  }

  function pause() {
    if (mode === "client") {
      send({ type: "control", action: "pause" });
      message("Pause requested — waiting for host.", true);
      return;
    }
    if (!running || paused) return;
    paused = true;
    stop();
    toggleBtn.textContent = "Resume";
    message("Paused — tap resume to continue", true);
    if (mode === "host") {
      syncState();
    }
  }

  function stop() {
    running = false;
    clearInterval(tickId);
    tickId = null;
  }

  function restartLoop() {
    clearInterval(tickId);
    tickId = setInterval(step, currentSpeed);
  }

  function step() {
    if (mode === "client") return;
    const next = queuedDirection;
    if (!opposite(direction, next)) {
      direction = next;
    }
    const head = snake[0];
    const newHead = { x: head.x + direction.x, y: head.y + direction.y };

    let partnerHead = null;
    if (partnerSnake.length) {
      const nextPartner = partnerQueued;
      if (!opposite(partnerDirection, nextPartner)) {
        partnerDirection = nextPartner;
      }
      const pHead = partnerSnake[0];
      partnerHead = { x: pHead.x + partnerDirection.x, y: pHead.y + partnerDirection.y };
    }

    const collides = (point, body) => body.some((segment) => segment.x === point.x && segment.y === point.y);

    if (hitsWall(newHead) || collides(newHead, snake) || collides(newHead, partnerSnake)) {
      return gameOver();
    }

    if (partnerHead) {
      if (hitsWall(partnerHead) || collides(partnerHead, snake) || collides(partnerHead, partnerSnake)) {
        return gameOver();
      }
      if (newHead.x === partnerHead.x && newHead.y === partnerHead.y) {
        return gameOver();
      }
    }

    snake.unshift(newHead);
    const p1Ate = newHead.x === food.x && newHead.y === food.y;
    if (p1Ate) {
      updateScore(1);
      setBestScore(score);
      placeFood();
    } else {
      snake.pop();
    }

    if (partnerHead && partnerSnake.length) {
      partnerSnake.unshift(partnerHead);
      const p2Ate = partnerHead.x === food.x && partnerHead.y === food.y;
      if (p2Ate && !p1Ate) {
        updateScore(1);
        setBestScore(score);
        placeFood();
      } else if (!p2Ate) {
        partnerSnake.pop();
      }
    }

    draw();
    if (mode === "host") {
      syncState();
    }
  }

  function hitsWall(point) {
    return point.x < 0 || point.y < 0 || point.x >= GRID || point.y >= GRID;
  }

  function hitsSelf(point) {
    return snake.some((segment) => segment.x === point.x && segment.y === point.y);
  }

  function gameOver() {
    stop();
    setBestScore(score);
    message("Game over — tap restart to play again", true);
    if (mode === "host") {
      syncState();
    }
  }

  function message(text, visible = true) {
    messageEl.textContent = text;
    messageEl.classList.toggle("visible", visible);
  }

  function draw() {
    const size = cellSize * GRID;
    ctx.clearRect(0, 0, size, size);

    ctx.fillStyle = "#0a0f1b";
    ctx.fillRect(0, 0, size, size);

    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    for (let i = 1; i < GRID; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * cellSize, 0);
      ctx.lineTo(i * cellSize, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cellSize);
      ctx.lineTo(size, i * cellSize);
      ctx.stroke();
    }

    // food
    drawRounded(food.x * cellSize + 4, food.y * cellSize + 4, cellSize - 8, cellSize - 8, 4, "#f97316");

    // snake
    const snakesToDraw = [
      { body: snake, color: playerColors.p1 },
      ...(partnerSnake.length ? [{ body: partnerSnake, color: playerColors.p2 }] : []),
    ];
    snakesToDraw.forEach(({ body, color }) => {
      body.forEach((segment, idx) => {
        const isHead = idx === 0;
        drawRounded(segment.x * cellSize + 2, segment.y * cellSize + 2, cellSize - 4, cellSize - 4, 6, isHead ? color.head : color.body);
      });
    });
  }

  function handleDirection(next) {
    const desired = directions[next];
    if (!desired) return;
    if (mode === "client") {
      send({ type: "direction", dir: next });
      return;
    }
    if (opposite(desired, direction)) return;
    queuedDirection = desired;
    if (!running) {
      start();
    }
  }

  function handlePartnerDirection(next) {
    const desired = directions[next];
    if (!desired) return;
    if (opposite(desired, partnerDirection)) return;
    partnerQueued = desired;
  }

  function sanitizeRoomInput(value) {
    return (value || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20);
  }

  function send(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function connectLobby(role) {
    if (ws) {
      ws.close();
    }
    roomCode = sanitizeRoomInput(roomInput.value) || randomRoom();
    roomInput.value = roomCode;
    const target = (serverInput.value || defaultServer()).trim();
    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    try {
      ws = new WebSocket(`${protocol}://${target}/ws`);
    } catch (err) {
      updateLobbyStatus("Unable to connect to server.");
      return;
    }
    updateLobbyStatus("Connecting...");
    ws.onopen = () => {
      send({ type: "join", room: roomCode, role });
    };
    ws.onerror = () => updateLobbyStatus("Connection error.");
    ws.onclose = () => {
      peerReady = false;
      mode = "solo";
      modeEl.textContent = "Solo";
      updateLobbyStatus("Solo mode");
      if (running) stop();
      message("Disconnected from lobby.", true);
    };
    ws.onmessage = handleSocketMessage;
  }

  function disconnectLobby() {
    if (ws) {
      ws.close();
      ws = null;
    }
    peerReady = false;
    mode = "solo";
    modeEl.textContent = "Solo";
    updateLobbyStatus("Solo mode");
    resetGame();
  }

  function handleSocketMessage(event) {
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch (e) {
      return;
    }

    if (msg.type === "joined") {
      mode = msg.role === "host" ? "host" : "client";
      modeEl.textContent = mode === "host" ? "Host" : "Guest";
      updateLobbyStatus(`Connected to ${msg.room} as ${mode === "host" ? "host" : "player 2"}`);
      peerReady = mode === "client";
      resetGame();
      if (mode === "host") {
        message("Waiting for player 2 to join.", true);
        syncState();
      } else {
        message("Waiting for host to start…", true);
      }
      return;
    }

    if (msg.type === "peer-joined") {
      peerReady = true;
      updateLobbyStatus("Player 2 joined — ready!");
      resetGame();
      message("Co-op ready! Tap start to play together.", true);
      return;
    }

    if (msg.type === "peer-left") {
      peerReady = false;
      partnerSnake = [];
      if (mode === "host") {
        pause();
        message("Partner left. Waiting for another player.", true);
        syncState();
      } else {
        message("Host left the room. Returning to solo.", true);
        disconnectLobby();
      }
      return;
    }

    if (msg.type === "error") {
      updateLobbyStatus(msg.message || "Connection error.");
      message(msg.message || "Could not join lobby.", true);
      mode = "solo";
      modeEl.textContent = "Solo";
      return;
    }

    if (mode === "host" && msg.type === "direction") {
      handlePartnerDirection(msg.dir);
      return;
    }

    if (mode === "host" && msg.type === "control") {
      if (msg.action === "restart") {
        resetGame();
        start();
      } else if (msg.action === "pause") {
        pause();
      } else if (msg.action === "start") {
        start();
      }
      return;
    }

    if (mode === "client" && msg.type === "state") {
      applyStateFromHost(msg.payload);
    }
  }

  function updateLobbyStatus(text) {
    lobbyStatusEl.textContent = text;
  }

  function syncState() {
    if (mode !== "host" || !ws || ws.readyState !== WebSocket.OPEN) return;
    send({
      type: "state",
      payload: {
        snake,
        partnerSnake,
        food,
        score,
        best,
        speed: currentSpeed,
        speedLabel: speedEl.textContent,
        running,
        paused,
        message: { text: messageEl.textContent, visible: messageEl.classList.contains("visible") },
      },
    });
  }

  function applyStateFromHost(state = {}) {
    snake = state.snake || [];
    partnerSnake = state.partnerSnake || [];
    food = state.food || food;
    score = typeof state.score === "number" ? state.score : score;
    best = typeof state.best === "number" ? state.best : best;
    currentSpeed = state.speed || currentSpeed;
    speedEl.textContent = state.speedLabel || speedEl.textContent;
    scoreEl.textContent = score.toString();
    bestEl.textContent = best.toString();
    running = Boolean(state.running);
    paused = Boolean(state.paused);
    if (state.message) {
      message(state.message.text || "", Boolean(state.message.visible));
    }
    draw();
  }

  function attachEvents() {
    window.addEventListener("resize", resizeCanvas);
    restartBtn.addEventListener("click", () => {
      if (mode === "client") {
        send({ type: "control", action: "restart" });
        message("Restart requested — waiting for host.", true);
        return;
      }
      resetGame();
      start();
    });

    toggleBtn.addEventListener("click", () => {
      if (mode === "client") {
        send({ type: "control", action: running && !paused ? "pause" : "start" });
        message("Waiting for host…", true);
        return;
      }
      if (!running) {
        start();
      } else if (paused) {
        paused = false;
        message("", false);
        toggleBtn.textContent = "Pause";
        restartLoop();
        if (mode === "host") {
          syncState();
        }
      } else {
        pause();
      }
    });

    hostBtn.addEventListener("click", () => connectLobby("host"));
    joinBtn.addEventListener("click", () => connectLobby("client"));
    leaveBtn.addEventListener("click", disconnectLobby);
    randomRoomBtn.addEventListener("click", () => {
      roomInput.value = randomRoom();
    });

    document.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        event.preventDefault();
      }
      if (key === "arrowup" || key === "w") handleDirection("up");
      if (key === "arrowdown" || key === "s") handleDirection("down");
      if (key === "arrowleft" || key === "a") handleDirection("left");
      if (key === "arrowright" || key === "d") handleDirection("right");
      if (key === " " || key === "spacebar") {
        event.preventDefault();
        paused ? toggleBtn.click() : start();
      }
    });

    touchButtons.forEach((btn) => {
      btn.addEventListener("click", () => handleDirection(btn.dataset.dir));
    });

    canvas.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches[0]) {
          touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
      },
      { passive: true }
    );

    canvas.addEventListener(
      "touchend",
      (e) => {
        if (!touchStart || !e.changedTouches[0]) return;
        const end = { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
        const dx = end.x - touchStart.x;
        const dy = end.y - touchStart.y;
        const distance = Math.hypot(dx, dy);
        touchStart = null;
        if (distance < 16) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          handleDirection(dx > 0 ? "right" : "left");
        } else {
          handleDirection(dy > 0 ? "down" : "up");
        }
      },
      { passive: true }
    );

    canvas.addEventListener(
      "touchmove",
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );
  }

  init();
})();
