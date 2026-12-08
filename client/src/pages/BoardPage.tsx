import { useParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import Canvas from '../Canvas';

export default function BoardPage() {
  const { id } = useParams();
  const { user, logout } = useAuth();

  if (!id) return null;

  return (
    <div style={{ padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>Whiteboard</h1>
        <div>
          {user?.name} <button onClick={logout}>Log out</button>
        </div>
      </div>
      <p>Share this link to draw together: {window.location.href}</p>
      <Canvas boardId={id} />
    </div>
  );
}