import { MAX_CHAT_LENGTH, type ChatMessage } from '@siuuugames/shared';
import { MessageSquare, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';

interface ChatPanelProps {
  messages: ChatMessage[];
  currentPlayerId: string | null;
  disabled?: boolean;
  onSendMessage: (text: string) => void;
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ChatPanel({
  messages,
  currentPlayerId,
  disabled = false,
  onSendMessage,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || disabled) return;
    onSendMessage(trimmed);
    setDraft('');
  };

  return (
    <section className="flex h-[380px] flex-col rounded-2xl border border-slate-800 bg-slate-900/70 lg:h-[520px]">
      <div className="flex items-center gap-2 border-b border-slate-800 px-4 py-3">
        <MessageSquare className="h-4 w-4 text-emerald-400" />
        <h2 className="text-sm font-semibold text-white">Room Chat</h2>
        <span className="ml-auto text-xs text-slate-500">{messages.length} msgs</span>
      </div>

      <div className="chat-scroll flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-slate-500">
            No messages yet. Say salam to the table!
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.isSystem) {
              return (
                <div key={msg.id} className="py-0.5 text-center">
                  <span className="inline-block rounded-full bg-slate-800/80 px-2.5 py-1 text-[11px] text-slate-400">
                    {msg.text}
                  </span>
                </div>
              );
            }

            const isSelf = msg.senderId === currentPlayerId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-0.5 flex items-baseline gap-1.5 px-1 text-[11px]">
                  <span className={isSelf ? 'font-semibold text-emerald-300' : 'font-semibold text-slate-300'}>
                    {isSelf ? 'You' : msg.senderNickname}
                  </span>
                  <span className="text-slate-500">{formatTime(msg.timestamp)}</span>
                </div>
                <div
                  className={`max-w-[85%] break-words rounded-2xl px-3 py-2 text-sm leading-snug ${
                    isSelf
                      ? 'rounded-tr-sm bg-emerald-600/25 text-emerald-50 border border-emerald-500/30'
                      : 'rounded-tl-sm bg-slate-800 text-slate-100 border border-slate-700/80'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-slate-800 p-2.5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={MAX_CHAT_LENGTH}
          disabled={disabled}
          placeholder="Write a message…"
          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-500 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || draft.trim().length === 0}
          aria-label="Send message"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 transition hover:bg-emerald-400 active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}
