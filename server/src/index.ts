import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { connectDB } from './db.js';
import authRouter from './routes/auth.js';
import boardsRouter from './routes/board.js';
import { Board, type Role } from './models/Board.js';
import { verifyToken } from './authMiddleware.js';

const PORT = Number(process.env.PORT ?? 8080);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? 'http://localhost:5173';

// ---------- HTTP part (Express) ----------
const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());
app.use('/api/auth', authRouter);
app.use('/api/boards', boardsRouter);

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// ---------- one server for both ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

// ---------- WebSocket part ----------
const rooms = new Map<string, Set<WebSocket>>();
const validBoardId = /^[a-f0-9]{24}$/;

type Ctx = { userId: string; boardId: string; role: Role };
type Denied = { error: string };

// every check happens BEFORE the connection is accepted
async function authorize(req: http.IncomingMessage): Promise<Ctx | Denied> {
  // 1. only your own website may connect
  if (req.headers.origin !== CLIENT_ORIGIN) return { error: 'origin not allowed' };

  const url = new URL(req.url ?? '/', 'http://localhost');

  // 2. a valid login token is required
  const userId = verifyToken(url.searchParams.get('token'));
  if (!userId) return { error: 'login required' };

  // 3. a valid board id is required
  const boardId = url.searchParams.get('board');
  if (!boardId || !validBoardId.test(boardId)) return { error: 'valid board id required' };

  // 4. the board must exist, and you must be a member
  const board = await Board.findById(boardId).select('members');
  if (!board) return { error: 'board not found' };

  const member = board.members.find((m) => m.userId.toString() === userId);
  if (!member) return { error: 'not a member of this board' };

  return { userId, boardId, role: member.role as Role };
}

server.on('upgrade', (req, socket, head) => {
  authorize(req)
    .then((result) => {
      wss.handleUpgrade(req, socket, head, (ws) => {
        if ('error' in result) {
          ws.close(1008, result.error); // the browser can read this reason
          return;
        }
        onConnection(ws, result);
      });
    })
    .catch(() => socket.destroy());
});

function onConnection(socket: WebSocket, ctx: Ctx) {
  const { userId, boardId, role } = ctx;

  const room = rooms.get(boardId) ?? new Set<WebSocket>();
  rooms.set(boardId, room);
  room.add(socket);
  console.log(`user ${userId} (${role}) joined ${boardId} (${room.size} in room)`);

  // without this, one bad message could crash the whole server
  socket.on('error', (err) => {
    console.error(`socket error (${boardId}):`, err.message);
  });

  socket.on('message', (data) => {
    if (role === 'viewer') return; // viewers can watch, not draw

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
}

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