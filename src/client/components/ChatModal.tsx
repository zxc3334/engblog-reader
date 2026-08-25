import { useState } from 'react';
import { api } from '../api';

interface Props {
  target: { type: 'article' | 'video' | 'podcast'; id: number };
  context: string;
  onClose: () => void;
}

export default function ChatModal({ target, context, onClose }: Props) {
  const [convId, setConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const send = async (first?: string) => {
    const content = (first ?? input).trim();
    if (!content || loading) return;
    setInput('');
    setLoading(true);
    setError('');
    setMessages((m) => [...m, { role: 'user', content }]);
    try {
      if (convId == null) {
        const r = await api<{ id: number; messages: { role: string; content: string }[] }>('/conversations', {
          method: 'POST',
          body: { targetType: target.type, targetId: target.id, context, firstMessage: content },
        });
        setConvId(r.id);
        setMessages(r.messages);
      } else {
        const r = await api<{ reply: string }>(`/conversations/${convId}/messages`, {
          method: 'POST',
          body: { content },
        });
        setMessages((m) => [...m, { role: 'assistant', content: r.reply }]);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.4)',
        zIndex: 200,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: '#fff',
          width: '100%',
          maxWidth: 560,
          height: '72vh',
          borderRadius: '16px 16px 0 0',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>AI 问答</strong>
          <button className="btn btn-sm" onClick={onClose}>关闭</button>
        </div>
        <div className="chat-messages">
          {messages.map((m, i) => (
            <div key={i} className={`chat-msg ${m.role === 'user' ? 'user' : 'assistant'}`}>
              <div className="bubble">{m.content}</div>
            </div>
          ))}
          {loading && (
            <div className="chat-msg assistant">
              <div className="bubble">思考中…</div>
            </div>
          )}
          {error && <div className="error" style={{ padding: '8px 12px' }}>{error}</div>}
        </div>
        <div className="chat-input">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && send()}
            placeholder="围绕选中内容提问…"
          />
          <button className="btn btn-primary" onClick={() => send()} disabled={loading}>
            发送
          </button>
        </div>
      </div>
    </div>
  );
}
