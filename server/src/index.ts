import { WebSocketServer, WebSocket } from 'ws';

const PORT = Number(process.env.PORT ?? 8080);

const wss = new WebSocketServer({ port: PORT });

// boardId -> the set of sockets in that room
const rooms = new Map<string, Set<WebSocket>>();

const validBoardId = /^[a-zA-Z0-9_-]{1,64}$/;

wss.on('connection', (socket, req) => {
  // read ?board=abc123 from the connection URL
  const url = new URL(req.url ?? '/', 'http://localhost');
  const boardId = url.searchParams.get('board');

  // reject missing or weird board ids
  if (!boardId || !validBoardId.test(boardId)) {
    socket.close(1008, 'valid board id required');
    return;
  }

  // find or create the room, then join it
  const room = rooms.get(boardId) ?? new Set<WebSocket>();
  rooms.set(boardId, room);
  room.add(socket);
  console.log(`joined ${boardId} (${room.size} in room)`);

  socket.on('message', (data) => {
    const text = data.toString();

    // send only to others in THIS room
    room.forEach((client) => {
      if (client !== socket && client.readyState === WebSocket.OPEN) {
        client.send(text);
      }
    });
  });

  socket.on('close', () => {
    room.delete(socket);
    if (room.size === 0) rooms.delete(boardId); // clean up empty rooms
    console.log(`left ${boardId} (${room.size} in room)`);
  });
});

console.log(`WebSocket server running on ws://localhost:${PORT}`);