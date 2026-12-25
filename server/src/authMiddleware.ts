import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

// returns the user id inside a valid token, or null
export function verifyToken(token: string | null | undefined): string | null {
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) return null;
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof payload === 'object' && typeof payload.sub === 'string') {
      return payload.sub;
    }
    return null;
  } catch {
    return null;
  }
}

// runs before a route: no valid token means 401
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const userId = verifyToken(token);

  if (!userId) {
    res.status(401).json({ error: 'Login required' });
    return;
  }

  res.locals.userId = userId; // later code in this request can read it
  next();                     // continue to the route
}