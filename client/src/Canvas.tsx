import { useRef, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';

type Segment = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  width: number;
};

function drawSegment(canvas: HTMLCanvasElement, s: Segment) {
  const ctx = canvas.getContext('2d')!;
  ctx.strokeStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(s.x0, s.y0);
  ctx.lineTo(s.x1, s.y1);
  ctx.stroke();
}

export default function Canvas({ boardId }: { boardId: string }) {
  const { token } = useAuth();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawing = useRef(false);
  const lastPos = useRef<{ x: number; y: number } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pending = useRef<Segment[]>([]);

  const [color, setColor] = useState('#ff0000');
  const [width, setWidth] = useState(4);

  // Connect to this board's room, sending the login token
  useEffect(() => {
    if (!token) return;

    const ws = new WebSocket(
      `ws://localhost:8080?board=${encodeURIComponent(boardId)}&token=${encodeURIComponent(token)}`
    );
    wsRef.current = ws;

    ws.onmessage = (event) => {
      const segs: Segment[] = JSON.parse(event.data);
      segs.forEach((s) => drawSegment(canvasRef.current!, s));
    };

    // every 30 ms, send everything collected so far in one message
    const timer = setInterval(() => {
      if (pending.current.length === 0) return;
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(pending.current));
      }
      pending.current = [];
    }, 30);

    return () => {
      clearInterval(timer);
      ws.close();
    };
  }, [boardId, token]);

  // Sharp canvas on high-resolution screens
  useEffect(() => {
    const canvas = canvasRef.current!;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = 800 * dpr;
    canvas.height = 500 * dpr;
    canvas.getContext('2d')!.scale(dpr, dpr);
  }, []);

  const getPos = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const drawAndSend = (seg: Segment) => {
    drawSegment(canvasRef.current!, seg); // draw locally right away
    pending.current.push(seg);            // queue it for the next batch
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getPos(e);
    isDrawing.current = true;
    lastPos.current = { x, y };
    drawAndSend({ x0: x, y0: y, x1: x, y1: y, color, width });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing.current || !lastPos.current) return;
    const { x, y } = getPos(e);
    drawAndSend({
      x0: lastPos.current.x,
      y0: lastPos.current.y,
      x1: x,
      y1: y,
      color,
      width,
    });
    lastPos.current = { x, y };
  };

  const stopDrawing = () => {
    isDrawing.current = false;
    lastPos.current = null;
  };

  const clear = () => {
    const canvas = canvasRef.current!;
    canvas.getContext('2d')!.clearRect(0, 0, 800, 500);
  };

  return (
    <>
      <div style={{ marginBottom: 10, display: 'flex', gap: 16, alignItems: 'center' }}>
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
        />
        <input
          type="range"
          min={1}
          max={20}
          value={width}
          onChange={(e) => setWidth(Number(e.target.value))}
        />
        <span>{width}px</span>
        <button onClick={clear}>Clear</button>
      </div>

      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={stopDrawing}
        onMouseLeave={stopDrawing}
        style={{ width: 800, height: 500, border: '1px solid #999' }}
      />
    </>
  );
}