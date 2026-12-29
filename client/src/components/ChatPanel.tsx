import { MAX_CHAT_LENGTH, type ChatMessage } from '@siuuugames/shared';
import { ChevronDown, ChevronUp, MessageSquare, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';

interface ChatPanelProps {
  messages: ChatMessage[];
  currentPlayerId: string | null;
  disabled?: boolean;
  collapsibleMobile?: boolean;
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
  collapsibleMobile = false,
  onSendMessage,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [mobileOpen, setMobileOpen] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (collapsibleMobile && !mobileOpen) return;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, collapsibleMobile, mobileOpen]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || disabled) return;
    onSendMessage(trimmed);
    setDraft('');
  };

  const isBodyHiddenMobile = collapsibleMobile && !mobileOpen;

  return (
    <section
      className={`salon-glass flex flex-col rounded-2xl border-[#d4af37]/30 ${
        isBodyHiddenMobile ? 'h-auto lg:h-[520px]' : 'h-[360px] lg:h-[520px]'
      }`}
    >
      <div className="flex items-center gap-2 border-b border-[#d4af37]/20 px-4 py-3">
        <MessageSquare className="h-4 w-4 text-[#d4af37]" />
        <h2 className="text-sm font-bold tracking-wide text-[#fcfaf4]">Lounge Chat</h2>
        <span className="ml-auto rounded-full border border-[#d4af37]/25 bg-black/30 px-2 py-0.5 text-[10px] font-semibold text-[#e9d58a]/85">
          {messages.length} msgs
        </span>
        {collapsibleMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Collapse chat' : 'Expand chat'}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#d4af37]/30 bg-black/30 text-[#f3e3a1] transition hover:border-[#d4af37]/60 lg:hidden"
          >
            {mobileOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      <div
        className={`chat-scroll flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3 ${
          isBodyHiddenMobile ? 'hidden lg:block' : 'block'
        }`}
      >
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-[#c7b799]/65">
            No messages yet. Say salam to the table!
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.isSystem) {
              return (
                <div key={msg.id} className="py-0.5 text-center">
                  <span className="inline-block rounded-full border border-[#d4af37]/20 bg-black/35 px-2.5 py-1 text-[11px] text-[#d9ccb2]/80">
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
                  <span
                    className={
                      isSelf ? 'font-semibold text-[#f3e3a1]' : 'font-semibold text-emerald-300'
                    }
                  >
                    {isSelf ? 'You' : msg.senderNickname}
                  </span>
                  <span className="text-[#a89c85]/70">{formatTime(msg.timestamp)}</span>
                </div>
                <div
                  className={`max-w-[85%] break-words rounded-2xl px-3 py-2 text-sm leading-snug ${
                    isSelf
                      ? 'rounded-tr-sm border border-[#d4af37]/35 bg-[#d4af37]/15 text-[#fcfaf4]'
                      : 'rounded-tl-sm border border-white/10 bg-[#18120e]/85 text-[#f4efe4]'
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
        className={`items-center gap-2 border-t border-[#d4af37]/20 p-2.5 ${
          isBodyHiddenMobile ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={MAX_CHAT_LENGTH}
          disabled={disabled}
          placeholder="Write a message…"
          className="min-w-0 flex-1 rounded-xl border border-[#d4af37]/25 bg-black/45 px-3.5 py-2.5 text-sm text-[#fcfaf4] placeholder-[#a89c85]/55 outline-none transition focus:border-[#d4af37] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || draft.trim().length === 0}
          aria-label="Send message"
          className="lounge-gold-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}
