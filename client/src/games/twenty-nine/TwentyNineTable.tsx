import {
  ALLOWED_REACTIONS,
  NUDGE_COOLDOWN_MS,
  REACTION_COOLDOWN_MS,
  type ChatMessage,
  type CompletedTrick,
  type RoomBotStatusEvent,
  type RoomNudgeEvent,
  type RoomReactionEvent,
  type RoomState,
  type SeatIndex,
  type TwentyNineAction,
  type TwentyNinePlayerPublicInfo,
  type TwentyNinePlayerView,
} from '@siuuugames/shared';
import {
  ArrowLeft,
  ArrowLeftRight,
  BellRing,
  Bot,
  Check,
  Copy,
  Crown,
  Eye,
  History,
  Lock,
  LogOut,
  MessageSquare,
  Smile,
  Sparkles,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChatPanel } from '../../components/ChatPanel';
import {
  playBid,
  playCard,
  playNudge,
  playPairBonus,
  playRoundEnd,
  playTrickWin,
  playTrumpReveal,
  playTurnChime,
} from '../../lib/sound';
import { BiddingPanel } from './BiddingPanel';
import { OpponentFan } from './OpponentFan';
import { PlayingCard } from './PlayingCard';
import { PrePlayBar } from './PrePlayBar';
import { RoundSummaryModal } from './RoundSummaryModal';
import { ScoreCard } from './ScoreCard';
import { ScoreHud } from './ScoreHud';
import { TrumpCardSlot } from './TrumpCardSlot';
import { TrumpSelectModal } from './TrumpSelectModal';
import {
  SUIT_META,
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
  lastReaction: RoomReactionEvent | null;
  lastNudge: RoomNudgeEvent | null;
  lastBotStatus: RoomBotStatusEvent | null;
  onAction: (action: TwentyNineAction) => void;
  onActivateBot: (targetPlayerId: string) => void;
  onBackToLobby: () => void;
  onLeave: () => void;
  onCopyInvite: () => void;
  onSendMessage: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onSendNudge: (targetPlayerId: string) => void;
}

interface SweepingTrickState {
  trick: CompletedTrick;
  winnerPos: RelativePosition;
  stage: 'hold' | 'sweep';
}

interface ActiveReaction {
  id: string;
  emoji: string;
}

interface PlaqueProps {
  info: TwentyNinePlayerPublicInfo;
  isTurn: boolean;
  isSelf?: boolean;
  online: boolean;
  botControlled?: boolean;
  reconnectingRemainingSec?: number | null;
  canActivateBot?: boolean;
  onActivateBot?: () => void;
  compact?: boolean;
  reaction?: ActiveReaction;
  canNudge?: boolean;
  nudgeCooldownSec?: number;
  onNudge?: () => void;
}

function Plaque({
  info,
  isTurn,
  isSelf = false,
  online,
  botControlled = false,
  reconnectingRemainingSec = null,
  canActivateBot = false,
  onActivateBot,
  compact = false,
  reaction,
  canNudge = false,
  nudgeCooldownSec = 0,
  onNudge,
}: PlaqueProps) {
  const teamClass =
    info.team === 'A'
      ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-200'
      : 'border-sky-400/50 bg-sky-400/15 text-sky-200';
  const showGraceReconnecting = !online && !botControlled;

  return (
    <div className={`relative flex items-center ${compact ? 'flex-col gap-1' : 'flex-row gap-1.5'}`}>
      {reaction && (
        <div
          key={reaction.id}
          className="reaction-bubble pointer-events-none absolute -top-9 left-1/2 z-40 rounded-full border border-[#d4af37]/60 bg-[#0b1917]/90 px-2.5 py-0.5 text-xl shadow-lg backdrop-blur-md sm:text-2xl"
          aria-live="polite"
        >
          {reaction.emoji}
        </div>
      )}

      <div
        className={`salon-glass flex items-center text-xs ${
          compact
            ? 'max-w-[78px] flex-col gap-0.5 rounded-2xl px-1.5 py-1 sm:max-w-[106px] sm:px-2'
            : 'flex-row flex-wrap justify-center gap-1 rounded-full px-2.5 py-1 sm:gap-1.5 sm:px-3 sm:py-1.5'
        } ${isTurn ? 'turn-pulse' : ''} ${botControlled ? 'border-cyan-300/60' : showGraceReconnecting ? 'border-amber-400/55' : ''}`}
      >
        <div className="flex items-center justify-center gap-1">
          {info.isBidder && <Crown className="h-3 w-3 shrink-0 text-[#d4af37] sm:h-3.5 sm:w-3.5" aria-label="Bidder" />}
          <span className={`truncate font-semibold text-white ${compact ? 'max-w-[58px] text-[10.5px] sm:max-w-[72px] sm:text-xs' : 'max-w-[88px] sm:max-w-[96px]'}`}>
            {info.nickname}
            {isSelf && <span className="ml-1 text-[10px] font-normal text-slate-400">(you)</span>}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1">
          <span className={`rounded-full border px-1.5 text-[9.5px] font-bold sm:text-[10px] ${teamClass}`}>{info.team}</span>
          {info.isDealer && (
            <span className="rounded-full bg-[#d4af37] px-1.5 text-[9.5px] font-extrabold text-[#1a1405] sm:text-[10px]" title="Dealer">
              D
            </span>
          )}
          {info.isFolded && (
            <span className="rounded-full bg-slate-600 px-1.5 text-[9.5px] font-semibold text-slate-100 sm:text-[10px]">Folded</span>
          )}
          {botControlled && (
            <span
              className="inline-flex items-center gap-0.5 rounded-full border border-cyan-300/85 bg-cyan-950/95 px-1.5 py-0.5 text-[9.5px] font-extrabold tracking-wide text-cyan-200 shadow-sm sm:text-[10px]"
              title="Controlled by 29 Bot until player reconnects"
            >
              <Bot className="h-2.5 w-2.5 text-cyan-300 sm:h-3 sm:w-3" />
              Bot
            </span>
          )}
        </div>

        {showGraceReconnecting && (
          <div className="flex items-center gap-1 text-[9.5px] font-semibold whitespace-nowrap text-amber-300 sm:text-[10px]">
            <WifiOff className="h-2.5 w-2.5 shrink-0 animate-pulse" aria-hidden="true" />
            <span>
              {compact ? 'Reconn…' : 'Reconnecting…'}
              {reconnectingRemainingSec !== null ? ` ${reconnectingRemainingSec}s` : ''}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1">
        {canActivateBot && onActivateBot && (
          <button
            type="button"
            onClick={onActivateBot}
            title={`Let bot take over immediately for ${info.nickname}`}
            className="salon-glass inline-flex h-6 items-center gap-1 rounded-full border-cyan-300/60 bg-cyan-950/85 px-2 text-[9.5px] font-extrabold whitespace-nowrap text-cyan-200 transition hover:border-cyan-200 hover:bg-cyan-900/90 active:scale-95 sm:h-7 sm:px-2.5 sm:text-[10px]"
          >
            <Bot className="h-3 w-3 shrink-0 text-cyan-300" />
            <span>Let Bot Play</span>
          </button>
        )}

        {canNudge && onNudge && (
          <button
            type="button"
            disabled={nudgeCooldownSec > 0}
            onClick={onNudge}
            title={
              nudgeCooldownSec > 0
                ? `Nudge available in ${nudgeCooldownSec}s`
                : `Gently nudge ${info.nickname}`
            }
            aria-label={`Nudge ${info.nickname}`}
            className="salon-glass inline-flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-bold text-[#f3e3a1] transition hover:border-[#d4af37] hover:bg-[#d4af37]/20 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 sm:h-7"
          >
            <BellRing className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            {nudgeCooldownSec > 0 && <span>{nudgeCooldownSec}s</span>}
          </button>
        )}
      </div>
    </div>
  );
}

/** Centered panel layered over the felt (nudged slightly right on tablet/desktop to clear the upper-left Chaka tray). */
function TableOverlay({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center p-2.5 sm:p-4 sm:pl-14 lg:pl-20">
      <div className="pointer-events-auto flex max-h-full w-full justify-center overflow-y-auto">{children}</div>
    </div>
  );
}

const TRICK_SLOT_CLASS: Record<RelativePosition, string> = {
  bottom: 'trick-slot trick-slot-bottom',
  top: 'trick-slot trick-slot-top',
  left: 'trick-slot trick-slot-left',
  right: 'trick-slot trick-slot-right',
};

const SWEEP_CLASS: Record<RelativePosition, string> = {
  bottom: 'trick-sweep-bottom',
  top: 'trick-sweep-top',
  left: 'trick-sweep-left',
  right: 'trick-sweep-right',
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
  lastReaction,
  lastNudge,
  lastBotStatus,
  onAction,
  onActivateBot,
  onBackToLobby,
  onLeave,
  onCopyInvite,
  onSendMessage,
  onSendReaction,
  onSendNudge,
}: TwentyNineTableProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'log'>('chat');
  const [seenChatCount, setSeenChatCount] = useState(chat.length);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [sweepingTrick, setSweepingTrick] = useState<SweepingTrickState | null>(null);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [reactionCoolingDown, setReactionCoolingDown] = useState(false);
  const [activeReactions, setActiveReactions] = useState<Record<string, ActiveReaction>>({});
  const [nudgeCooldownUntil, setNudgeCooldownUntil] = useState(0);
  const [nudgeCooldownSec, setNudgeCooldownSec] = useState(0);
  const [nudgeToast, setNudgeToast] = useState<string | null>(null);
  const [botToast, setBotToast] = useState<{ text: string; isBot: boolean } | null>(null);
  const [revealPopup, setRevealPopup] = useState<{
    suit: TwentyNinePlayerView['trump']['revealedSuit'];
    isReverse: boolean;
    marriage: {
      holderName: string;
      isBiddingTeam: boolean;
      adjustment: -4 | 4;
      oldTarget: number | null;
      newTarget: number;
    } | null;
  } | null>(null);
  const [graceTickNow, setGraceTickNow] = useState(() => Date.now());
  const [turnPillShaking, setTurnPillShaking] = useState(false);

  // Auto-dismiss Marriage / Reverse reveal popup after 4.8s
  useEffect(() => {
    if (!revealPopup) return;
    const timer = window.setTimeout(() => setRevealPopup(null), 4800);
    return () => window.clearTimeout(timer);
  }, [revealPopup]);

  const logEndRef = useRef<HTMLDivElement | null>(null);
  const prevTrickMetaRef = useRef({
    round: view.roundNumber,
    completed: view.completedTricksCount,
  });
  const sweepTimersRef = useRef<number[]>([]);
  const reactionTimersRef = useRef<Record<string, number>>({});
  const lastProcessedReactionIdRef = useRef<string | null>(null);
  const lastProcessedNudgeTsRef = useRef<number | null>(null);
  const lastProcessedBotStatusIdRef = useRef<string | null>(null);

  const perspective: SeatIndex = view.mySeat ?? 0;
  const weTeam = view.myTeam ?? 'A';
  const theyTeam = weTeam === 'A' ? 'B' : 'A';
  const isTurnPhase =
    view.phase === 'BIDDING' || view.phase === 'TRUMP_SELECT' || view.phase === 'PLAYING';
  const isMyTurn = view.mySeat !== null && view.turnSeat === view.mySeat;

  // Sound transition tracking (initialized with current view so mounting mid-game stays quiet)
  const prevSoundRef = useRef({
    round: view.roundNumber,
    phase: view.phase,
    playsLen: view.currentTrick.plays.length,
    completedTricks: view.completedTricksCount,
    highestBid: view.bidding.highestBid,
    trumpRevealed: view.trump.revealed,
    hasPairBonus: view.trump.pairBonus !== null,
    isMyTurn: isTurnPhase && isMyTurn,
  });

  useEffect(() => {
    const prev = prevSoundRef.current;
    const nowMyTurn = isTurnPhase && isMyTurn;
    const pendingTimers: number[] = [];

    if (prev.round === view.roundNumber) {
      // Card played into center or completed trick
      if (
        view.currentTrick.plays.length > prev.playsLen ||
        view.completedTricksCount > prev.completedTricks
      ) {
        playCard();
      }

      // New bid placed
      if (
        view.bidding.highestBid !== prev.highestBid &&
        view.bidding.highestBid !== null
      ) {
        playBid();
      }

      // Trump revealed
      const justRevealed = view.trump.revealed && !prev.trumpRevealed;
      const justGotPair = view.trump.pairBonus !== null && !prev.hasPairBonus;
      if (justRevealed) {
        playTrumpReveal();
      }

      // Automatic Pair / Marriage bonus detected
      if (justGotPair) {
        pendingTimers.push(window.setTimeout(() => playPairBonus(), 180));
      }

      // Show dedicated popup when Marriage (-4 / +4) and/or Reverse is revealed with trump
      if ((justRevealed && (view.isReverse || view.trump.pairBonus !== null)) || (justGotPair && !justRevealed)) {
        const pb = view.trump.pairBonus;
        const holder = pb ? view.players.find((p) => p.seat === pb.seat) : null;
        setRevealPopup({
          suit: view.trump.revealedSuit,
          isReverse: view.isReverse,
          marriage: pb
            ? {
                holderName: holder?.nickname ?? `Seat ${pb.seat}`,
                isBiddingTeam: pb.adjustment < 0,
                adjustment: pb.adjustment,
                oldTarget: view.bidAmount,
                newTarget: pb.newTarget,
              }
            : null,
        });
      }

      // Trick won
      if (view.completedTricksCount > prev.completedTricks && view.lastCompletedTrick) {
        const isMyTeamWin = view.lastCompletedTrick.winnerTeam === weTeam;
        pendingTimers.push(window.setTimeout(() => playTrickWin(isMyTeamWin), 220));
      }

      // Round or match finished
      if (
        (view.phase === 'ROUND_OVER' || view.phase === 'MATCH_OVER') &&
        prev.phase !== 'ROUND_OVER' &&
        prev.phase !== 'MATCH_OVER' &&
        view.lastRoundResult
      ) {
        const myTeam = view.myTeam;
        const won = myTeam
          ? view.phase === 'MATCH_OVER'
            ? view.matchWinner === myTeam
            : view.lastRoundResult.scoringTeam === myTeam
              ? view.lastRoundResult.succeeded
              : !view.lastRoundResult.succeeded
          : true;
        pendingTimers.push(window.setTimeout(() => playRoundEnd(won), 340));
      }
    }

    // Became my turn (works across round transitions too)
    if (nowMyTurn && !prev.isMyTurn) {
      pendingTimers.push(window.setTimeout(() => playTurnChime(), 120));
    }

    prevSoundRef.current = {
      round: view.roundNumber,
      phase: view.phase,
      playsLen: view.currentTrick.plays.length,
      completedTricks: view.completedTricksCount,
      highestBid: view.bidding.highestBid,
      trumpRevealed: view.trump.revealed,
      hasPairBonus: view.trump.pairBonus !== null,
      isMyTurn: nowMyTurn,
    };

    return () => {
      for (const id of pendingTimers) window.clearTimeout(id);
    };
  }, [
    view.roundNumber,
    view.phase,
    view.currentTrick.plays.length,
    view.completedTricksCount,
    view.bidding.highestBid,
    view.trump.revealed,
    view.trump.pairBonus,
    view.lastCompletedTrick,
    view.lastRoundResult,
    view.matchWinner,
    view.myTeam,
    weTeam,
    isTurnPhase,
    isMyTurn,
  ]);

  // Clear pending timers on unmount
  useEffect(() => {
    return () => {
      for (const id of sweepTimersRef.current) window.clearTimeout(id);
      sweepTimersRef.current = [];
      for (const id of Object.values(reactionTimersRef.current)) window.clearTimeout(id);
      reactionTimersRef.current = {};
    };
  }, []);

  // Floating emoji reaction bubble lifecycle (~2.5s)
  useEffect(() => {
    if (!lastReaction || lastReaction.id === lastProcessedReactionIdRef.current) return;
    lastProcessedReactionIdRef.current = lastReaction.id;

    const { playerId, id, emoji } = lastReaction;
    setActiveReactions((prev) => ({ ...prev, [playerId]: { id, emoji } }));

    if (reactionTimersRef.current[playerId]) {
      window.clearTimeout(reactionTimersRef.current[playerId]);
    }
    reactionTimersRef.current[playerId] = window.setTimeout(() => {
      setActiveReactions((prev) => {
        if (prev[playerId]?.id !== id) return prev;
        const next = { ...prev };
        delete next[playerId];
        return next;
      });
      delete reactionTimersRef.current[playerId];
    }, 2550);
  }, [lastReaction]);

  // Incoming gentle turn nudge handling
  useEffect(() => {
    if (!lastNudge || lastNudge.timestamp === lastProcessedNudgeTsRef.current) return;
    lastProcessedNudgeTsRef.current = lastNudge.timestamp;

    setNudgeCooldownUntil(Date.now() + NUDGE_COOLDOWN_MS);

    if (currentPlayerId && lastNudge.targetPlayerId === currentPlayerId) {
      playNudge();
      setTurnPillShaking(true);
      setNudgeToast(`${lastNudge.fromNickname} nudged you — your turn!`);

      const shakeTimer = window.setTimeout(() => setTurnPillShaking(false), 1200);
      const toastTimer = window.setTimeout(() => setNudgeToast(null), 3200);
      return () => {
        window.clearTimeout(shakeTimer);
        window.clearTimeout(toastTimer);
      };
    }
    return undefined;
  }, [lastNudge, currentPlayerId]);

  // Countdown tick for the 10s room-wide nudge cooldown
  useEffect(() => {
    if (nudgeCooldownUntil <= Date.now()) {
      setNudgeCooldownSec(0);
      return;
    }

    const updateRemaining = () => {
      const rem = Math.max(0, Math.ceil((nudgeCooldownUntil - Date.now()) / 1000));
      setNudgeCooldownSec(rem);
    };
    updateRemaining();
    const id = window.setInterval(updateRemaining, 500);
    return () => window.clearInterval(id);
  }, [nudgeCooldownUntil]);

  // Bot takeover / player return toast banner
  useEffect(() => {
    if (!lastBotStatus || lastBotStatus.id === lastProcessedBotStatusIdRef.current) return;
    lastProcessedBotStatusIdRef.current = lastBotStatus.id;

    setBotToast({
      text: lastBotStatus.botControlled
        ? `Bot is playing for ${lastBotStatus.nickname}`
        : `${lastBotStatus.nickname} is back`,
      isBot: lastBotStatus.botControlled,
    });

    const timer = window.setTimeout(() => setBotToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [lastBotStatus]);

  // Live 1s countdown tick while any seated player is inside the 25s reconnect grace window
  const hasGraceDisconnection = room.players.some(
    (p) => p.seat !== null && !p.connected && !p.botControlled,
  );
  useEffect(() => {
    if (!hasGraceDisconnection) return;
    setGraceTickNow(Date.now());
    const id = window.setInterval(() => setGraceTickNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasGraceDisconnection]);

  // Trigger hold (600ms) -> sweep (450ms) animation whenever a trick completes
  useEffect(() => {
    const prev = prevTrickMetaRef.current;

    if (prev.round !== view.roundNumber) {
      for (const id of sweepTimersRef.current) window.clearTimeout(id);
      sweepTimersRef.current = [];
      setSweepingTrick(null);
      prevTrickMetaRef.current = {
        round: view.roundNumber,
        completed: view.completedTricksCount,
      };
      return;
    }

    if (view.completedTricksCount > prev.completed && view.lastCompletedTrick) {
      for (const id of sweepTimersRef.current) window.clearTimeout(id);
      sweepTimersRef.current = [];

      const winnerPos = getRelativePosition(view.lastCompletedTrick.winnerSeat, perspective);
      setSweepingTrick({
        trick: view.lastCompletedTrick,
        winnerPos,
        stage: 'hold',
      });

      const toSweep = window.setTimeout(() => {
        setSweepingTrick((current) => (current ? { ...current, stage: 'sweep' } : null));
      }, 600);
      const toClear = window.setTimeout(() => {
        setSweepingTrick(null);
      }, 1050);
      sweepTimersRef.current = [toSweep, toClear];
    }

    prevTrickMetaRef.current = {
      round: view.roundNumber,
      completed: view.completedTricksCount,
    };
  }, [view.roundNumber, view.completedTricksCount, view.lastCompletedTrick, perspective]);

  // If someone plays the next trick quickly during the hold phase, sweep immediately
  useEffect(() => {
    if (view.currentTrick.plays.length > 0 && sweepingTrick?.stage === 'hold') {
      setSweepingTrick((current) => (current ? { ...current, stage: 'sweep' } : null));
    }
  }, [view.currentTrick.plays.length, sweepingTrick?.stage]);

  useEffect(() => {
    if (drawerOpen && drawerTab === 'chat') setSeenChatCount(chat.length);
  }, [drawerOpen, drawerTab, chat.length]);

  useEffect(() => {
    if (drawerOpen && drawerTab === 'log') logEndRef.current?.scrollIntoView({ block: 'end' });
  }, [drawerOpen, drawerTab, view.roundLog.length]);

  const handlePickReaction = (emoji: string) => {
    if (reactionCoolingDown || !connected) return;
    onSendReaction(emoji);
    setReactionsOpen(false);
    setReactionCoolingDown(true);
    window.setTimeout(() => setReactionCoolingDown(false), REACTION_COOLDOWN_MS);
  };

  const handleNudgePlayer = (targetPlayerId: string) => {
    if (nudgeCooldownSec > 0 || !connected) return;
    setNudgeCooldownUntil(Date.now() + NUDGE_COOLDOWN_MS);
    onSendNudge(targetPlayerId);
  };

  const unread = Math.max(0, chat.length - seenChatCount);
  const infoAt = (pos: RelativePosition) =>
    view.players.find((p) => p.seat === seatAtPosition(pos, perspective));
  const topInfo = infoAt('top');
  const leftInfo = infoAt('left');
  const rightInfo = infoAt('right');
  const selfInfo = infoAt('bottom');

  const roomPlayerById = (playerId: string) => room.players.find((p) => p.playerId === playerId);
  const isOnline = (playerId: string) => roomPlayerById(playerId)?.connected ?? true;
  const isBotControlled = (playerId: string) => roomPlayerById(playerId)?.botControlled ?? false;
  const getReconnectingSec = (playerId: string): number | null => {
    const rp = roomPlayerById(playerId);
    if (!rp || rp.connected || rp.botControlled || !rp.disconnectedAt) return null;
    const graceMs = room.botTakeoverGraceMs ?? 45_000;
    return Math.max(0, Math.ceil((graceMs - (graceTickNow - rp.disconnectedAt)) / 1000));
  };

  const playing = view.phase === 'PLAYING';
  const myTurnPlaying = playing && isMyTurn;
  const sortedHand = sortHandBySuit(view.myHand);
  const summaryOpen = view.phase === 'ROUND_OVER' || view.phase === 'MATCH_OVER';
  const hasFolded = selfInfo?.isFolded ?? false;
  const isSpectator = view.mySeat === null;

  const canNudgeSeat = (info: TwentyNinePlayerPublicInfo) =>
    !isSpectator &&
    isTurnPhase &&
    view.turnSeat === info.seat &&
    info.playerId !== currentPlayerId &&
    !isBotControlled(info.playerId);

  const canHostActivateBot = (info: TwentyNinePlayerPublicInfo) =>
    isHost && !isOnline(info.playerId) && !isBotControlled(info.playerId);

  const nameAt = (seat: SeatIndex) => view.players.find((p) => p.seat === seat)?.nickname ?? `Seat ${seat}`;

  const showTrickArea = playing || summaryOpen || sweepingTrick !== null;
  const showModeBadge = playing && (view.isReverse || view.trump.mode === 'JOKER');
  const showStatusColumn = playing && (showModeBadge || view.mustPlayTrump || view.canRevealTrump);

  const handCount = sortedHand.length;
  const mobileHandMlExpr =
    handCount >= 8
      ? 'clamp(-32px, calc((100vw - 96px) / 7 - 70px), -20px)'
      : handCount === 7
        ? 'clamp(-26px, calc((100vw - 96px) / 6 - 70px), -16px)'
        : handCount === 6
          ? '-18px'
          : handCount === 5
            ? '-14px'
            : '-10px';

  return (
    <div className="salon-bg relative flex min-h-[100svh] flex-col gap-1.5 px-2 py-1.5 sm:min-h-screen sm:gap-2 sm:px-4 sm:py-2">
      {/* Gentle turn nudge toast */}
      {nudgeToast && (
        <div
          role="status"
          className="salon-glass turn-pulse fixed top-14 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border-[#d4af37] px-4 py-2 text-xs font-semibold text-[#f3e3a1] shadow-xl sm:text-sm"
        >
          <BellRing className="h-4 w-4 shrink-0 text-[#d4af37]" />
          <span>{nudgeToast}</span>
        </div>
      )}

      {/* Non-intrusive Bot Takeover / Player Return Banner */}
      {botToast && (
        <div
          role="status"
          aria-live="polite"
          className={`salon-glass fixed ${nudgeToast ? 'top-26' : 'top-14'} left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-xs font-bold shadow-xl sm:text-sm ${
            botToast.isBot
              ? 'border-cyan-300/75 text-cyan-100'
              : 'border-emerald-400/75 text-emerald-200'
          }`}
        >
          {botToast.isBot ? (
            <Bot className="h-4 w-4 shrink-0 text-cyan-300" />
          ) : (
            <Check className="h-4 w-4 shrink-0 text-emerald-300" />
          )}
          <span>{botToast.text}</span>
        </div>
      )}

      {/* Marriage & Reverse Trump-Reveal Popup */}
      {revealPopup && (
        <div
          role="status"
          aria-live="assertive"
          onClick={() => setRevealPopup(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="salon-modal relative w-full max-w-xs rounded-3xl p-5 text-center shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setRevealPopup(null)}
              aria-label="Dismiss notice"
              className="absolute top-3 right-3 inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>

            {revealPopup.suit && (
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#d4af37]/65 bg-[#f8f3e9] px-3 py-1 text-xs font-extrabold text-[#14181f] shadow-md">
                <span className={`text-sm leading-none ${SUIT_META[revealPopup.suit].textClass}`}>
                  {SUIT_META[revealPopup.suit].symbol}
                </span>
                <span>{SUIT_META[revealPopup.suit].label} Trump Revealed</span>
              </div>
            )}

            {revealPopup.isReverse && (
              <div className="mt-2 rounded-2xl border border-[#d4af37]/60 bg-[#d4af37]/12 px-3.5 py-3">
                <div className="flex items-center justify-center gap-1.5 text-sm font-extrabold tracking-wide text-[#f3e3a1]">
                  <ArrowLeftRight className="h-4 w-4 text-[#d4af37]" />
                  <span>REVERSE ACTIVE</span>
                </div>
                <p className="mt-1 text-xs text-slate-200">
                  <b className="text-white">7 is highest, J is lowest</b> for the rest of this round.
                </p>
              </div>
            )}

            {revealPopup.marriage && (
              <div
                className={`mt-2.5 rounded-2xl border px-3.5 py-3 ${
                  revealPopup.marriage.isBiddingTeam
                    ? 'border-emerald-400/55 bg-emerald-500/12'
                    : 'border-amber-400/60 bg-amber-500/12'
                }`}
              >
                <div className="flex items-center justify-center gap-1.5 text-sm font-extrabold tracking-wide text-[#f3e3a1]">
                  <Sparkles className="h-4 w-4 text-[#d4af37]" />
                  <span>ROYAL MARRIAGE (K + Q)</span>
                </div>
                <p className="mt-1 text-xs text-slate-100">
                  <b className="text-white">{revealPopup.marriage.holderName}</b>{' '}
                  ({revealPopup.marriage.isBiddingTeam ? 'Trump Setter Team' : 'Opponent Team'})
                </p>
                <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-[#d4af37]/60 bg-black/40 px-3 py-1 text-xs font-extrabold">
                  <span
                    className={
                      revealPopup.marriage.isBiddingTeam ? 'text-emerald-300' : 'text-amber-300'
                    }
                  >
                    {revealPopup.marriage.adjustment > 0 ? '+4 Call' : '−4 Call'}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-white">
                    Target{' '}
                    {revealPopup.marriage.oldTarget !== null
                      ? `${revealPopup.marriage.oldTarget} → ${revealPopup.marriage.newTarget}`
                      : revealPopup.marriage.newTarget}
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setRevealPopup(null)}
              className="mt-4 w-full rounded-xl bg-gradient-to-b from-[#f3e3a1] via-[#d4af37] to-[#9a7420] py-2 text-xs font-extrabold tracking-wide text-[#1a1405] shadow active:scale-[0.98]"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Top bar (streamlined on mobile to maximize table space) */}
      <header className="flex items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 text-xs sm:gap-2">
          <span className="font-extrabold tracking-tight text-white">
            Siuuu<span className="text-[#d4af37]">Games</span>
          </span>
          <span className="hidden max-w-[160px] truncate font-semibold text-[#f3e3a1]/90 md:inline">
            {room.roomName}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[11px] font-bold tracking-widest text-slate-200">
            {room.hasPassword && <Lock className="h-2.5 w-2.5 text-[#d4af37]" />}
            {room.code}
          </span>
          <span
            title={connected ? 'Live' : 'Reconnecting…'}
            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold sm:px-2 ${
              connected ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            <span className="hidden sm:inline">{connected ? 'Live' : 'Reconnecting…'}</span>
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

      {/* Table Stage — on mobile (< sm) "We | Trump | They" sits cleanly above the oval;
          on sm+ the exact same DOM node sits inlaid inside the top-left of .table-felt */}
      <div className="relative flex flex-1 flex-col items-center justify-center px-0.5 sm:px-3">
        <div className="table-board-wrap">
          <div className="felt-chaka-tray z-20 flex items-start gap-2.5 rounded-2xl px-3.5 py-1 sm:absolute sm:top-[14%] sm:left-[13%] sm:origin-top-left sm:scale-[0.84] sm:gap-2 sm:px-2.5 sm:py-1.5 lg:top-[14.5%] lg:left-[12.5%] lg:scale-100">
            <ScoreCard
              label="We"
              team={weTeam}
              score={view.matchScores[weTeam]}
              slideDirection="left"
              highlight
            />
            <div className="mt-3.5 h-9 w-px bg-[#d4af37]/25 sm:mt-5 sm:h-14" aria-hidden="true" />
            <TrumpCardSlot view={view} />
            <div className="mt-3.5 h-9 w-px bg-[#d4af37]/25 sm:mt-5 sm:h-14" aria-hidden="true" />
            <ScoreCard
              label="They"
              team={theyTeam}
              score={view.matchScores[theyTeam]}
              slideDirection="right"
            />
          </div>

          <div className="table-stage">
            <div className="table-trim">
              <div className="table-felt">
                {/* Top player (partner) — inline controls so fan hugs right below nameplate */}
                <div className="absolute top-[3%] left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1 sm:gap-1.5">
                  {topInfo && (
                    <>
                      <Plaque
                        info={topInfo}
                        isTurn={view.turnSeat === topInfo.seat}
                        online={isOnline(topInfo.playerId)}
                        botControlled={isBotControlled(topInfo.playerId)}
                        reconnectingRemainingSec={getReconnectingSec(topInfo.playerId)}
                        canActivateBot={canHostActivateBot(topInfo)}
                        onActivateBot={() => onActivateBot(topInfo.playerId)}
                        reaction={activeReactions[topInfo.playerId]}
                        canNudge={canNudgeSeat(topInfo)}
                        nudgeCooldownSec={nudgeCooldownSec}
                        onNudge={() => handleNudgePlayer(topInfo.playerId)}
                      />
                      <OpponentFan count={topInfo.cardCount} side="top" />
                    </>
                  )}
                </div>

                {/* Left opponent — centered at 50% matching center trick */}
                <div className="absolute top-1/2 left-[2%] z-10 flex -translate-y-1/2 flex-col items-center gap-1 sm:left-[2.5%] sm:gap-1.5">
                  {leftInfo && (
                    <>
                      <Plaque
                        compact
                        info={leftInfo}
                        isTurn={view.turnSeat === leftInfo.seat}
                        online={isOnline(leftInfo.playerId)}
                        botControlled={isBotControlled(leftInfo.playerId)}
                        reconnectingRemainingSec={getReconnectingSec(leftInfo.playerId)}
                        canActivateBot={canHostActivateBot(leftInfo)}
                        onActivateBot={() => onActivateBot(leftInfo.playerId)}
                        reaction={activeReactions[leftInfo.playerId]}
                        canNudge={canNudgeSeat(leftInfo)}
                        nudgeCooldownSec={nudgeCooldownSec}
                        onNudge={() => handleNudgePlayer(leftInfo.playerId)}
                      />
                      <OpponentFan count={leftInfo.cardCount} side="left" />
                    </>
                  )}
                </div>

                {/* Right opponent — centered at 50% matching center trick */}
                <div className="absolute top-1/2 right-[2%] z-10 flex -translate-y-1/2 flex-col items-center gap-1 sm:right-[2.5%] sm:gap-1.5">
                  {rightInfo && (
                    <>
                      <Plaque
                        compact
                        info={rightInfo}
                        isTurn={view.turnSeat === rightInfo.seat}
                        online={isOnline(rightInfo.playerId)}
                        botControlled={isBotControlled(rightInfo.playerId)}
                        reconnectingRemainingSec={getReconnectingSec(rightInfo.playerId)}
                        canActivateBot={canHostActivateBot(rightInfo)}
                        onActivateBot={() => onActivateBot(rightInfo.playerId)}
                        reaction={activeReactions[rightInfo.playerId]}
                        canNudge={canNudgeSeat(rightInfo)}
                        nudgeCooldownSec={nudgeCooldownSec}
                        onNudge={() => handleNudgePlayer(rightInfo.playerId)}
                      />
                      <OpponentFan count={rightInfo.cardCount} side="right" />
                    </>
                  )}
                </div>

                {/* Self plaque on the bottom rail */}
                <div className="absolute bottom-[3%] left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1">
                  {isMyTurn && isTurnPhase && (
                    <span
                      className={`rounded-full border border-[#d4af37]/60 bg-[#d4af37]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#f3e3a1] ${
                        turnPillShaking ? 'nudge-shake border-[#f3e3a1] bg-[#d4af37]/35' : ''
                      }`}
                    >
                      Your Turn
                    </span>
                  )}
                  {selfInfo && (
                    <Plaque
                      info={selfInfo}
                      isSelf={!isSpectator}
                      isTurn={view.turnSeat === selfInfo.seat}
                      online={isOnline(selfInfo.playerId)}
                      botControlled={isBotControlled(selfInfo.playerId)}
                      reaction={activeReactions[selfInfo.playerId]}
                    />
                  )}
                </div>

                {/* Last trick peek (bottom-right corner, compact on mobile so it clears Reveal Trump) */}
                {playing && view.lastCompletedTrick && (
                  <div className="absolute right-[8.5%] bottom-[12.5%] z-30 sm:right-[16%] sm:bottom-[14%]">
                    <button
                      type="button"
                      onClick={() => setShowLastTrick((v) => !v)}
                      aria-label="Last Trick"
                      className="salon-glass inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold text-slate-100 sm:px-2.5 sm:text-[11px]"
                    >
                      <History className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      <span className="sm:hidden">Last</span>
                      <span className="hidden sm:inline">Last Trick</span>
                    </button>
                    {showLastTrick && (
                      <div className="salon-glass absolute right-0 bottom-9 z-40 w-56 rounded-xl p-2">
                        <div className="mb-1 text-[11px] text-slate-300">
                          Trick {view.lastCompletedTrick.trickNumber} · won by{' '}
                          <b className="text-[#f3e3a1]">{nameAt(view.lastCompletedTrick.winnerSeat)}</b> (+
                          {view.lastCompletedTrick.points})
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {view.lastCompletedTrick.plays.map((p) => (
                            <div key={p.seat} className="flex flex-col items-center">
                              <PlayingCard
                                card={p.card}
                                size="sm"
                                highlight={p.seat === view.lastCompletedTrick?.winnerSeat}
                              />
                              <span className="max-w-[44px] truncate text-[9px] text-slate-400">{nameAt(p.seat)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Strictly centered trick play area (top-1/2 on all viewports) + sweeping animation layer */}
                {showTrickArea && (
                  <div className="pointer-events-none absolute top-1/2 left-1/2 z-20 h-[156px] w-[156px] -translate-x-1/2 -translate-y-1/2 sm:h-[210px] sm:w-[220px]">
                    {/* Completed trick sweeping toward the winning player's seat */}
                    {sweepingTrick && (
                      <div
                        className={`trick-sweep-layer z-10 ${
                          sweepingTrick.stage === 'sweep' ? SWEEP_CLASS[sweepingTrick.winnerPos] : ''
                        }`}
                      >
                        {sweepingTrick.trick.plays.map((play, idx) => (
                          <div
                            key={`sweep-${sweepingTrick.trick.trickNumber}-${play.seat}`}
                            className={TRICK_SLOT_CLASS[getRelativePosition(play.seat, perspective)]}
                            style={{ zIndex: 10 + idx }}
                          >
                            <PlayingCard
                              card={play.card}
                              size="md"
                              highlight={play.seat === sweepingTrick.trick.winnerSeat}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Active trick plays */}
                    {view.currentTrick.plays.map((play, idx) => (
                      <div
                        key={`${view.trickNumber}-${play.seat}`}
                        className={TRICK_SLOT_CLASS[getRelativePosition(play.seat, perspective)]}
                        style={{ zIndex: 20 + idx }}
                      >
                        <PlayingCard card={play.card} size="md" animateEnter />
                      </div>
                    ))}

                    {view.currentTrick.plays.length === 0 && !sweepingTrick && playing && (
                      <div className="absolute inset-0 flex items-center justify-center rounded-full border border-dashed border-[#d4af37]/20 text-center text-xs text-slate-200/75">
                        <span>
                          Trick {view.trickNumber}
                          {view.turnSeat !== null && (
                            <>
                              <br />
                              {nameAt(view.turnSeat)} leads
                            </>
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Play-state callouts */}
                {showStatusColumn && (
                  <div className="absolute bottom-[15.5%] left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1 sm:bottom-[15%] sm:gap-1.5">
                    {view.isReverse && (
                      <span className="turn-pulse rounded-full border border-[#d4af37] bg-[#d4af37]/20 px-2.5 py-0.5 text-[9.5px] font-extrabold tracking-widest whitespace-nowrap text-[#f3e3a1] sm:px-3 sm:text-[11px]">
                        REVERSE (7 &gt; J)
                      </span>
                    )}
                    {!view.isReverse && view.trump.mode === 'JOKER' && (
                      <span className="rounded-full border border-violet-300/60 bg-violet-500/20 px-2.5 py-0.5 text-[9.5px] font-extrabold tracking-widest whitespace-nowrap text-violet-100 sm:px-3 sm:text-[11px]">
                        JOKER · No Trump
                      </span>
                    )}
                    {view.mustPlayTrump && (
                      <span className="rounded-full border border-[#d4af37] bg-[#d4af37]/15 px-3 py-0.5 text-[11px] font-bold whitespace-nowrap text-[#f3e3a1] sm:py-1 sm:text-xs">
                        Must Play Trump
                      </span>
                    )}
                    {view.canRevealTrump && (
                      <button
                        type="button"
                        onClick={() => onAction({ type: 'REVEAL_TRUMP' })}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#f3e3a1] via-[#d4af37] to-[#9a7420] px-3 py-1.5 text-xs font-bold text-[#1a1405] shadow-lg active:scale-95 sm:px-4 sm:py-2 sm:text-sm"
                      >
                        <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        Reveal Trump
                      </button>
                    )}
                  </div>
                )}

                {/* Phase panels layered over the felt */}
                {view.phase === 'BIDDING' && (
                  <TableOverlay>
                    <BiddingPanel view={view} onAction={onAction} />
                  </TableOverlay>
                )}
                {view.phase === 'TRUMP_SELECT' && (
                  <TableOverlay>
                    <TrumpSelectModal view={view} onAction={onAction} />
                  </TableOverlay>
                )}
                {view.phase === 'PRE_PLAY_CALLS' && (
                  <TableOverlay>
                    <PrePlayBar view={view} onAction={onAction} />
                  </TableOverlay>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hand dock */}
      <div className="flex min-h-[102px] items-end justify-center pb-1 sm:min-h-[124px] sm:pb-2">
        {isSpectator ? (
          <div className="salon-glass rounded-full px-4 py-2 text-xs text-slate-300">You are spectating this table.</div>
        ) : hasFolded ? (
          <div className="salon-glass rounded-full px-4 py-2 text-xs text-slate-300">
            Your hand is folded — your partner is playing Single Hand.
          </div>
        ) : (
          <div
            className="flex items-end justify-center px-1 sm:px-2"
            style={{ '--hand-ml': mobileHandMlExpr } as CSSProperties}
          >
            {sortedHand.map((card, index) => {
              const mid = (sortedHand.length - 1) / 2;
              const offset = index - mid;
              const legal = myTurnPlaying && isCardInList(card, view.legalCards);
              const dim = myTurnPlaying && !legal;
              return (
                <div
                  key={`${card.suit}-${card.rank}`}
                  className="hand-slot"
                  style={{
                    transform: `rotate(${offset * 1.9}deg) translateY(${Math.abs(offset) * 1.6}px)`,
                    transformOrigin: 'bottom center',
                    zIndex: index,
                  }}
                >
                  <PlayingCard
                    card={card}
                    size="lg"
                    playable={legal}
                    dimmed={dim}
                    onClick={legal ? () => onAction({ type: 'PLAY_CARD', card }) : undefined}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Unobtrusive Quick Emoji Reaction Bar (raised above 94px hand on mobile so it never covers cards) */}
      <div className="fixed right-2.5 bottom-[122px] z-30 flex flex-col items-end gap-2 sm:right-4 sm:bottom-4">
        {reactionsOpen && (
          <div
            role="menu"
            aria-label="Quick reactions"
            className="salon-glass flex items-center gap-1 rounded-full border-[#d4af37]/45 px-2 py-1.5 shadow-xl"
          >
            {ALLOWED_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                disabled={reactionCoolingDown || !connected}
                onClick={() => handlePickReaction(emoji)}
                aria-label={`React with ${emoji}`}
                className="flex h-9 w-9 items-center justify-center rounded-full text-xl transition hover:scale-125 hover:bg-white/10 active:scale-95 disabled:opacity-40"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          disabled={!connected}
          onClick={() => setReactionsOpen((open) => !open)}
          aria-label="Toggle quick reactions"
          aria-expanded={reactionsOpen}
          className={`salon-glass inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition hover:border-[#d4af37] active:scale-95 disabled:opacity-50 ${
            reactionsOpen ? 'border-[#d4af37] text-[#f3e3a1]' : 'text-slate-100'
          }`}
        >
          <Smile className="h-4 w-4 text-[#d4af37]" />
          <span className="hidden sm:inline">React</span>
        </button>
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
