import { useState, useEffect, useRef } from 'react';

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ChatWindow({ room, messages, currentUser, typing, onSend, onTyping, onMarkRead }) {
  const [input, setInput]   = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const typingTimer = useRef(null);
  const isTyping = useRef(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    // Mark last message read
    if (messages.length && room) {
      onMarkRead(room.id, messages[messages.length - 1].id);
    }
  }, [messages]);

  function handleInput(e) {
    setInput(e.target.value);
    if (!room) return;
    if (!isTyping.current) {
      isTyping.current = true;
      onTyping(room.id, true);
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      isTyping.current = false;
      onTyping(room.id, false);
    }, 2000);
  }

  async function handleSend(e) {
    e.preventDefault();
    if (!input.trim() || !room || sending) return;
    setSending(true);
    clearTimeout(typingTimer.current);
    isTyping.current = false;
    onTyping(room.id, false);
    try {
      await onSend(room.id, input.trim());
      setInput('');
    } catch (err) {
      alert(err.message);
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) handleSend(e);
  }

  if (!room) {
    return (
      <main className="chat-empty">
        <div className="chat-empty-inner">
          <span className="chat-empty-icon">💬</span>
          <h2>Select a conversation</h2>
          <p>Choose from the sidebar or start a new chat</p>
        </div>
      </main>
    );
  }

  const label = room.is_group ? room.name : room.other_members?.[0]?.username;

  return (
    <main className="chat-window">
      <div className="chat-header">
        <div className="chat-header-info">
          <div className="avatar avatar-sm">{label?.slice(0,2).toUpperCase()}</div>
          <div>
            <p className="chat-header-name">{label}</p>
            {typing
              ? <p className="chat-header-sub typing-sub">typing…</p>
              : <p className="chat-header-sub">{room.is_group ? 'Group' : 'Direct message'}</p>
            }
          </div>
        </div>
      </div>

      <div className="messages-area">
        {messages.map((msg, i) => {
          const isMine = msg.sender?.id === currentUser.id || msg.sender_id === currentUser.id;
          const prevMsg = messages[i - 1];
          const showSender = !isMine && (
            !prevMsg || prevMsg.sender?.id !== msg.sender?.id
          );

          return (
            <div key={msg.id} className={`msg-row ${isMine ? 'mine' : 'theirs'}`}>
              {showSender && (
                <p className="msg-sender">{msg.sender?.username}</p>
              )}
              <div className="msg-bubble">
                <span className="msg-text">{msg.content}</span>
                <span className="msg-time">{formatTime(msg.created_at)}</span>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <form className="message-input-bar" onSubmit={handleSend}>
        <textarea
          value={input}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          placeholder="Type a message…"
          rows={1}
          disabled={sending}
        />
        <button type="submit" className="send-btn" disabled={!input.trim() || sending}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="22" y1="2" x2="11" y2="13"/>
            <polygon points="22 2 15 22 11 13 2 9 22 2"/>
          </svg>
        </button>
      </form>
    </main>
  );
}
