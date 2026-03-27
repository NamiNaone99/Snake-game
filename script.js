(() => {
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const speedEl = document.getElementById("speed");
  const messageEl = document.getElementById("message");
  const restartBtn = document.getElementById("restart");
  const toggleBtn = document.getElementById("toggle");
  const touchButtons = document.querySelectorAll("[data-dir]");

  const GRID = 20;
  const INITIAL_LENGTH = 4;
  const BASE_SPEED = 130; // ms per tick, lower is faster

  let cellSize = 18;
  let running = false;
  let paused = false;
  let snake = [];
  let direction = { x: 1, y: 0 };
  let queuedDirection = { x: 1, y: 0 };
  let food = { x: 10, y: 10 };
  let score = 0;
  let best = 0;
  let tickId = null;
  let currentSpeed = BASE_SPEED;
  let touchStart = null;

  const directions = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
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
    score = 0;
    currentSpeed = BASE_SPEED;
    speedEl.textContent = "Normal";
    placeFood();
    updateScore();
    message("Tap an arrow or use your keyboard to start.", true);
    paused = false;
    toggleBtn.textContent = "Start";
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
    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        if (!snake.some((segment) => segment.x === x && segment.y === y)) {
          openSpaces.push({ x, y });
        }
      }
    }
    if (!openSpaces.length) return;
    food = openSpaces[Math.floor(Math.random() * openSpaces.length)];
  }

  function start() {
    if (running) return;
    paused = false;
    running = true;
    toggleBtn.textContent = "Pause";
    message("", false);
    restartLoop();
  }

  function pause() {
    if (!running || paused) return;
    paused = true;
    stop();
    toggleBtn.textContent = "Resume";
    message("Paused — tap resume to continue", true);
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
    const next = queuedDirection;
    if (!opposite(direction, next)) {
      direction = next;
    }
    const head = snake[0];
    const newHead = { x: head.x + direction.x, y: head.y + direction.y };

    if (hitsWall(newHead) || hitsSelf(newHead)) {
      return gameOver();
    }

    snake.unshift(newHead);
    if (newHead.x === food.x && newHead.y === food.y) {
      updateScore(1);
      setBestScore(score);
      placeFood();
    } else {
      snake.pop();
    }
    draw();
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
    snake.forEach((segment, idx) => {
      const isHead = idx === 0;
      drawRounded(segment.x * cellSize + 2, segment.y * cellSize + 2, cellSize - 4, cellSize - 4, 6, isHead ? "#a3e635" : "rgba(163, 230, 53, 0.9)");
    });
  }

  function handleDirection(next) {
    const desired = directions[next];
    if (!desired) return;
    if (opposite(desired, direction)) return;
    queuedDirection = desired;
    if (!running) {
      start();
    }
  }

  function attachEvents() {
    window.addEventListener("resize", resizeCanvas);
    restartBtn.addEventListener("click", () => {
      resetGame();
      start();
    });

    toggleBtn.addEventListener("click", () => {
      if (!running) {
        start();
      } else if (paused) {
        paused = false;
        message("", false);
        toggleBtn.textContent = "Pause";
        restartLoop();
      } else {
        pause();
      }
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
