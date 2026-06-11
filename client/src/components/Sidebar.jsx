import { useState } from 'react';

function initials(name) {
  return name ? name.slice(0, 2).toUpperCase() : '??';
}

function timeAgo(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const diff = (Date.now() - d) / 1000;
  if (diff < 60)    return 'now';
  if (diff < 3600)  return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return d.toLocaleDateString();
}

export default function Sidebar({ rooms, activeRoom, currentUser, presence, onSelectRoom, onNewDM, onLogout }) {
  const [search, setSearch]   = useState('');
  const [dmInput, setDmInput] = useState('');
  const [showDm, setShowDm]   = useState(false);

  function handleDM(e) {
    e.preventDefault();
    if (!dmInput.trim()) return;
    onNewDM(dmInput.trim());
    setDmInput('');
    setShowDm(false);
  }

  const filtered = rooms.filter(r => {
    const label = r.is_group ? r.name : r.other_members?.[0]?.username;
    return label?.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="current-user">
          <div className="avatar">{initials(currentUser.username)}</div>
          <span className="username">{currentUser.username}</span>
        </div>
        <div className="header-actions">
          <button className="icon-btn" title="New chat" onClick={() => setShowDm(v => !v)}>✏️</button>
          <button className="icon-btn" title="Sign out" onClick={onLogout}>🚪</button>
        </div>
      </div>

      <div className="sidebar-search">
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search conversations…" />
      </div>

      {showDm && (
        <form className="dm-form" onSubmit={handleDM}>
          <input value={dmInput} onChange={e => setDmInput(e.target.value)}
            placeholder="Username to message…" autoFocus />
          <button type="submit">Start chat</button>
        </form>
      )}

      <ul className="room-list">
        {filtered.map(room => {
          const other = room.other_members?.[0];
          const label = room.is_group ? room.name : other?.username;
          const online = other ? presence[other.id] : false;
          const isActive = activeRoom?.id === room.id;

          return (
            <li key={room.id} className={`room-item ${isActive ? 'active' : ''}`}
              onClick={() => onSelectRoom(room)}>
              <div className="room-avatar">
                <div className="avatar avatar-sm">{initials(label)}</div>
                {!room.is_group && <span className={`dot ${online ? 'online' : ''}`} />}
              </div>
              <div className="room-info">
                <div className="room-top">
                  <span className="room-name">{label}</span>
                  <span className="room-time">{timeAgo(room.last_message?.created_at)}</span>
                </div>
                <p className="room-preview">
                  {room.last_message?.content || 'No messages yet'}
                </p>
              </div>
            </li>
          );
        })}
        {filtered.length === 0 && (
          <li className="empty-list">No conversations yet.<br/>Hit ✏️ to start one.</li>
        )}
      </ul>
    </aside>
  );
}
