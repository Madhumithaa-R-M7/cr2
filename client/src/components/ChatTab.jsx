import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Send, MessageSquare, ShieldCheck, Loader2, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { EmptyState } from './EmptyState';
import { formatTime } from '../utils/format';

export function ChatTab({ matchId, messages = [], loading = false }) {
  const { user, isAuthenticated } = useAuth();
  const { error: toastError } = useToast();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !isAuthenticated || sending) return;

    setSending(true);
    setFeedback('');
    try {
      await api.sendChat(matchId, trimmed);
      setText('');
    } catch (err) {
      const msg = err.message || 'Could not send message.';
      setFeedback(msg);
      toastError(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="card-surface flex h-[540px] flex-col overflow-hidden rounded-2xl animate-slide-up">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#111827]/80 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#00D09C]" />
          <h3 className="text-sm font-bold text-white">Live Fan Chat</h3>
          <span className="rounded-full bg-[#00D09C]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#00D09C]">
            {messages.length}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
          AI Moderated • 5 msgs / 10s
        </span>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3" aria-live="polite">
        {loading && messages.length === 0 ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-14 w-3/4 rounded-2xl" />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <EmptyState
              icon={MessageSquare}
              title="No messages yet"
              description="Kick off the match conversation with fellow fans!"
            />
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user && m.userId === user.id;
            return (
              <div
                key={m.id || `${m.userId}-${m.timestamp}`}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 sm:max-w-[72%] ${
                    isMine
                      ? 'rounded-tr-sm bg-[#00D09C]/18 text-white ring-1 ring-[#00D09C]/35'
                      : 'rounded-tl-sm bg-[#111827] text-slate-100 ring-1 ring-white/10'
                  }`}
                >
                  <div className="mb-1 flex items-center gap-2 text-[11px]">
                    <span className={`font-semibold ${isMine ? 'text-[#00D09C]' : 'text-[#38BDF8]'}`}>
                      {m.userName}
                    </span>
                    {m.userRole === 'admin' && (
                      <span className="rounded bg-[#F59E0B]/20 px-1 py-0.5 text-[9px] font-bold uppercase text-[#FBBF24]">
                        Admin
                      </span>
                    )}
                    <span className="text-[#94A3B8]">{formatTime(m.timestamp)}</span>
                  </div>
                  <p className="break-words text-sm leading-relaxed">{m.text}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Feedback error bar */}
      {feedback && (
        <div
          role="alert"
          className="flex items-center gap-2 border-t border-[#EF4444]/30 bg-[#EF4444]/10 px-4 py-2 text-xs text-[#FCA5A5]"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Input form */}
      <div className="border-t border-white/10 bg-[#111827]/90 p-3 sm:p-4">
        {isAuthenticated ? (
          <form onSubmit={handleSend} className="flex items-center gap-2">
            <label htmlFor="fan-chat-input" className="sr-only">
              Chat message
            </label>
            <input
              id="fan-chat-input"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder="React to the match…"
              className="flex-1 rounded-xl border border-white/10 bg-[#080D18] px-3.5 py-2.5 text-sm text-white placeholder-[#94A3B8] transition focus:border-[#00D09C] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send chat message"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#00D09C] px-4 text-sm font-bold text-[#080D18] transition hover:bg-[#00e6ac] disabled:opacity-50"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
            <span>Log in to join the live fan chat.</span>
            <Link
              to="/login"
              className="rounded-lg bg-[#00D09C] px-3 py-1.5 font-bold text-[#080D18] transition hover:bg-[#00e6ac]"
            >
              Login to Chat
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
