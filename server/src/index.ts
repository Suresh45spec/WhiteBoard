import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import { WebSocketServer, WebSocket } from 'ws';
import { connectDB } from './db.js';
import authRouter from './routes/auth.js';

const PORT = Number(process.env.PORT ?? 8080);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? 'http://localhost:5173';

// ---------- HTTP part (Express) ----------
const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());
app.use('/api/auth', authRouter);

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// ---------- one server for both ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });

// ---------- WebSocket part (rooms) ----------
const rooms = new Map<string, Set<WebSocket>>();
const validBoardId = /^[a-zA-Z0-9_-]{1,64}$/;

// returns the user id inside a valid token, or null
function verifyToken(token: string | null): string | null {
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) return null;
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof payload === 'object' && typeof payload.sub === 'string') {
      return payload.sub;
    }
    return null;
  } catch {
    return null; // bad signature, expired, or garbage
  }
}

wss.on('connection', (socket, req) => {
  // 1. only your own website may connect
  if (req.headers.origin !== CLIENT_ORIGIN) {
    socket.close(1008, 'origin not allowed');
    return;
  }

  const url = new URL(req.url ?? '/', 'http://localhost');
  const boardId = url.searchParams.get('board');

  // 2. a valid login token is required
  const userId = verifyToken(url.searchParams.get('token'));
  if (!userId) {
    socket.close(1008, 'login required');
    return;
  }

  // 3. a valid board id is required
  if (!boardId || !validBoardId.test(boardId)) {
    socket.close(1008, 'valid board id required');
    return;
  }

  // join the room
  const room = rooms.get(boardId) ?? new Set<WebSocket>();
  rooms.set(boardId, room);
  room.add(socket);
  console.log(`user ${userId} joined ${boardId} (${room.size} in room)`);

  // without this, one bad message could crash the whole server
  socket.on('error', (err) => {
    console.error(`socket error (${boardId}):`, err.message);
  });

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
    console.log(`user ${userId} left ${boardId} (${room.size} in room)`);
  });
});

// ---------- start: database first, then the server ----------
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