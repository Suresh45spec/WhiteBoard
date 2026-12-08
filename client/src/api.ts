const API = 'http://localhost:8080';

export type User = { id: string; name: string; email: string };
export type AuthResponse = { token: string; user: User };

export async function authRequest(
  path: 'login' | 'register',
  body: Record<string, string>
): Promise<AuthResponse> {
  const res = await fetch(`${API}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong');
  return data as AuthResponse;
}