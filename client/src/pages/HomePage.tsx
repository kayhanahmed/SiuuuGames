import {
  DEFAULT_GAME_ID,
  MAX_NICKNAME_LENGTH,
  MAX_ROOM_NAME_LENGTH,
  MAX_ROOM_PASSWORD_LENGTH,
  ROOM_CODE_LENGTH,
  SOCKET_EVENTS,
  type ActiveRoomSummary,
  type GameViewPayload,
  type RoomState,
} from '@siuuugames/shared';
import {
  ArrowRight,
  Crown,
  KeyRound,
  Lock,
  Plus,
  Radio,
  Spade,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CardBack } from '../games/twenty-nine/CardBack';
import { PlayingCard } from '../games/twenty-nine/PlayingCard';
import {
  getOrCreatePlayerToken,
  getSavedNickname,
  saveNickname,
} from '../lib/identity';
import { ensureSocketConnected } from '../lib/socket';

interface PasswordModalTarget {
  roomCode: string;
  roomName?: string;
}

export function HomePage() {
  const navigate = useNavigate();
  const [nickname, setNickname] = useState(() => getSavedNickname());
  const [roomName, setRoomName] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [joiningCode, setJoiningCode] = useState<string | null>(null);

  const [passwordTarget, setPasswordTarget] = useState<PasswordModalTarget | null>(null);
  const [passwordDraft, setPasswordDraft] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submittingPassword, setSubmittingPassword] = useState(false);

  const nicknameInputRef = useRef<HTMLInputElement | null>(null);

  // Connect socket on mount to subscribe to live `rooms:list` broadcasts
  useEffect(() => {
    const socket = ensureSocketConnected();

    const handleRoomsList = (rooms: ActiveRoomSummary[]) => {
      setActiveRooms(rooms);
    };

    const requestRooms = () => {
      socket.emit(SOCKET_EVENTS.ROOMS_LIST, (rooms) => {
        if (Array.isArray(rooms)) {
          setActiveRooms(rooms);
        }
      });
    };

    socket.on(SOCKET_EVENTS.ROOMS_LIST, handleRoomsList);
    socket.on('connect', requestRooms);
    if (socket.connected) {
      requestRooms();
    }

    return () => {
      socket.off(SOCKET_EVENTS.ROOMS_LIST, handleRoomsList);
      socket.off('connect', requestRooms);
    };
  }, []);

  const handleNicknameChange = (value: string) => {
    setNickname(value);
    saveNickname(value);
    if (error) setError(null);
  };

  const validateNickname = (): string | null => {
    const trimmed = nickname.trim();
    if (!trimmed) {
      setError('Enter your display nickname first.');
      nicknameInputRef.current?.focus();
      return null;
    }
    if (trimmed.length > MAX_NICKNAME_LENGTH) {
      setError(`Nickname must be ${MAX_NICKNAME_LENGTH} characters or fewer.`);
      nicknameInputRef.current?.focus();
      return null;
    }
    saveNickname(trimmed);
    return trimmed;
  };

  const navigateToJoinedRoom = (
    room: RoomState,
    playerId: string,
    gameView?: GameViewPayload,
    sessionPassword?: string,
  ) => {
    navigate(`/room/${room.code}`, {
      state: {
        initialRoom: room,
        initialPlayerId: playerId,
        ...(gameView ? { initialGameView: gameView } : {}),
        ...(sessionPassword ? { sessionPassword } : {}),
      },
    });
  };

  const runWithSocket = (
    onReady: () => void,
    onFail: (message: string) => void,
  ) => {
    const socket = ensureSocketConnected();
    if (socket.connected) {
      onReady();
      return;
    }
    const onConnectError = () => {
      onFail('Could not connect to game server. Is the server running?');
      socket.off('connect', onConnect);
      socket.off('connect_error', onConnectError);
    };
    const onConnect = () => {
      socket.off('connect_error', onConnectError);
      onReady();
    };
    socket.once('connect', onConnect);
    socket.once('connect_error', onConnectError);
  };

  const handleCreateRoom = () => {
    const trimmedNickname = validateNickname();
    if (!trimmedNickname || creating) return;

    const trimmedRoomName = roomName.trim();
    const trimmedPassword = roomPassword.trim();

    setCreating(true);
    setError(null);
    const socket = ensureSocketConnected();
    const playerToken = getOrCreatePlayerToken();

    runWithSocket(
      () => {
        socket.emit(
          SOCKET_EVENTS.ROOM_CREATE,
          {
            nickname: trimmedNickname,
            playerToken,
            gameId: DEFAULT_GAME_ID,
            ...(trimmedRoomName ? { roomName: trimmedRoomName } : {}),
            ...(trimmedPassword ? { password: trimmedPassword } : {}),
          },
          (res) => {
            setCreating(false);
            if (!res.ok) {
              setError(res.error);
              return;
            }
            navigateToJoinedRoom(
              res.room,
              res.playerId,
              res.gameView,
              trimmedPassword || undefined,
            );
          },
        );
      },
      (msg) => {
        setCreating(false);
        setError(msg);
      },
    );
  };

  const openPasswordModal = (target: PasswordModalTarget, initialError: string | null = null) => {
    setPasswordTarget(target);
    setPasswordDraft('');
    setPasswordError(initialError);
    setSubmittingPassword(false);
  };

  const attemptJoinByCode = (
    targetCode: string,
    knownRoomName?: string,
    providedPassword?: string,
  ) => {
    const trimmedNickname = validateNickname();
    if (!trimmedNickname) return;

    const normalizedCode = targetCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (normalizedCode.length !== ROOM_CODE_LENGTH) {
      setError(`Enter a ${ROOM_CODE_LENGTH}-character room code.`);
      return;
    }

    const isModalSubmit = providedPassword !== undefined;
    if (isModalSubmit) {
      if (!providedPassword.trim()) {
        setPasswordError('Please enter the table password.');
        return;
      }
      setSubmittingPassword(true);
      setPasswordError(null);
    } else {
      setJoiningCode(normalizedCode);
      setError(null);
    }

    const socket = ensureSocketConnected();
    const playerToken = getOrCreatePlayerToken();

    runWithSocket(
      () => {
        socket.emit(
          SOCKET_EVENTS.ROOM_JOIN,
          {
            code: normalizedCode,
            nickname: trimmedNickname,
            playerToken,
            ...(providedPassword?.trim() ? { password: providedPassword.trim() } : {}),
          },
          (res) => {
            setJoiningCode(null);
            setSubmittingPassword(false);

            if (!res.ok) {
              if (res.errorCode === 'PASSWORD_REQUIRED') {
                const match = activeRooms.find((r) => r.roomCode === normalizedCode);
                openPasswordModal({
                  roomCode: normalizedCode,
                  roomName: knownRoomName ?? match?.roomName,
                });
                return;
              }
              if (res.errorCode === 'WRONG_PASSWORD') {
                if (passwordTarget?.roomCode === normalizedCode) {
                  setPasswordError(res.error);
                } else {
                  const match = activeRooms.find((r) => r.roomCode === normalizedCode);
                  openPasswordModal(
                    {
                      roomCode: normalizedCode,
                      roomName: knownRoomName ?? match?.roomName,
                    },
                    res.error,
                  );
                }
                return;
              }

              if (isModalSubmit) {
                setPasswordError(res.error);
              } else {
                setError(res.error);
              }
              return;
            }

            setPasswordTarget(null);
            navigateToJoinedRoom(
              res.room,
              res.playerId,
              res.gameView,
              providedPassword?.trim() || undefined,
            );
          },
        );
      },
      (msg) => {
        setJoiningCode(null);
        setSubmittingPassword(false);
        if (isModalSubmit) {
          setPasswordError(msg);
        } else {
          setError(msg);
        }
      },
    );
  };

  const handleJoinRoomForm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    attemptJoinByCode(joinCode);
  };

  const handleJoinActiveTable = (room: ActiveRoomSummary) => {
    const trimmedNickname = validateNickname();
    if (!trimmedNickname) return;

    // Note: if this browser already belongs to the locked room (reconnecting), try direct join first;
    // the server immediately lets returning players back in, or replies PASSWORD_REQUIRED for new joiners!
    if (room.hasPassword) {
      attemptJoinByCode(room.roomCode, room.roomName);
      return;
    }
    attemptJoinByCode(room.roomCode, room.roomName);
  };

  const handlePasswordModalSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!passwordTarget || submittingPassword) return;
    attemptJoinByCode(passwordTarget.roomCode, passwordTarget.roomName, passwordDraft);
  };

  return (
    <div className="salon-bg relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-8 sm:py-10">
      {/* Subtle warm amber rim lighting */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 h-80 w-[44rem] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(212,175,55,0.16),transparent_68%)] blur-2xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-28 right-[8%] h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(196,108,44,0.16),transparent_70%)] blur-2xl"
        aria-hidden="true"
      />

      {/* Decorative floating glossy cards framing the lounge hero */}
      <div
        className="pointer-events-none absolute inset-0 mx-auto max-w-7xl overflow-hidden select-none"
        aria-hidden="true"
      >
        <div className="lounge-float absolute top-[7%] left-[1.5%] hidden -rotate-[18deg] opacity-30 drop-shadow-[0_18px_30px_rgba(0,0,0,0.65)] xl:block">
          <PlayingCard
            card={{ rank: 'J', suit: 'spades' }}
            size="lg"
            highlight
            className="h-36 w-25 ring-1 ring-[#d4af37]/50"
          />
        </div>

        <div className="lounge-float-slow absolute bottom-[10%] left-[2%] hidden rotate-[14deg] opacity-35 drop-shadow-[0_20px_32px_rgba(0,0,0,0.7)] xl:block">
          <CardBack className="h-32 w-23 rounded-xl ring-1 ring-[#d4af37]/45" />
        </div>

        <div
          className="lounge-float-slow absolute top-[9%] right-[1.5%] hidden rotate-[16deg] opacity-30 drop-shadow-[0_18px_30px_rgba(0,0,0,0.65)] xl:block"
          style={{ animationDelay: '-2.5s' }}
        >
          <PlayingCard
            card={{ rank: '9', suit: 'hearts' }}
            size="lg"
            highlight
            className="h-36 w-25 ring-1 ring-[#d4af37]/45"
          />
        </div>

        <div
          className="lounge-float absolute right-[2%] bottom-[11%] hidden -rotate-[14deg] opacity-30 drop-shadow-[0_18px_30px_rgba(0,0,0,0.65)] xl:block"
          style={{ animationDelay: '-4s' }}
        >
          <PlayingCard
            card={{ rank: 'A', suit: 'diamonds' }}
            size="lg"
            className="h-34 w-24 ring-1 ring-[#d4af37]/45"
          />
        </div>

        {/* Mobile subtle crest cards peeking behind the header */}
        <div className="absolute top-5 left-1/2 flex -translate-x-1/2 items-center sm:hidden">
          <div className="-mr-5 -rotate-[16deg] opacity-25">
            <PlayingCard card={{ rank: 'J', suit: 'spades' }} size="md" />
          </div>
          <div className="z-10 -translate-y-1 opacity-30">
            <CardBack className="h-[68px] w-[48px] rounded-md" />
          </div>
          <div className="-ml-5 rotate-[16deg] opacity-25">
            <PlayingCard card={{ rank: '9', suit: 'hearts' }} size="md" />
          </div>
        </div>
      </div>

      {/* Main Lounge Container */}
      <div className="relative z-10 w-full max-w-5xl space-y-6">
        <header className="text-center">
          <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-[#d4af37]/35 bg-black/35 px-3.5 py-1 text-[10px] font-bold tracking-[0.26em] text-[#f3e3a1] uppercase backdrop-blur-md">
            <Crown className="h-3 w-3 text-[#d4af37]" />
            SiuuuGames Club
          </div>

          <div className="mx-auto mb-2.5 flex h-13 w-13 items-center justify-center rounded-2xl border border-[#d4af37]/55 bg-gradient-to-b from-[#173e36] to-[#0a211d] text-[#f3e3a1] shadow-[0_10px_28px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(243,227,161,0.28)]">
            <Spade className="h-6 w-6 fill-[#d4af37]/30 text-[#f3e3a1]" />
          </div>

          <h1 className="text-3xl font-black tracking-[0.06em] text-[#fcfaf4] uppercase sm:text-[40px]">
            Siuuu<span className="bg-gradient-to-b from-[#f7e8b0] via-[#d4af37] to-[#b08727] bg-clip-text text-transparent">Games</span>
          </h1>
          <p className="mt-1 text-sm font-medium tracking-wide text-[#d9ccb2]/85">
            Private Card Lounge · Play with Friends
          </p>
        </header>

        {/* Balanced 2-Column Desktop / Thumb-Friendly Stacked Mobile Grid */}
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Left Column: Create Private Table + Join by Code */}
          <main className="salon-glass rounded-3xl border-[#d4af37]/35 p-5 shadow-[0_24px_64px_rgba(0,0,0,0.65)] sm:p-6 lg:col-span-5">
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="nickname-input"
                  className="mb-1.5 block text-[11px] font-bold tracking-[0.18em] text-[#e9d58a]/90 uppercase"
                >
                  Display Nickname
                </label>
                <input
                  ref={nicknameInputRef}
                  id="nickname-input"
                  type="text"
                  value={nickname}
                  onChange={(e) => handleNicknameChange(e.target.value)}
                  maxLength={MAX_NICKNAME_LENGTH}
                  placeholder="e.g. Rafiq"
                  autoComplete="nickname"
                  className="w-full rounded-xl border border-[#d4af37]/25 bg-black/45 px-3.5 py-2.5 text-base text-[#fcfaf4] placeholder-[#a89c85]/60 outline-none transition focus:border-[#d4af37] focus:ring-2 focus:ring-[#d4af37]/25"
                />
              </div>

              {/* Compact Optional Table Name + Optional Password */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="table-name-input"
                    className="mb-1 block text-[10px] font-bold tracking-[0.16em] text-[#d9ccb2]/80 uppercase"
                  >
                    Table Name
                  </label>
                  <input
                    id="table-name-input"
                    type="text"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    maxLength={MAX_ROOM_NAME_LENGTH}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-[#d4af37]/20 bg-black/35 px-3 py-2 text-sm text-[#fcfaf4] placeholder-[#a89c85]/50 outline-none transition focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="table-password-input"
                    className="mb-1 flex items-center gap-1 text-[10px] font-bold tracking-[0.16em] text-[#d9ccb2]/80 uppercase"
                  >
                    <Lock className="h-2.5 w-2.5 text-[#d4af37]/80" />
                    Password (optional)
                  </label>
                  <input
                    id="table-password-input"
                    type="password"
                    value={roomPassword}
                    onChange={(e) => setRoomPassword(e.target.value)}
                    maxLength={MAX_ROOM_PASSWORD_LENGTH}
                    placeholder="Open table"
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-[#d4af37]/20 bg-black/35 px-3 py-2 text-sm text-[#fcfaf4] placeholder-[#a89c85]/50 outline-none transition focus:border-[#d4af37]"
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-400/35 bg-rose-950/55 px-3.5 py-2.5 text-xs text-rose-200 sm:text-sm"
                >
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={handleCreateRoom}
                disabled={creating}
                className="lounge-gold-btn flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-extrabold tracking-wide transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Plus className="h-4 w-4 stroke-[2.75]" />
                {creating ? 'Creating Table…' : 'Create Private Table'}
              </button>

              <div className="relative flex items-center">
                <div className="flex-1 border-t border-[#d4af37]/20" />
                <span className="px-3 text-[10px] font-bold tracking-[0.2em] text-[#c7b799]/75 uppercase">
                  or join with room code
                </span>
                <div className="flex-1 border-t border-[#d4af37]/20" />
              </div>

              <form onSubmit={handleJoinRoomForm}>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => {
                      const clean = e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, '')
                        .slice(0, ROOM_CODE_LENGTH);
                      setJoinCode(clean);
                      if (error) setError(null);
                    }}
                    maxLength={ROOM_CODE_LENGTH}
                    placeholder="SIUU29"
                    aria-label="Room code"
                    className="min-w-0 flex-1 rounded-xl border border-[#d4af37]/25 bg-black/45 px-3.5 py-2.5 text-center font-mono text-base font-bold tracking-[0.28em] text-[#f7e8b0] uppercase placeholder-[#a89c85]/45 outline-none transition focus:border-[#d4af37] focus:ring-2 focus:ring-[#d4af37]/25"
                  />
                  <button
                    type="submit"
                    disabled={joiningCode !== null}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#d4af37]/45 bg-[#d4af37]/12 px-4 py-2.5 text-sm font-bold text-[#f3e3a1] transition hover:border-[#d4af37]/80 hover:bg-[#d4af37]/22 active:scale-[0.99] disabled:opacity-50"
                  >
                    Join Table
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </div>
          </main>

          {/* Right Column: Live Active Tables Window */}
          <section
            aria-label="Active Tables"
            className="salon-glass flex flex-col rounded-3xl border-[#d4af37]/35 p-5 shadow-[0_24px_64px_rgba(0,0,0,0.6)] sm:p-6 lg:col-span-7"
          >
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-[#d4af37]/40 bg-[#d4af37]/12 text-[#f3e3a1]">
                  <Radio className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold tracking-wide text-[#fcfaf4] uppercase">
                    Active Tables
                  </h2>
                  <p className="text-[11px] text-[#c7b799]/75">
                    Live rooms open in the lounge
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d4af37]/35 bg-black/40 px-2.5 py-1 text-[11px] font-bold text-[#f3e3a1]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    activeRooms.length > 0 ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]' : 'bg-slate-500'
                  }`}
                />
                {activeRooms.length} {activeRooms.length === 1 ? 'Table' : 'Tables'}
              </span>
            </div>

            {activeRooms.length === 0 ? (
              <div className="flex min-h-[248px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#d4af37]/25 bg-black/25 px-5 py-8 text-center">
                <div className="mb-3 flex items-center">
                  <div className="-mr-2 -rotate-[10deg] opacity-80">
                    <CardBack className="h-12 w-8.5 rounded-[4px]" />
                  </div>
                  <div className="z-10 rotate-[8deg]">
                    <CardBack className="h-12 w-8.5 rounded-[4px]" />
                  </div>
                </div>
                <div className="text-sm font-bold text-[#fcfaf4]">
                  No active tables right now
                </div>
                <p className="mt-1 max-w-xs text-xs text-[#c7b799]/70">
                  Create a private table on the left—it will appear here immediately for friends in the lounge.
                </p>
              </div>
            ) : (
              <div className="chat-scroll max-h-[310px] space-y-2.5 overflow-y-auto pr-1">
                {activeRooms.map((room) => {
                  const isWaiting = room.status === 'WAITING';
                  const isJoiningThis = joiningCode === room.roomCode;

                  return (
                    <div
                      key={room.roomCode}
                      className="flex flex-col gap-2.5 rounded-2xl border border-[#d4af37]/25 bg-black/35 p-3.5 transition hover:border-[#d4af37]/55 hover:bg-black/45 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {room.hasPassword && (
                            <span
                              title="Password-protected table"
                              aria-label="Password-protected table"
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#d4af37]/55 bg-[#d4af37]/15 text-[#f3e3a1]"
                            >
                              <Lock className="h-2.5 w-2.5" />
                            </span>
                          )}
                          <span className="truncate text-sm font-extrabold text-[#fcfaf4]">
                            {room.roomName}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              isWaiting
                                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                                : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                            }`}
                          >
                            {isWaiting ? 'Waiting' : 'In Match'}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#c7b799]/80">
                          <span>
                            Host: <b className="text-[#f3e3a1]">{room.hostName}</b>
                          </span>
                          <span className="text-[#d4af37]/40">·</span>
                          <span>{room.gameType}</span>
                          <span className="text-[#d4af37]/40">·</span>
                          <span className="font-mono text-[11px] font-semibold tracking-wider text-[#d9ccb2]/70">
                            #{room.roomCode}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-between gap-2.5 sm:justify-end">
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-bold text-[#fcfaf4]">
                          <Users className="h-3 w-3 text-[#d4af37]" />
                          {room.playerCount}/{room.maxPlayers}
                        </span>

                        <button
                          type="button"
                          disabled={isJoiningThis}
                          onClick={() => handleJoinActiveTable(room)}
                          className="lounge-gold-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold tracking-wide transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {room.hasPassword && <Lock className="h-3 w-3" />}
                          {isJoiningThis ? 'Joining…' : 'Join'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Games in the Lounge row */}
        <section className="mx-auto max-w-xl space-y-2">
          <div className="flex items-center justify-center gap-2 text-[10px] font-bold tracking-[0.24em] text-[#d9ccb2]/75 uppercase">
            <Sparkles className="h-3 w-3 text-[#d4af37]" />
            Games in the Lounge
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="salon-glass relative flex flex-col justify-between rounded-2xl border-[#d4af37]/55 bg-gradient-to-b from-[#133b34]/90 to-[#0a211d]/90 p-3 shadow-[0_8px_20px_rgba(0,0,0,0.4)]">
              <div className="flex items-center justify-between gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                <span className="rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 uppercase">
                  Active
                </span>
              </div>
              <div className="mt-2">
                <div className="text-xs font-extrabold leading-tight text-[#fcfaf4]">
                  29 Card Game
                </div>
                <div className="mt-0.5 text-[10px] font-medium text-[#e9d58a]/80">
                  4 Players
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-black/25 p-3 opacity-75 backdrop-blur-sm">
              <div className="flex items-center justify-end">
                <span className="rounded-full border border-white/10 bg-white/5 px-1.5 py-0.5 text-[8.5px] font-semibold text-slate-400 uppercase">
                  Soon
                </span>
              </div>
              <div className="mt-2">
                <div className="text-xs font-bold leading-tight text-slate-300">
                  Callbreak
                </div>
                <div className="mt-0.5 text-[10px] text-slate-500">
                  Coming Soon
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-black/25 p-3 opacity-75 backdrop-blur-sm">
              <div className="flex items-center justify-end">
                <span className="rounded-full border border-white/10 bg-white/5 px-1.5 py-0.5 text-[8.5px] font-semibold text-slate-400 uppercase">
                  Soon
                </span>
              </div>
              <div className="mt-2">
                <div className="text-xs font-bold leading-tight text-slate-300">
                  Uno
                </div>
                <div className="mt-0.5 text-[10px] text-slate-500">
                  Coming Soon
                </div>
              </div>
            </div>
          </div>
        </section>

        <footer className="flex items-center justify-center gap-2 text-xs text-[#c7b799]/70">
          <Users className="h-3.5 w-3.5 text-[#d4af37]/80" />
          <span>4-player table · Smart disconnect bot · Zero sign-up</span>
        </footer>
      </div>

      {/* Password Prompt Modal for Locked Tables */}
      {passwordTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="password-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setPasswordTarget(null)}
        >
          <div
            className="salon-glass w-full max-w-sm rounded-3xl border-[#d4af37]/50 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#d4af37]/50 bg-[#d4af37]/15 text-[#f3e3a1]">
                  <KeyRound className="h-4 w-4" />
                </span>
                <div>
                  <h3 id="password-modal-title" className="text-base font-extrabold text-[#fcfaf4]">
                    Locked Table
                  </h3>
                  <p className="text-xs text-[#c7b799]/80">
                    {passwordTarget.roomName
                      ? `${passwordTarget.roomName} (#${passwordTarget.roomCode})`
                      : `Table #${passwordTarget.roomCode}`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                aria-label="Close password modal"
                className="rounded-full p-1 text-[#c7b799] transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handlePasswordModalSubmit} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="unlock-password-input"
                  className="mb-1.5 block text-[11px] font-bold tracking-[0.16em] text-[#e9d58a]/90 uppercase"
                >
                  Table Password
                </label>
                <input
                  id="unlock-password-input"
                  type="password"
                  autoFocus
                  value={passwordDraft}
                  onChange={(e) => {
                    setPasswordDraft(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  maxLength={MAX_ROOM_PASSWORD_LENGTH}
                  placeholder="Enter password…"
                  className="w-full rounded-xl border border-[#d4af37]/30 bg-black/50 px-3.5 py-2.5 text-sm text-[#fcfaf4] placeholder-[#a89c85]/55 outline-none transition focus:border-[#d4af37] focus:ring-2 focus:ring-[#d4af37]/25"
                />
              </div>

              {passwordError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-400/40 bg-rose-950/65 px-3 py-2 text-xs font-medium text-rose-200"
                >
                  {passwordError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPasswordTarget(null)}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-[#d9ccb2] transition hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPassword}
                  className="lounge-gold-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold tracking-wide transition active:scale-[0.98] disabled:opacity-60"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {submittingPassword ? 'Checking…' : 'Unlock & Join'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
