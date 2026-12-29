import {
  DEFAULT_GAME_ID,
  MAX_NICKNAME_LENGTH,
  ROOM_CODE_LENGTH,
  SOCKET_EVENTS,
} from '@siuuugames/shared';
import { ArrowRight, Crown, Plus, Spade, Sparkles, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CardBack } from '../games/twenty-nine/CardBack';
import { PlayingCard } from '../games/twenty-nine/PlayingCard';
import {
  getOrCreatePlayerToken,
  getSavedNickname,
  saveNickname,
} from '../lib/identity';
import { ensureSocketConnected } from '../lib/socket';

export function HomePage() {
  const navigate = useNavigate();
  const [nickname, setNickname] = useState(() => getSavedNickname());
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const handleNicknameChange = (value: string) => {
    setNickname(value);
    saveNickname(value);
    if (error) setError(null);
  };

  const validateNickname = (): string | null => {
    const trimmed = nickname.trim();
    if (!trimmed) {
      setError('Enter your display nickname first.');
      return null;
    }
    if (trimmed.length > MAX_NICKNAME_LENGTH) {
      setError(`Nickname must be ${MAX_NICKNAME_LENGTH} characters or fewer.`);
      return null;
    }
    saveNickname(trimmed);
    return trimmed;
  };

  const handleCreateRoom = () => {
    const trimmedNickname = validateNickname();
    if (!trimmedNickname || creating) return;

    setCreating(true);
    setError(null);
    const socket = ensureSocketConnected();
    const playerToken = getOrCreatePlayerToken();

    const emitCreate = () => {
      socket.emit(
        SOCKET_EVENTS.ROOM_CREATE,
        {
          nickname: trimmedNickname,
          playerToken,
          gameId: DEFAULT_GAME_ID,
        },
        (res) => {
          setCreating(false);
          if (!res.ok) {
            setError(res.error);
            return;
          }
          navigate(`/room/${res.room.code}`, {
            state: {
              initialRoom: res.room,
              initialPlayerId: res.playerId,
            },
          });
        },
      );
    };

    if (socket.connected) {
      emitCreate();
    } else {
      const onConnectError = () => {
        setCreating(false);
        setError('Could not connect to game server. Is the server running?');
        socket.off('connect', onConnect);
        socket.off('connect_error', onConnectError);
      };
      const onConnect = () => {
        socket.off('connect_error', onConnectError);
        emitCreate();
      };
      socket.once('connect', onConnect);
      socket.once('connect_error', onConnectError);
    }
  };

  const handleJoinRoom = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedNickname = validateNickname();
    if (!trimmedNickname) return;

    const normalizedCode = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (normalizedCode.length !== ROOM_CODE_LENGTH) {
      setError(`Enter a ${ROOM_CODE_LENGTH}-character room code.`);
      return;
    }

    setError(null);
    navigate(`/room/${normalizedCode}`);
  };

  return (
    <div className="salon-bg relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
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
        className="pointer-events-none absolute inset-0 mx-auto max-w-6xl overflow-hidden select-none"
        aria-hidden="true"
      >
        {/* Top-left: Jack of Spades */}
        <div className="lounge-float absolute top-[9%] left-[2%] hidden -rotate-[18deg] opacity-40 drop-shadow-[0_18px_30px_rgba(0,0,0,0.65)] sm:block md:top-[12%] md:left-[6%] md:opacity-60 lg:left-[9%] lg:opacity-80">
          <PlayingCard
            card={{ rank: 'J', suit: 'spades' }}
            size="lg"
            highlight
            className="ring-1 ring-[#d4af37]/50 sm:h-36 sm:w-25 lg:h-40 lg:w-28"
          />
        </div>

        {/* Bottom-left: Ornate Card Back */}
        <div className="lounge-float-slow absolute bottom-[12%] left-[4%] hidden rotate-[14deg] opacity-45 drop-shadow-[0_20px_32px_rgba(0,0,0,0.7)] sm:block md:left-[9%] md:opacity-65 lg:bottom-[15%] lg:left-[12%] lg:opacity-85">
          <CardBack className="h-28 w-20 rounded-xl ring-1 ring-[#d4af37]/45 lg:h-36 lg:w-26" />
        </div>

        {/* Top-right: 9 of Hearts */}
        <div
          className="lounge-float-slow absolute top-[11%] right-[3%] hidden rotate-[16deg] opacity-40 drop-shadow-[0_18px_30px_rgba(0,0,0,0.65)] sm:block md:right-[7%] md:opacity-60 lg:top-[14%] lg:right-[10%] lg:opacity-80"
          style={{ animationDelay: '-2.5s' }}
        >
          <PlayingCard
            card={{ rank: '9', suit: 'hearts' }}
            size="lg"
            highlight
            className="ring-1 ring-[#d4af37]/45 sm:h-36 sm:w-25 lg:h-40 lg:w-28"
          />
        </div>

        {/* Bottom-right: Ace of Diamonds */}
        <div
          className="lounge-float absolute right-[5%] bottom-[13%] hidden -rotate-[14deg] opacity-40 drop-shadow-[0_18px_30px_rgba(0,0,0,0.65)] sm:block md:right-[10%] md:opacity-60 lg:right-[12%] lg:bottom-[16%] lg:opacity-80"
          style={{ animationDelay: '-4s' }}
        >
          <PlayingCard
            card={{ rank: 'A', suit: 'diamonds' }}
            size="lg"
            className="ring-1 ring-[#d4af37]/45 sm:h-34 sm:w-24 lg:h-38 lg:w-27"
          />
        </div>

        {/* Mobile subtle crest cards peeking behind the header */}
        <div className="absolute top-6 left-1/2 flex -translate-x-1/2 items-center sm:hidden">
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

      {/* Main Centered Lounge Entry */}
      <div className="relative z-10 w-full max-w-[430px] space-y-6">
        <header className="text-center">
          <div className="mx-auto mb-3.5 inline-flex items-center gap-2 rounded-full border border-[#d4af37]/35 bg-black/35 px-3.5 py-1 text-[10px] font-bold tracking-[0.26em] text-[#f3e3a1] uppercase backdrop-blur-md">
            <Crown className="h-3 w-3 text-[#d4af37]" />
            SiuuuGames Club
          </div>

          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#d4af37]/55 bg-gradient-to-b from-[#173e36] to-[#0a211d] text-[#f3e3a1] shadow-[0_10px_28px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(243,227,161,0.28)]">
            <Spade className="h-7 w-7 fill-[#d4af37]/30 text-[#f3e3a1]" />
          </div>

          <h1 className="text-4xl font-black tracking-[0.06em] text-[#fcfaf4] uppercase sm:text-[42px]">
            Siuuu<span className="bg-gradient-to-b from-[#f7e8b0] via-[#d4af37] to-[#b08727] bg-clip-text text-transparent">Games</span>
          </h1>
          <p className="mt-1.5 text-sm font-medium tracking-wide text-[#d9ccb2]/85">
            Private Card Lounge · Play with Friends
          </p>
        </header>

        <main className="salon-glass rounded-3xl border-[#d4af37]/35 p-5 shadow-[0_24px_64px_rgba(0,0,0,0.65)] sm:p-6">
          <div className="space-y-5">
            <div>
              <label
                htmlFor="nickname-input"
                className="mb-1.5 block text-[11px] font-bold tracking-[0.18em] text-[#e9d58a]/90 uppercase"
              >
                Display Nickname
              </label>
              <input
                id="nickname-input"
                type="text"
                value={nickname}
                onChange={(e) => handleNicknameChange(e.target.value)}
                maxLength={MAX_NICKNAME_LENGTH}
                placeholder="e.g. Rafiq"
                autoComplete="nickname"
                className="w-full rounded-xl border border-[#d4af37]/25 bg-black/45 px-4 py-3 text-base text-[#fcfaf4] placeholder-[#a89c85]/60 outline-none transition focus:border-[#d4af37] focus:ring-2 focus:ring-[#d4af37]/25"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/35 bg-rose-950/55 px-3.5 py-2.5 text-sm text-rose-200"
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
                or join with table code
              </span>
              <div className="flex-1 border-t border-[#d4af37]/20" />
            </div>

            <form onSubmit={handleJoinRoom} className="space-y-3">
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
                  className="min-w-0 flex-1 rounded-xl border border-[#d4af37]/25 bg-black/45 px-4 py-3 text-center font-mono text-base font-bold tracking-[0.28em] text-[#f7e8b0] uppercase placeholder-[#a89c85]/45 outline-none transition focus:border-[#d4af37] focus:ring-2 focus:ring-[#d4af37]/25"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#d4af37]/45 bg-[#d4af37]/12 px-5 py-3 text-sm font-bold text-[#f3e3a1] transition hover:border-[#d4af37]/80 hover:bg-[#d4af37]/22 active:scale-[0.99]"
                >
                  Join Table
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>
        </main>

        {/* Games in the Lounge row */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-center gap-2 text-[10px] font-bold tracking-[0.24em] text-[#d9ccb2]/75 uppercase">
            <Sparkles className="h-3 w-3 text-[#d4af37]" />
            Games in the Lounge
          </div>

          <div className="grid grid-cols-3 gap-2">
            {/* Active Game */}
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

            {/* Teaser: Callbreak */}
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

            {/* Teaser: Uno */}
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
          <span>4-player table · Instant reconnect · Zero sign-up</span>
        </footer>
      </div>
    </div>
  );
}
