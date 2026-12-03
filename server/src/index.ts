import 'dotenv/config';
import { connectDB } from './db.js';
import authRouter from './routes/auth.js';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';

const PORT = Number(process.env.PORT ?? 8080);

// ---------- HTTP part (Express) ----------
const app = express();
app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());
app.use('/api/auth', authRouter);

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// ---------- one server for both ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// ---------- WebSocket part (rooms), same as before ----------
const rooms = new Map<string, Set<WebSocket>>();
const validBoardId = /^[a-zA-Z0-9_-]{1,64}$/;

wss.on('connection', (socket, req) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const boardId = url.searchParams.get('board');

  if (!boardId || !validBoardId.test(boardId)) {
    socket.close(1008, 'valid board id required');
    return;
  }

  const room = rooms.get(boardId) ?? new Set<WebSocket>();
  rooms.set(boardId, room);
  room.add(socket);
  console.log(`joined ${boardId} (${room.size} in room)`);

  socket.on('message', (data) => {
    const text = data.toString();
    room.forEach((client) => {
      if (client !== socket && client.readyState === WebSocket.OPEN) {
        client.send(text);
      }
    });
  });

  socket.on('close', () => {
    room.delete(socket);
    if (room.size === 0) rooms.delete(boardId);
    console.log(`left ${boardId} (${room.size} in room)`);
  });
});




async function start() {
  await connectDB();
  server.listen(PORT, () => {
    console.log(`HTTP + WebSocket server on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});