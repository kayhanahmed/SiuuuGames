import type {
  ChatMessage,
  RoomState,
  SeatIndex,
  TwentyNineAction,
  TwentyNinePlayerPublicInfo,
  TwentyNinePlayerView,
} from '@siuuugames/shared';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Eye,
  History,
  LogOut,
  MessageSquare,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ChatPanel } from '../../components/ChatPanel';
import { BiddingPanel } from './BiddingPanel';
import { PlayingCard } from './PlayingCard';
import { PrePlayBar } from './PrePlayBar';
import { RoundSummaryModal } from './RoundSummaryModal';
import { ScoreHud } from './ScoreHud';
import { TrumpSelectModal } from './TrumpSelectModal';
import {
  getRelativePosition,
  isCardInList,
  seatAtPosition,
  sortHandBySuit,
  type RelativePosition,
} from './cardUtils';

interface TwentyNineTableProps {
  room: RoomState;
  view: TwentyNinePlayerView;
  currentPlayerId: string | null;
  connected: boolean;
  chat: ChatMessage[];
  isHost: boolean;
  busy?: boolean;
  copied: boolean;
  onAction: (action: TwentyNineAction) => void;
  onBackToLobby: () => void;
  onLeave: () => void;
  onCopyInvite: () => void;
  onSendMessage: (text: string) => void;
}

interface SeatPlaqueProps {
  info: TwentyNinePlayerPublicInfo;
  isTurn: boolean;
  isSelf?: boolean;
  online: boolean;
  compactStack?: boolean;
}

function SeatPlaque({ info, isTurn, isSelf = false, online, compactStack = true }: SeatPlaqueProps) {
  const teamClass =
    info.team === 'A'
      ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-200'
      : 'border-sky-400/50 bg-sky-400/15 text-sky-200';
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={`salon-glass flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${
          isTurn ? 'turn-pulse !border-[#d4af37]' : ''
        }`}
      >
        {info.isBidder && <Crown className="h-3.5 w-3.5 text-[#d4af37]" aria-label="Bidder" />}
        <span className="max-w-[88px] truncate font-semibold text-white">
          {info.nickname}
          {isSelf && <span className="ml-1 text-[10px] text-slate-400">(you)</span>}
        </span>
        <span className={`rounded-full border px-1.5 text-[10px] font-bold ${teamClass}`}>{info.team}</span>
        {info.isDealer && (
          <span className="rounded-full bg-[#d4af37] px-1.5 text-[10px] font-extrabold text-[#1a1405]" title="Dealer">
            D
          </span>
        )}
        {info.isFolded && (
          <span className="rounded-full bg-slate-600 px-1.5 text-[10px] font-semibold text-slate-100">Folded</span>
        )}
        {!online && <WifiOff className="h-3 w-3 text-rose-400" aria-label="Offline" />}
      </div>
      {!isSelf && (
        <div className="relative flex h-9 items-end">
          {info.cardCount === 0 ? (
            <span className="text-[10px] text-slate-500">no cards</span>
          ) : (
            <>
              {Array.from({ length: Math.min(info.cardCount, compactStack ? 4 : 8) }).map((_, i) => (
                <PlayingCard key={i} faceDown size="xs" className={i === 0 ? '' : '-ml-5'} />
              ))}
              <span className="absolute -top-1 -right-3 rounded-full bg-[#d4af37] px-1.5 text-[10px] font-bold text-[#1a1405]">
                {info.cardCount}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const TRICK_SLOT_CLASS: Record<RelativePosition, string> = {
  bottom: 'bottom-0 left-1/2 -translate-x-1/2',
  top: 'top-0 left-1/2 -translate-x-1/2',
  left: 'left-0 top-1/2 -translate-y-1/2',
  right: 'right-0 top-1/2 -translate-y-1/2',
};

export function TwentyNineTable({
  room,
  view,
  currentPlayerId,
  connected,
  chat,
  isHost,
  busy = false,
  copied,
  onAction,
  onBackToLobby,
  onLeave,
  onCopyInvite,
  onSendMessage,
}: TwentyNineTableProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'log'>('chat');
  const [seenChatCount, setSeenChatCount] = useState(chat.length);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (drawerOpen && drawerTab === 'chat') setSeenChatCount(chat.length);
  }, [drawerOpen, drawerTab, chat.length]);

  useEffect(() => {
    if (drawerOpen && drawerTab === 'log') logEndRef.current?.scrollIntoView({ block: 'end' });
  }, [drawerOpen, drawerTab, view.roundLog.length]);

  const unread = Math.max(0, chat.length - seenChatCount);
  const perspective: SeatIndex = view.mySeat ?? 0;
  const infoAt = (pos: RelativePosition) =>
    view.players.find((p) => p.seat === seatAtPosition(pos, perspective));
  const topInfo = infoAt('top');
  const leftInfo = infoAt('left');
  const rightInfo = infoAt('right');
  const selfInfo = infoAt('bottom');

  const isOnline = (playerId: string) => room.players.find((p) => p.playerId === playerId)?.connected ?? true;
  const playing = view.phase === 'PLAYING';
  const isMyTurn = view.mySeat !== null && view.turnSeat === view.mySeat;
  const myTurnPlaying = playing && isMyTurn;
  const sortedHand = sortHandBySuit(view.myHand);
  const seventh = view.trump.privateSeventhCard;
  const summaryOpen = view.phase === 'ROUND_OVER' || view.phase === 'MATCH_OVER';
  const hasFolded = selfInfo?.isFolded ?? false;

  const nameAt = (seat: SeatIndex) => view.players.find((p) => p.seat === seat)?.nickname ?? `Seat ${seat}`;

  const centerContent = () => {
    switch (view.phase) {
      case 'BIDDING':
        return <BiddingPanel view={view} onAction={onAction} />;
      case 'TRUMP_SELECT':
        return <TrumpSelectModal view={view} onAction={onAction} />;
      case 'PRE_PLAY_CALLS':
        return <PrePlayBar view={view} onAction={onAction} />;
      case 'PLAYING':
      case 'ROUND_OVER':
      case 'MATCH_OVER':
        return (
          <div className="flex flex-col items-center gap-3">
            <div className="relative h-52 w-60 sm:h-60 sm:w-72">
              {view.currentTrick.plays.map((play) => (
                <div key={`${view.trickNumber}-${play.seat}`} className={`absolute ${TRICK_SLOT_CLASS[getRelativePosition(play.seat, perspective)]}`}>
                  <PlayingCard card={play.card} size="md" animateEnter />
                </div>
              ))}
              {view.currentTrick.plays.length === 0 && playing && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                  Trick {view.trickNumber} · {view.turnSeat !== null ? `${nameAt(view.turnSeat)} leads` : ''}
                </div>
              )}
            </div>
            {playing && view.mustPlayTrump && (
              <div className="rounded-full border border-[#d4af37] bg-[#d4af37]/15 px-3 py-1 text-xs font-bold text-[#f3e3a1]">
                Must Play Trump
              </div>
            )}
            {playing && view.canRevealTrump && (
              <button
                type="button"
                onClick={() => onAction({ type: 'REVEAL_TRUMP' })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#e9d58a] to-[#b8912c] px-4 py-2 text-sm font-bold text-[#1a1405] shadow-lg active:scale-95"
              >
                <Eye className="h-4 w-4" />
                Reveal Trump
              </button>
            )}
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="salon-bg flex min-h-screen flex-col gap-2 px-2 py-2 sm:px-4">
      {/* Top bar */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-extrabold tracking-tight text-white">
            Siuuu<span className="text-[#d4af37]">Games</span>
          </span>
          <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono font-bold tracking-widest text-slate-200">
            {room.code}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              connected ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {connected ? 'Live' : 'Reconnecting…'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCopyInvite}
            className="salon-glass inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold text-slate-100"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Invite'}</span>
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="salon-glass relative inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold text-slate-100"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Chat &amp; Log</span>
            {unread > 0 && (
              <span className="absolute -top-1 -right-1 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                {unread}
              </span>
            )}
          </button>
          {isHost && (
            <button
              type="button"
              disabled={busy}
              onClick={onBackToLobby}
              className="salon-glass inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold text-slate-100 disabled:opacity-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to Lobby</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="salon-glass inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold text-rose-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </header>

      <ScoreHud view={view} />

      {/* Table */}
      <div className="salon-table mx-auto flex min-h-[420px] w-full max-w-4xl flex-1 flex-col items-center justify-between rounded-[40px] px-3 py-4 sm:rounded-[80px] sm:px-8">
        {topInfo && (
          <SeatPlaque
            info={topInfo}
            isTurn={view.turnSeat === topInfo.seat}
            online={isOnline(topInfo.playerId)}
          />
        )}

        <div className="grid w-full flex-1 grid-cols-[auto_1fr_auto] items-center gap-2 py-2">
          <div className="flex justify-center">
            {leftInfo && (
              <SeatPlaque info={leftInfo} isTurn={view.turnSeat === leftInfo.seat} online={isOnline(leftInfo.playerId)} />
            )}
          </div>
          <div className="relative flex min-h-[220px] items-center justify-center">
            <div className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,240,200,0.10),transparent_65%)]" />
            <div className="relative z-10 flex w-full justify-center">{centerContent()}</div>
            {playing && view.lastCompletedTrick && (
              <div className="absolute top-0 right-0 z-20">
                <button
                  type="button"
                  onClick={() => setShowLastTrick((v) => !v)}
                  className="salon-glass inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-100"
                >
                  <History className="h-3.5 w-3.5" />
                  Last Trick
                </button>
                {showLastTrick && (
                  <div className="salon-glass absolute top-8 right-0 w-56 rounded-xl p-2">
                    <div className="mb-1 text-[11px] text-slate-300">
                      Trick {view.lastCompletedTrick.trickNumber} · won by{' '}
                      <b className="text-[#f3e3a1]">{nameAt(view.lastCompletedTrick.winnerSeat)}</b> (+{view.lastCompletedTrick.points})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {view.lastCompletedTrick.plays.map((p) => (
                        <div key={p.seat} className="flex flex-col items-center">
                          <PlayingCard card={p.card} size="sm" highlight={p.seat === view.lastCompletedTrick?.winnerSeat} />
                          <span className="max-w-[44px] truncate text-[9px] text-slate-400">{nameAt(p.seat)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="flex justify-center">
            {rightInfo && (
              <SeatPlaque info={rightInfo} isTurn={view.turnSeat === rightInfo.seat} online={isOnline(rightInfo.playerId)} />
            )}
          </div>
        </div>

        {selfInfo && (
          <div className="flex flex-col items-center gap-1">
            <SeatPlaque
              info={selfInfo}
              isSelf
              isTurn={view.turnSeat === selfInfo.seat}
              online={isOnline(selfInfo.playerId)}
            />
            {isMyTurn && (playing || view.phase === 'BIDDING') && (
              <span className="rounded-full border border-[#d4af37]/60 bg-[#d4af37]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#f3e3a1]">
                Your Turn
              </span>
            )}
          </div>
        )}
      </div>

      {/* Hand dock */}
      <div className="flex min-h-[120px] items-end justify-center pb-2">
        {view.mySeat === null ? (
          <div className="salon-glass rounded-full px-4 py-2 text-xs text-slate-300">You are spectating this table.</div>
        ) : hasFolded ? (
          <div className="salon-glass rounded-full px-4 py-2 text-xs text-slate-300">
            Your hand is folded — your partner is playing Single Hand.
          </div>
        ) : (
          <div className="flex items-end justify-center px-2">
            {sortedHand.map((card, index) => {
              const mid = (sortedHand.length - 1) / 2;
              const offset = index - mid;
              const legal = myTurnPlaying && isCardInList(card, view.legalCards);
              const dim = myTurnPlaying && !legal;
              const isSeventh = seventh !== null && card.suit === seventh.suit && card.rank === seventh.rank;
              return (
                <div
                  key={`${card.suit}-${card.rank}`}
                  className={index === 0 ? '' : '-ml-7 sm:-ml-6'}
                  style={{
                    transform: `rotate(${offset * 3}deg) translateY(${Math.abs(offset) * 2.5}px)`,
                    transformOrigin: 'bottom center',
                    zIndex: index,
                  }}
                >
                  <PlayingCard
                    card={card}
                    size="lg"
                    playable={legal}
                    dimmed={dim}
                    badge={isSeventh ? '7th' : undefined}
                    onClick={legal ? () => onAction({ type: 'PLAY_CARD', card }) : undefined}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {summaryOpen && (
        <RoundSummaryModal
          view={view}
          isHost={isHost}
          busy={busy}
          onAction={onAction}
          onBackToLobby={onBackToLobby}
        />
      )}

      {/* Chat & Log drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={() => setDrawerOpen(false)}>
          <aside
            className="salon-glass flex h-full w-full max-w-sm flex-col gap-2 p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setDrawerTab('chat')}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    drawerTab === 'chat' ? 'bg-[#d4af37] text-[#1a1405]' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  Chat
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('log')}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    drawerTab === 'log' ? 'bg-[#d4af37] text-[#1a1405]' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  Round Log
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-full p-1.5 text-slate-300 hover:bg-white/10"
                aria-label="Close drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {drawerTab === 'chat' ? (
              <ChatPanel
                messages={chat}
                currentPlayerId={currentPlayerId}
                disabled={!connected}
                onSendMessage={onSendMessage}
              />
            ) : (
              <div className="chat-scroll flex-1 space-y-1.5 overflow-y-auto pr-1">
                {view.roundLog.length === 0 && <p className="text-xs text-slate-500">No events yet.</p>}
                {view.roundLog.map((entry) => (
                  <div key={entry.id} className="rounded-lg bg-white/5 px-2.5 py-1.5 text-xs text-slate-200">
                    <span className="mr-1.5 text-[10px] text-[#d4af37]">R{entry.roundNumber}</span>
                    {entry.message}
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
