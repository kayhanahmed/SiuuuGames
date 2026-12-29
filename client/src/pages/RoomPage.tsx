import {
  MAX_NICKNAME_LENGTH,
  MAX_ROOM_PASSWORD_LENGTH,
  SOCKET_EVENTS,
  type ChatMessage,
  type GameViewPayload,
  type PlaceholderGameView,
  type RoomBotStatusEvent,
  type RoomNudgeEvent,
  type RoomReactionEvent,
  type RoomState,
  type SeatIndex,
  type TwentyNineAction,
  type TwentyNinePlayerView,
} from '@siuuugames/shared';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Gamepad2,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Spade,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ChatPanel } from '../components/ChatPanel';
import { GameStartedPlaceholder } from '../components/GameStartedPlaceholder';
import { SeatGrid } from '../components/SeatGrid';
import { TwentyNineTable } from '../games/twenty-nine/TwentyNineTable';
import {
  getOrCreatePlayerToken,
  getSavedNickname,
  saveNickname,
} from '../lib/identity';
import { ensureSocketConnected, getSocket } from '../lib/socket';
import { useSoundMute } from '../lib/sound';

interface RoomLocationState {
  initialRoom?: RoomState;
  initialPlayerId?: string;
  initialGameView?: GameViewPayload;
  sessionPassword?: string;
}

export function RoomPage() {
  const { code: rawCode = '' } = useParams<{ code: string }>();
  const roomCode = rawCode.trim().toUpperCase();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as RoomLocationState | null) ?? null;

  const [nickname, setNickname] = useState(() => getSavedNickname());
  const [nicknameDraft, setNicknameDraft] = useState(() => getSavedNickname());
  const [room, setRoom] = useState<RoomState | null>(() => {
    if (locationState?.initialRoom?.code === roomCode) {
      return locationState.initialRoom;
    }
    return null;
  });
  const [currentPlayerId, setCurrentPlayerId] = useState<string | null>(() => {
    if (locationState?.initialRoom?.code === roomCode && locationState.initialPlayerId) {
      return locationState.initialPlayerId;
    }
    return null;
  });
  const [chat, setChat] = useState<ChatMessage[]>(() => {
    if (locationState?.initialRoom?.code === roomCode) {
      return locationState.initialRoom.chat;
    }
    return [];
  });
  const [gameView, setGameView] = useState<GameViewPayload | null>(() => {
    if (locationState?.initialRoom?.code === roomCode && locationState.initialGameView) {
      return locationState.initialGameView;
    }
    return null;
  });
  const [connected, setConnected] = useState(() => getSocket().connected);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [returningToLobby, setReturningToLobby] = useState(false);
  const [lastReaction, setLastReaction] = useState<RoomReactionEvent | null>(null);
  const [lastNudge, setLastNudge] = useState<RoomNudgeEvent | null>(null);
  const [lastBotStatus, setLastBotStatus] = useState<RoomBotStatusEvent | null>(null);
  const [muted, toggleMuted] = useSoundMute();

  const playerTokenRef = useRef<string>(getOrCreatePlayerToken());
  const nicknameRef = useRef<string>(nickname);
  const passwordRef = useRef<string>(locationState?.sessionPassword ?? '');
  const leftManuallyRef = useRef(false);

  useEffect(() => {
    nicknameRef.current = nickname;
  }, [nickname]);

  const appendUniqueChat = useCallback((message: ChatMessage) => {
    setChat((prev) => {
      if (prev.some((existing) => existing.id === message.id)) {
        return prev;
      }
      return [...prev, message];
    });
  }, []);

  const joinRoomOnSocket = useCallback(
    (displayName: string, overridePassword?: string) => {
      if (!displayName.trim() || !roomCode || leftManuallyRef.current) return;

      const socket = getSocket();
      const pw = (overridePassword ?? passwordRef.current).trim();
      setJoining(true);
      setJoinError(null);

      socket.emit(
        SOCKET_EVENTS.ROOM_JOIN,
        {
          code: roomCode,
          nickname: displayName.trim(),
          playerToken: playerTokenRef.current,
          ...(pw ? { password: pw } : {}),
        },
        (res) => {
          setJoining(false);
          if (!res.ok) {
            if (res.errorCode === 'PASSWORD_REQUIRED') {
              setPasswordRequired(true);
              setPasswordError(null);
              setRoom(null);
              return;
            }
            if (res.errorCode === 'WRONG_PASSWORD') {
              setPasswordRequired(true);
              setPasswordError(res.error);
              setRoom(null);
              return;
            }
            setPasswordRequired(false);
            setJoinError(res.error);
            setRoom(null);
            return;
          }
          if (pw) {
            passwordRef.current = pw;
          }
          setPasswordRequired(false);
          setPasswordError(null);
          setRoom(res.room);
          setChat(res.room.chat);
          setCurrentPlayerId(res.playerId);
          setJoinError(null);
          if (res.gameView?.view) {
            setGameView(res.gameView);
          } else if (res.room.phase === 'LOBBY') {
            setGameView(null);
          }
        },
      );
    },
    [roomCode],
  );

  // Subscribe to socket events and auto-join/reconnect whenever connected
  // IMPORTANT: Never emit room:leave on unmount so refreshing the tab preserves the seat & bot handback.
  useEffect(() => {
    if (!roomCode) return;

    leftManuallyRef.current = false;
    const socket = ensureSocketConnected();

    const handleConnect = () => {
      setConnected(true);
      if (nicknameRef.current.trim()) {
        joinRoomOnSocket(nicknameRef.current);
      }
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const handleRoomState = (nextState: RoomState) => {
      if (nextState.code !== roomCode) return;
      setRoom(nextState);
      setChat(nextState.chat);
      if (nextState.phase === 'LOBBY') {
        setGameView(null);
      }
    };

    const handleChatMessage = (message: ChatMessage) => {
      appendUniqueChat(message);
    };

    const handleGameView = (payload: GameViewPayload) => {
      setGameView(payload);
    };

    const handleRoomError = (payload: { error: string }) => {
      setActionError(payload.error);
    };

    const handleReaction = (event: RoomReactionEvent) => {
      setLastReaction(event);
    };

    const handleNudge = (event: RoomNudgeEvent) => {
      setLastNudge(event);
    };

    const handleBotStatus = (event: RoomBotStatusEvent) => {
      setLastBotStatus(event);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on(SOCKET_EVENTS.ROOM_STATE, handleRoomState);
    socket.on(SOCKET_EVENTS.CHAT_MESSAGE, handleChatMessage);
    socket.on(SOCKET_EVENTS.GAME_VIEW, handleGameView);
    socket.on(SOCKET_EVENTS.ROOM_ERROR, handleRoomError);
    socket.on(SOCKET_EVENTS.ROOM_REACTION, handleReaction);
    socket.on(SOCKET_EVENTS.ROOM_NUDGE, handleNudge);
    socket.on(SOCKET_EVENTS.ROOM_BOT_STATUS, handleBotStatus);

    setConnected(socket.connected);

    if (socket.connected && nicknameRef.current.trim()) {
      joinRoomOnSocket(nicknameRef.current);
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off(SOCKET_EVENTS.ROOM_STATE, handleRoomState);
      socket.off(SOCKET_EVENTS.CHAT_MESSAGE, handleChatMessage);
      socket.off(SOCKET_EVENTS.GAME_VIEW, handleGameView);
      socket.off(SOCKET_EVENTS.ROOM_ERROR, handleRoomError);
      socket.off(SOCKET_EVENTS.ROOM_REACTION, handleReaction);
      socket.off(SOCKET_EVENTS.ROOM_NUDGE, handleNudge);
      socket.off(SOCKET_EVENTS.ROOM_BOT_STATUS, handleBotStatus);
    };
  }, [roomCode, joinRoomOnSocket, appendUniqueChat]);

  useEffect(() => {
    if (!actionError) return;
    const timer = window.setTimeout(() => setActionError(null), 4000);
    return () => window.clearTimeout(timer);
  }, [actionError]);

  const handleNicknameSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = nicknameDraft.trim();
    if (!trimmed) {
      setJoinError('Enter a display nickname to join.');
      return;
    }
    if (trimmed.length > MAX_NICKNAME_LENGTH) {
      setJoinError(`Nickname must be ${MAX_NICKNAME_LENGTH} characters or fewer.`);
      return;
    }
    saveNickname(trimmed);
    setNickname(trimmed);
    nicknameRef.current = trimmed;
    setJoinError(null);

    const socket = ensureSocketConnected();
    if (socket.connected) {
      joinRoomOnSocket(trimmed);
    }
  };

  const handlePasswordSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedPw = passwordDraft.trim();
    if (!trimmedPw) {
      setPasswordError('Please enter the table password.');
      return;
    }
    setPasswordError(null);
    const socket = ensureSocketConnected();
    if (socket.connected) {
      joinRoomOnSocket(nickname, trimmedPw);
    }
  };

  const handleCopyInvite = async () => {
    const inviteUrl = `${window.location.origin}/room/${roomCode}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = inviteUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleLeaveRoom = () => {
    leftManuallyRef.current = true;
    const socket = getSocket();
    if (socket.connected) {
      socket.emit(SOCKET_EVENTS.ROOM_LEAVE, () => {
        navigate('/');
      });
    } else {
      navigate('/');
    }
  };

  const handleSelectGame = (gameId: string) => {
    getSocket().emit(SOCKET_EVENTS.LOBBY_SELECT_GAME, { gameId }, (res) => {
      if (!res.ok) setActionError(res.error);
    });
  };

  const handleSelectSeat = (seat: SeatIndex | null) => {
    getSocket().emit(SOCKET_EVENTS.LOBBY_SELECT_SEAT, { seat }, (res) => {
      if (!res.ok) setActionError(res.error);
    });
  };

  const handleToggleReady = () => {
    getSocket().emit(SOCKET_EVENTS.LOBBY_TOGGLE_READY, {}, (res) => {
      if (!res.ok) setActionError(res.error);
    });
  };

  const handleStartGame = () => {
    if (starting) return;
    setStarting(true);
    getSocket().emit(SOCKET_EVENTS.LOBBY_START_GAME, (res) => {
      setStarting(false);
      if (!res.ok) setActionError(res.error);
    });
  };

  const handleBackToLobby = () => {
    if (returningToLobby) return;
    setReturningToLobby(true);
    getSocket().emit(SOCKET_EVENTS.GAME_BACK_TO_LOBBY, (res) => {
      setReturningToLobby(false);
      if (!res.ok) setActionError(res.error);
    });
  };

  const handleGameAction = (action: TwentyNineAction | unknown) => {
    getSocket().emit(SOCKET_EVENTS.GAME_ACTION, { action }, (res) => {
      if (!res.ok) setActionError(res.error);
    });
  };

  const handleActivateBot = (targetPlayerId: string) => {
    getSocket().emit(SOCKET_EVENTS.GAME_ACTIVATE_BOT, { targetPlayerId }, (res) => {
      if (!res.ok) setActionError(res.error);
    });
  };

  const handleSendMessage = (text: string) => {
    getSocket().emit(SOCKET_EVENTS.CHAT_SEND, { text }, (res) => {
      if (!res.ok) setActionError(res.error);
    });
  };

  const handleSendReaction = (emoji: string) => {
    getSocket().emit(SOCKET_EVENTS.ROOM_REACTION, { emoji });
  };

  const handleSendNudge = (targetPlayerId: string) => {
    getSocket().emit(SOCKET_EVENTS.ROOM_NUDGE, { targetPlayerId }, (res) => {
      if (!res.ok) setActionError(res.error);
    });
  };

  // Invite URL opened directly by a player who has not set a nickname yet
  if (!nickname.trim()) {
    return (
      <div className="salon-bg flex min-h-screen flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#d4af37]/50 bg-gradient-to-b from-[#173e36] to-[#0a211d] text-[#f3e3a1] shadow-lg">
              <Spade className="h-6 w-6 fill-[#d4af37]/25" />
            </div>
            <h1 className="text-2xl font-extrabold text-[#fcfaf4]">
              Join Table <span className="font-mono tracking-wider text-[#f3e3a1]">{roomCode}</span>
            </h1>
            <p className="mt-1 text-sm text-[#d9ccb2]/80">
              Pick a display nickname to pull up a chair
            </p>
          </div>

          <form
            onSubmit={handleNicknameSubmit}
            className="salon-glass space-y-4 rounded-3xl border-[#d4af37]/35 p-5 sm:p-6"
          >
            <div>
              <label
                htmlFor="invite-nickname"
                className="mb-1.5 block text-[11px] font-bold tracking-[0.18em] text-[#e9d58a]/90 uppercase"
              >
                Display Nickname
              </label>
              <input
                id="invite-nickname"
                type="text"
                autoFocus
                value={nicknameDraft}
                onChange={(e) => {
                  setNicknameDraft(e.target.value);
                  if (joinError) setJoinError(null);
                }}
                maxLength={MAX_NICKNAME_LENGTH}
                placeholder="e.g. Tariq"
                className="w-full rounded-xl border border-[#d4af37]/25 bg-black/45 px-4 py-3 text-base text-[#fcfaf4] placeholder-[#a89c85]/60 outline-none transition focus:border-[#d4af37] focus:ring-2 focus:ring-[#d4af37]/25"
              />
            </div>

            {joinError && (
              <div className="rounded-xl border border-rose-400/35 bg-rose-950/55 px-3.5 py-2.5 text-sm text-rose-200">
                {joinError}
              </div>
            )}

            <button
              type="submit"
              className="lounge-gold-btn w-full rounded-xl px-4 py-3 text-sm font-extrabold tracking-wide transition active:scale-[0.99]"
            >
              Join Lobby
            </button>
            <Link
              to="/"
              className="flex items-center justify-center gap-1.5 text-xs text-[#d9ccb2]/75 transition hover:text-[#f3e3a1]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Home
            </Link>
          </form>
        </div>
      </div>
    );
  }

  // Direct invite URL / room code requires a table password
  if (passwordRequired && !room) {
    return (
      <div className="salon-bg flex min-h-screen flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm space-y-5">
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#d4af37]/55 bg-[#d4af37]/15 text-[#f3e3a1] shadow-lg">
              <KeyRound className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-extrabold text-[#fcfaf4]">
              Locked Table <span className="font-mono tracking-wider text-[#f3e3a1]">{roomCode}</span>
            </h1>
            <p className="mt-1 text-sm text-[#d9ccb2]/80">
              Enter the table password to join as <b className="text-[#fcfaf4]">{nickname}</b>
            </p>
          </div>

          <form
            onSubmit={handlePasswordSubmit}
            className="salon-glass space-y-4 rounded-3xl border-[#d4af37]/40 p-5 sm:p-6"
          >
            <div>
              <label
                htmlFor="invite-password"
                className="mb-1.5 block text-[11px] font-bold tracking-[0.18em] text-[#e9d58a]/90 uppercase"
              >
                Table Password
              </label>
              <input
                id="invite-password"
                type="password"
                autoFocus
                value={passwordDraft}
                onChange={(e) => {
                  setPasswordDraft(e.target.value);
                  if (passwordError) setPasswordError(null);
                }}
                maxLength={MAX_ROOM_PASSWORD_LENGTH}
                placeholder="Enter password…"
                className="w-full rounded-xl border border-[#d4af37]/30 bg-black/50 px-4 py-3 text-base text-[#fcfaf4] placeholder-[#a89c85]/60 outline-none transition focus:border-[#d4af37] focus:ring-2 focus:ring-[#d4af37]/25"
              />
            </div>

            {passwordError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-3.5 py-2.5 text-xs font-medium text-rose-200 sm:text-sm"
              >
                {passwordError}
              </div>
            )}

            <button
              type="submit"
              disabled={joining}
              className="lounge-gold-btn inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold tracking-wide transition active:scale-[0.99] disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {joining ? 'Checking…' : 'Unlock & Join Table'}
            </button>

            <Link
              to="/"
              className="flex items-center justify-center gap-1.5 text-xs text-[#d9ccb2]/75 transition hover:text-[#f3e3a1]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Home
            </Link>
          </form>
        </div>
      </div>
    );
  }

  // Room not found or join failed
  if (joinError && !room) {
    return (
      <div className="salon-bg flex min-h-screen flex-col items-center justify-center px-4 py-10">
        <div className="salon-glass w-full max-w-md space-y-4 rounded-3xl border-[#d4af37]/30 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/35 bg-rose-950/50 text-rose-300">
            <WifiOff className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-[#fcfaf4]">Couldn’t join table</h1>
          <p className="text-sm text-[#d9ccb2]/80">{joinError}</p>
          <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => joinRoomOnSocket(nickname)}
              className="lounge-gold-btn rounded-xl px-4 py-2.5 text-sm font-bold transition"
            >
              Try Again
            </button>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#d4af37]/30 bg-black/35 px-4 py-2.5 text-sm font-semibold text-[#fcfaf4] transition hover:border-[#d4af37]/60"
            >
              <ArrowLeft className="h-4 w-4" />
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Initial loading / reconnecting before first room snapshot arrives
  if (!room) {
    return (
      <div className="salon-bg flex min-h-screen flex-col items-center justify-center px-4">
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-[#d4af37]/25 border-t-[#d4af37]" />
          <p className="text-sm font-medium text-[#d9ccb2]">
            Joining table <span className="font-mono font-bold tracking-widest text-[#f3e3a1]">{roomCode}</span>…
          </p>
        </div>
      </div>
    );
  }

  const me = room.players.find((p) => p.playerId === currentPlayerId) ?? null;
  const isHost = Boolean(me?.isHost);
  const selectedGame = room.availableGames.find((g) => g.id === room.gameId);
  const requiredPlayers = selectedGame?.minPlayers ?? 4;
  const seatedPlayers = room.players.filter((p) => p.seat !== null);
  const readyCount = seatedPlayers.filter((p) => p.ready && p.connected).length;
  const allSeatedReady =
    seatedPlayers.length === requiredPlayers &&
    seatedPlayers.every((p) => p.connected && p.ready);
  const canStart = isHost && allSeatedReady && connected && !starting;

  if (
    room.phase === 'PLAYING' &&
    room.gameId === 'twenty-nine' &&
    gameView?.gameId === 'twenty-nine'
  ) {
    return (
      <>
        <TwentyNineTable
          room={room}
          view={gameView.view as TwentyNinePlayerView}
          currentPlayerId={currentPlayerId}
          connected={connected}
          chat={chat}
          isHost={isHost}
          busy={returningToLobby}
          copied={copied}
          lastReaction={lastReaction}
          lastNudge={lastNudge}
          lastBotStatus={lastBotStatus}
          onAction={handleGameAction}
          onActivateBot={handleActivateBot}
          onBackToLobby={handleBackToLobby}
          onLeave={handleLeaveRoom}
          onCopyInvite={handleCopyInvite}
          onSendMessage={handleSendMessage}
          onSendReaction={handleSendReaction}
          onSendNudge={handleSendNudge}
        />
        {actionError && (
          <div
            role="alert"
            className="fixed top-3 left-1/2 z-[60] -translate-x-1/2 rounded-xl border border-rose-500/40 bg-rose-950/90 px-4 py-2 text-sm text-rose-200 shadow-lg"
          >
            {actionError}
          </div>
        )}
      </>
    );
  }

  const missingPlayers = Math.max(0, requiredPlayers - seatedPlayers.length);
  const unreadyCount = seatedPlayers.filter((p) => !p.connected || !p.ready).length;
  const lobbyStatusText = allSeatedReady
    ? 'All 4 players ready!'
    : missingPlayers > 0
      ? `Waiting for ${missingPlayers} more ${missingPlayers === 1 ? 'player' : 'players'}…`
      : `Waiting for ${unreadyCount} ${unreadyCount === 1 ? 'player' : 'players'} to ready up…`;

  return (
    <div className="salon-bg min-h-screen px-3 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto max-w-6xl space-y-4">
        {/* Top Lounge Bar */}
        <header className="salon-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[#d4af37]/30 px-3.5 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#d4af37]/25 bg-black/35 px-3 text-xs font-semibold text-[#d9ccb2] transition hover:border-rose-400/50 hover:bg-rose-950/40 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Leave</span>
            </button>

            <div className="flex items-center gap-2">
              <div className="hidden h-8 w-8 items-center justify-center rounded-xl border border-[#d4af37]/45 bg-gradient-to-b from-[#173e36] to-[#0a211d] text-[#f3e3a1] sm:flex">
                <Spade className="h-4 w-4 fill-[#d4af37]/25" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black tracking-wide text-[#fcfaf4]">
                    {room.roomName}
                  </span>
                  {room.hasPassword && (
                    <span
                      title="Password-protected table"
                      className="inline-flex items-center gap-0.5 rounded-full border border-[#d4af37]/45 bg-[#d4af37]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#f3e3a1]"
                    >
                      <Lock className="h-2.5 w-2.5" />
                      Locked
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      connected && !joining
                        ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                        : 'border-amber-400/35 bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        connected && !joining ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                      }`}
                    />
                    {connected && !joining ? 'Live' : 'Reconnecting…'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Stylish Table Code Ticket Pill + 1-click Copy Invite Link */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center overflow-hidden rounded-xl border border-[#d4af37]/50 bg-black/45 shadow-[inset_0_1px_0_rgba(243,227,161,0.12)]">
              <div className="flex items-center gap-2 px-3 py-1.5">
                <span className="text-[9px] font-bold tracking-[0.2em] text-[#e9d58a]/75 uppercase">
                  Table
                </span>
                <span className="font-mono text-sm font-black tracking-[0.28em] text-[#f7e8b0] sm:text-base">
                  {room.code}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex h-full items-center gap-1.5 border-l border-[#d4af37]/35 bg-[#d4af37]/15 px-3 py-2 text-xs font-bold text-[#f3e3a1] transition hover:bg-[#d4af37]/25 active:scale-[0.98]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                    <span className="text-emerald-300">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Copy Invite Link</span>
                    <span className="sm:hidden">Copy</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={toggleMuted}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              title={muted ? 'Unmute sounds' : 'Mute sounds'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#d4af37]/30 bg-black/35 text-[#f3e3a1] transition hover:border-[#d4af37]/65 hover:bg-[#d4af37]/15 active:scale-[0.98]"
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-[#f3e3a1]" />}
            </button>
          </div>
        </header>

        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/35 bg-rose-950/60 px-4 py-2.5 text-sm text-rose-200"
          >
            {actionError}
          </div>
        )}

        {/* Main Lounge Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <main className="space-y-4 lg:col-span-2">
            {room.phase === 'PLAYING' ? (
              <GameStartedPlaceholder
                room={room}
                gameView={(gameView?.view as PlaceholderGameView | undefined) ?? null}
                currentPlayerId={currentPlayerId}
                busy={returningToLobby}
                onBackToLobby={handleBackToLobby}
              />
            ) : (
              <>
                {/* Game Selector Card */}
                <section className="salon-glass rounded-2xl border-[#d4af37]/30 p-3.5 sm:p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#d4af37]/40 bg-[#d4af37]/12 text-[#f3e3a1]">
                        <Gamepad2 className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-[10px] font-bold tracking-[0.18em] text-[#e9d58a]/80 uppercase">
                          Selected Game
                        </div>
                        <div className="text-sm font-bold text-[#fcfaf4]">
                          {selectedGame?.name ?? room.gameId}
                          <span className="ml-2 text-xs font-normal text-[#d9ccb2]/75">
                            ({requiredPlayers} players)
                          </span>
                        </div>
                      </div>
                    </div>

                    {isHost ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#d4af37]/35 bg-[#d4af37]/12 px-2 py-0.5 text-[10px] font-bold text-[#f3e3a1]">
                          <Crown className="h-3 w-3 text-[#d4af37]" /> Host
                        </span>
                        <select
                          aria-label="Select game"
                          value={room.gameId}
                          onChange={(e) => handleSelectGame(e.target.value)}
                          className="rounded-xl border border-[#d4af37]/35 bg-black/50 px-3 py-2 text-sm font-semibold text-[#fcfaf4] outline-none transition focus:border-[#d4af37]"
                        >
                          {room.availableGames.map((game) => (
                            <option key={game.id} value={game.id} className="bg-[#120b07] text-[#fcfaf4]">
                              {game.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <span className="self-start rounded-full border border-[#d4af37]/25 bg-black/35 px-3 py-1 text-xs text-[#d9ccb2]/80 sm:self-auto">
                        Host selects game
                      </span>
                    )}
                  </div>
                  {selectedGame?.description && (
                    <p className="mt-2 text-xs text-[#c7b799]/80">
                      {selectedGame.description}
                    </p>
                  )}
                </section>

                {/* Interactive Oval Table Seat Picker */}
                <SeatGrid
                  seats={room.seats}
                  players={room.players}
                  currentPlayerId={currentPlayerId}
                  reconnectGraceMs={room.reconnectGraceMs}
                  disabled={!connected}
                  onSelectSeat={handleSelectSeat}
                />

                {/* Ready & Deal/Start Controls */}
                <section className="salon-glass flex flex-col gap-3 rounded-2xl border-[#d4af37]/30 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-sm font-bold text-[#fcfaf4]">
                      <span className={allSeatedReady ? 'text-emerald-300' : 'text-[#f3e3a1]'}>
                        {lobbyStatusText}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#d9ccb2]/75">
                      <span className="font-semibold text-[#fcfaf4]">
                        {readyCount}/{requiredPlayers}
                      </span>{' '}
                      players seated &amp; ready
                      {me?.seat === null && (
                        <span className="ml-2 text-amber-300">
                          · Take an empty seat to ready up
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!connected || me?.seat === null || me === null}
                      onClick={handleToggleReady}
                      className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none ${
                        me?.ready
                          ? 'border border-emerald-400/60 bg-emerald-500/20 text-emerald-200 shadow-[0_0_16px_rgba(52,211,153,0.2)] hover:bg-emerald-500/30'
                          : 'border border-[#d4af37]/40 bg-black/40 text-[#f3e3a1] hover:border-[#d4af37]/75 hover:bg-[#d4af37]/15'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {me?.ready ? 'Ready ✓' : 'Ready Up'}
                    </button>

                    {isHost && (
                      <button
                        type="button"
                        disabled={!canStart}
                        onClick={handleStartGame}
                        className="lounge-gold-btn inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold tracking-wide transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-black/40 disabled:bg-none disabled:text-slate-500 disabled:shadow-none sm:flex-none"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        {starting ? 'Dealing…' : 'Deal & Start Game'}
                      </button>
                    )}
                  </div>
                </section>
              </>
            )}
          </main>

          <aside className="lg:col-span-1">
            <ChatPanel
              messages={chat}
              currentPlayerId={currentPlayerId}
              disabled={!connected}
              collapsibleMobile
              onSendMessage={handleSendMessage}
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
