const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");
const { WebSocketServer } = require("ws");

const PUBLIC_DIR = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url);
  const pathname = parsed.pathname === "/" ? "/index.html" : parsed.pathname;
  const filePath = path.join(PUBLIC_DIR, decodeURIComponent(pathname));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(err.code === "ENOENT" ? 404 : 500);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": mimeFor(filePath) });
    res.end(data);
  });
});

const wss = new WebSocketServer({ noServer: true });
const rooms = new Map();

server.on("upgrade", (req, socket, head) => {
  const parsed = url.parse(req.url);
  if (parsed.pathname !== "/ws") {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws, req);
  });
});

wss.on("connection", (ws) => {
  ws.isAlive = true;
  ws.on("pong", () => {
    ws.isAlive = true;
  });

  ws.on("message", (data) => {
    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }
    if (msg.type === "join") {
      handleJoin(ws, msg);
      return;
    }
    if (!ws.room || !rooms.has(ws.room)) return;
    const room = rooms.get(ws.room);
    if (msg.type === "direction" || msg.type === "control") {
      if (room.host && room.host.readyState === room.host.OPEN) {
        room.host.send(JSON.stringify(msg));
      }
      return;
    }
    if (ws.role === "host" && msg.type === "state") {
      room.clients.forEach((client) => {
        if (client.readyState === client.OPEN) {
          client.send(JSON.stringify(msg));
        }
      });
      return;
    }
  });

  ws.on("close", () => {
    if (!ws.room || !rooms.has(ws.room)) return;
    const room = rooms.get(ws.room);
    if (ws.role === "host") {
      room.clients.forEach((client) => {
        if (client.readyState === client.OPEN) {
          client.send(JSON.stringify({ type: "peer-left", reason: "host-left" }));
          client.close();
        }
      });
      rooms.delete(ws.room);
      return;
    }
    if (ws.role === "client") {
      room.clients.delete(ws);
      if (room.host && room.host.readyState === room.host.OPEN) {
        room.host.send(JSON.stringify({ type: "peer-left", reason: "client-left" }));
      }
      if (!room.host && room.clients.size === 0) {
        rooms.delete(ws.room);
      }
    }
  });
});

setInterval(() => {
  wss.clients.forEach((ws) => {
    if (!ws.isAlive) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);

server.listen(PORT, HOST, () => {
  console.log(`Snake game server running at http://${HOST}:${PORT}`);
});

function handleJoin(ws, msg) {
  const roomCode = sanitizeRoom(msg.room);
  const role = msg.role === "host" ? "host" : "client";
  if (!roomCode) {
    ws.send(JSON.stringify({ type: "error", message: "Room code is required." }));
    ws.close();
    return;
  }

  const room = rooms.get(roomCode) || { host: null, clients: new Set() };

  if (role === "host") {
    if (room.host) {
      ws.send(JSON.stringify({ type: "error", message: "Host already connected for this room." }));
      ws.close();
      return;
    }
    room.host = ws;
    rooms.set(roomCode, room);
    ws.room = roomCode;
    ws.role = "host";
    ws.send(JSON.stringify({ type: "joined", role: "host", room: roomCode }));
    return;
  }

  if (!room.host) {
    ws.send(JSON.stringify({ type: "error", message: "Room not found or host not ready." }));
    ws.close();
    return;
  }

  room.clients.add(ws);
  rooms.set(roomCode, room);
  ws.room = roomCode;
  ws.role = "client";
  ws.send(JSON.stringify({ type: "joined", role: "client", room: roomCode }));
  room.host.send(JSON.stringify({ type: "peer-joined" }));
}

function sanitizeRoom(room) {
  if (typeof room !== "string") return "";
  const trimmed = room.trim().toLowerCase();
  return /^[a-z0-9-]{3,20}$/.test(trimmed) ? trimmed : "";
}

function mimeFor(filePath) {
  const ext = path.extname(filePath);
  const map = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
  };
  return map[ext] || "text/plain";
}
