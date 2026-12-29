import {
  MAX_NICKNAME_LENGTH,
  SOCKET_EVENTS,
  type ChatMessage,
  type GameViewPayload,
  type PlaceholderGameView,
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
  LogOut,
  Play,
  Spade,
  Volume2,
  VolumeX,
  Wifi,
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
  const [gameView, setGameView] = useState<GameViewPayload | null>(null);
  const [connected, setConnected] = useState(() => getSocket().connected);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [returningToLobby, setReturningToLobby] = useState(false);
  const [lastReaction, setLastReaction] = useState<RoomReactionEvent | null>(null);
  const [lastNudge, setLastNudge] = useState<RoomNudgeEvent | null>(null);
  const [muted, toggleMuted] = useSoundMute();

  const playerTokenRef = useRef<string>(getOrCreatePlayerToken());
  const nicknameRef = useRef<string>(nickname);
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
    (displayName: string) => {
      if (!displayName.trim() || !roomCode || leftManuallyRef.current) return;

      const socket = getSocket();
      setJoining(true);
      setJoinError(null);

      socket.emit(
        SOCKET_EVENTS.ROOM_JOIN,
        {
          code: roomCode,
          nickname: displayName.trim(),
          playerToken: playerTokenRef.current,
        },
        (res) => {
          setJoining(false);
          if (!res.ok) {
            setJoinError(res.error);
            setRoom(null);
            return;
          }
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
  // IMPORTANT: Never emit room:leave on unmount so refreshing the tab preserves the 120s seat grace window.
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

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on(SOCKET_EVENTS.ROOM_STATE, handleRoomState);
    socket.on(SOCKET_EVENTS.CHAT_MESSAGE, handleChatMessage);
    socket.on(SOCKET_EVENTS.GAME_VIEW, handleGameView);
    socket.on(SOCKET_EVENTS.ROOM_ERROR, handleRoomError);
    socket.on(SOCKET_EVENTS.ROOM_REACTION, handleReaction);
    socket.on(SOCKET_EVENTS.ROOM_NUDGE, handleNudge);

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
      <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
              <Spade className="h-6 w-6 fill-emerald-400/20" />
            </div>
            <h1 className="text-2xl font-bold text-white">
              Join Room <span className="font-mono text-emerald-400">{roomCode}</span>
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Pick a display nickname to hop into the lobby
            </p>
          </div>

          <form
            onSubmit={handleNicknameSubmit}
            className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/75 p-5 sm:p-6"
          >
            <div>
              <label
                htmlFor="invite-nickname"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-300 uppercase"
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
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-white placeholder-slate-500 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            {joinError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
                {joinError}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.99]"
            >
              Join Lobby
            </button>
            <Link
              to="/"
              className="flex items-center justify-center gap-1.5 text-xs text-slate-400 transition hover:text-slate-200"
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
      <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-4 rounded-3xl border border-slate-800 bg-slate-900/75 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
            <WifiOff className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-white">Couldn’t join room</h1>
          <p className="text-sm text-slate-400">{joinError}</p>
          <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => joinRoomOnSocket(nickname)}
              className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              Try Again
            </button>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-700"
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
      <div className="flex min-h-screen flex-col items-center justify-center px-4">
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-emerald-400" />
          <p className="text-sm font-medium text-slate-300">
            Joining room <span className="font-mono text-emerald-400">{roomCode}</span>…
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
          onAction={handleGameAction}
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

  return (
    <div className="min-h-screen bg-slate-950 px-3 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto max-w-6xl space-y-4">
        {/* Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400 transition hover:bg-emerald-500/25"
              aria-label="SiuuuGames home"
            >
              <Spade className="h-4 w-4 fill-emerald-400/20" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold tracking-tight text-white">
                  Siuuu<span className="text-emerald-400">Games</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    connected && !joining
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {connected && !joining ? (
                    <>
                      <Wifi className="h-2.5 w-2.5" /> Live
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-2.5 w-2.5" /> Reconnecting…
                    </>
                  )}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                <span>Room</span>
                <span className="font-mono text-sm font-bold tracking-widest text-white">
                  {room.code}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMuted}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              title={muted ? 'Unmute sounds' : 'Mute sounds'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200 transition hover:border-emerald-500/50 hover:bg-slate-700 active:scale-[0.98]"
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            </button>

            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-emerald-500/50 hover:bg-slate-700 active:scale-[0.98]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-300" />
                  <span>Copy Invite Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleLeaveRoom}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Leave</span>
            </button>
          </div>
        </header>

        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300"
          >
            {actionError}
          </div>
        )}

        {/* Main Content Grid */}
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
                <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-emerald-400">
                        <Gamepad2 className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                          Selected Game
                        </div>
                        <div className="text-sm font-semibold text-white">
                          {selectedGame?.name ?? room.gameId}
                          <span className="ml-2 text-xs font-normal text-slate-400">
                            ({requiredPlayers} players)
                          </span>
                        </div>
                      </div>
                    </div>

                    {isHost ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300">
                          <Crown className="h-3 w-3" /> Host
                        </span>
                        <select
                          aria-label="Select game"
                          value={room.gameId}
                          onChange={(e) => handleSelectGame(e.target.value)}
                          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-medium text-white outline-none transition focus:border-emerald-500"
                        >
                          {room.availableGames.map((game) => (
                            <option key={game.id} value={game.id}>
                              {game.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <span className="self-start rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-slate-400 sm:self-auto">
                        Host selects game
                      </span>
                    )}
                  </div>
                  {selectedGame?.description && (
                    <p className="mt-2.5 text-xs text-slate-400">
                      {selectedGame.description}
                    </p>
                  )}
                </section>

                {/* 4-Seat Team Grid */}
                <SeatGrid
                  seats={room.seats}
                  players={room.players}
                  currentPlayerId={currentPlayerId}
                  reconnectGraceMs={room.reconnectGraceMs}
                  disabled={!connected}
                  onSelectSeat={handleSelectSeat}
                />

                {/* Ready & Start Action Bar */}
                <section className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-sm text-slate-300">
                    <span className="font-semibold text-white">
                      {readyCount}/{requiredPlayers}
                    </span>{' '}
                    players seated & ready
                    {!me?.seat && me?.seat !== 0 && (
                      <span className="ml-2 text-xs text-amber-300">
                        Pick an empty seat to ready up
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!connected || me?.seat === null || me === null}
                      onClick={handleToggleReady}
                      className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none ${
                        me?.ready
                          ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                          : 'border border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {me?.ready ? 'Ready!' : 'Ready Up'}
                    </button>

                    {isHost && (
                      <button
                        type="button"
                        disabled={!canStart}
                        onClick={handleStartGame}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 sm:flex-none"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        {starting ? 'Starting…' : 'Start Game'}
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
              onSendMessage={handleSendMessage}
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
