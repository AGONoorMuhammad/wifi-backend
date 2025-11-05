// presence-server.js
// Simple presence server using ws. Run: node presence-server.js
// Clients connect, send JSON messages: {type: "join", name: "Alice"}
// Server broadcasts current user list to all clients in the same room.

const WebSocket = require("ws");
const PORT = process.env.PORT || 8080;

const wss = new WebSocket.Server({ port: PORT }, () =>
  console.log(`Presence WS server running on ws://0.0.0.0:${PORT}`)
);

// Map client -> meta {id, name, room, ip}
const clients = new Map();

function broadcastRoom(room) {
  const list = [];
  for (const [ws, meta] of clients.entries()) {
    if (meta.room === room) {
      list.push({ id: meta.id, name: meta.name || "Anonymous", ip: meta.ip || "" });
    }
  }
  const payload = JSON.stringify({ type: "presence", room, list });
  for (const [ws, meta] of clients.entries()) {
    if (meta.room === room && ws.readyState === WebSocket.OPEN) ws.send(payload);
  }
}

wss.on("connection", (ws, req) => {
  const remoteIp = req.socket.remoteAddress;
  // assign base meta
  const meta = { id: Math.random().toString(36).slice(2), name: "Anonymous", room: "default", ip: remoteIp };
  clients.set(ws, meta);

  ws.on("message", (msg) => {
    let data;
    try { data = JSON.parse(msg.toString()); } catch(e) { return; }

    if (data.type === "join") {
      meta.name = data.name || meta.name;
      meta.room = data.room || meta.room;
      // If client included localIp (from WebRTC trick), store it
      if (data.localIp) meta.localIp = data.localIp;
      clients.set(ws, meta);
      broadcastRoom(meta.room);
    }

    if (data.type === "leave") {
      clients.delete(ws);
    }

    if (data.type === "ping") {
      // used to refresh presence
      broadcastRoom(meta.room);
    }
  });

  ws.on("close", () => {
    clients.delete(ws);
    broadcastRoom(meta.room);
  });

  // inform this client of its assigned id
  ws.send(JSON.stringify({ type: "welcome", id: meta.id }));
});
