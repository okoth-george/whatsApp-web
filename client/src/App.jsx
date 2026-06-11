import { useState, useEffect, useCallback, useRef } from 'react';
import api from './utils/api';
import { useSocket } from './hooks/useSocket';
import Auth from './components/Auth';
import Sidebar from './components/Sidebar';
import ChatWindow from './components/ChatWindow';
import './app.css';

export default function App() {
  const [token,    setToken]    = useState(() => localStorage.getItem('token'));
  const [user,     setUser]     = useState(() => {
    try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
  });
  const [rooms,    setRooms]    = useState([]);
  const [activeRoom, setActiveRoom] = useState(null);
  const [messages, setMessages] = useState({});   // roomId → msg[]
  const [typing,   setTyping]   = useState({});   // roomId → { username, active }
  const [presence, setPresence] = useState({});   // userId → boolean
  const typingTimers = useRef({});

  // ── Socket event handlers ─────────────────────────────────────────────────
  const { sendMessage, sendTyping, markRead } = useSocket(token, {
    onMessage: (msg) => {
      setMessages(prev => ({
        ...prev,
        [msg.room_id]: [...(prev[msg.room_id] || []), msg],
      }));
      setRooms(prev => prev.map(r =>
        r.id === msg.room_id ? { ...r, last_message: msg } : r
      ).sort((a, b) =>
        new Date(b.last_message?.created_at || 0) - new Date(a.last_message?.created_at || 0)
      ));
    },
    onTyping: ({ roomId, userId, username, typing: t }) => {
      setTyping(prev => ({ ...prev, [roomId]: t ? { username } : null }));
      if (t) {
        clearTimeout(typingTimers.current[roomId]);
        typingTimers.current[roomId] = setTimeout(() => {
          setTyping(prev => ({ ...prev, [roomId]: null }));
        }, 3000);
      }
    },
    onPresence: ({ userId, online }) => {
      setPresence(prev => ({ ...prev, [userId]: online }));
    },
  });

  // ── Bootstrap ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!token) return;
    api.get('/rooms').then(r => setRooms(r.data)).catch(console.error);
  }, [token]);

  // Load messages when room selected
  useEffect(() => {
    if (!activeRoom) return;
    if (messages[activeRoom.id]) return; // already loaded
    api.get(`/rooms/${activeRoom.id}/messages`)
      .then(r => setMessages(prev => ({ ...prev, [activeRoom.id]: r.data })))
      .catch(console.error);
  }, [activeRoom]);

  const handleLogin = useCallback(({ token, user }) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setToken(token);
    setUser(user);
  }, []);

  const handleLogout = useCallback(() => {
    localStorage.clear();
    setToken(null);
    setUser(null);
    setRooms([]);
    setMessages({});
    setActiveRoom(null);
  }, []);

  const handleNewDM = useCallback(async (targetUsername) => {
    try {
      const { data } = await api.post('/rooms/dm', { targetUsername });
      setRooms(prev => prev.find(r => r.id === data.id) ? prev : [data, ...prev]);
      setActiveRoom(data);
    } catch (err) {
      alert(err.response?.data?.error || 'User not found');
    }
  }, []);

  if (!token || !user) return <Auth onLogin={handleLogin} />;

  return (
    <div className="app-shell">
      <Sidebar
        rooms={rooms}
        activeRoom={activeRoom}
        currentUser={user}
        presence={presence}
        onSelectRoom={setActiveRoom}
        onNewDM={handleNewDM}
        onLogout={handleLogout}
      />
      <ChatWindow
        room={activeRoom}
        messages={messages[activeRoom?.id] || []}
        currentUser={user}
        typing={activeRoom ? typing[activeRoom.id] : null}
        onSend={sendMessage}
        onTyping={sendTyping}
        onMarkRead={markRead}
      />
    </div>
  );
}
