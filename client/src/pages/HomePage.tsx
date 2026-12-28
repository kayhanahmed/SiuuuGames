import {
  DEFAULT_GAME_ID,
  MAX_NICKNAME_LENGTH,
  ROOM_CODE_LENGTH,
  SOCKET_EVENTS,
} from '@siuuugames/shared';
import { ArrowRight, Plus, Spade, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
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
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <header className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400 shadow-lg shadow-emerald-950/50">
            <Spade className="h-7 w-7 fill-emerald-400/20" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">
            Siuuu<span className="text-emerald-400">Games</span>
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Private multiplayer game hub for the squad
          </p>
        </header>

        <main className="rounded-3xl border border-slate-800 bg-slate-900/75 p-5 shadow-2xl shadow-black/40 backdrop-blur sm:p-6">
          <div className="space-y-5">
            <div>
              <label
                htmlFor="nickname-input"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-300 uppercase"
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
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-white placeholder-slate-500 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleCreateRoom}
              disabled={creating}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              {creating ? 'Creating Room…' : 'Create Room'}
            </button>

            <div className="relative flex items-center">
              <div className="flex-1 border-t border-slate-800" />
              <span className="px-3 text-xs font-medium text-slate-500 uppercase">
                or join with code
              </span>
              <div className="flex-1 border-t border-slate-800" />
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
                  className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-center font-mono text-base font-bold tracking-[0.25em] text-white uppercase placeholder-slate-600 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-5 py-3 text-sm font-semibold text-sky-300 transition hover:bg-sky-500/25 active:scale-[0.99]"
                >
                  Join
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>
        </main>

        <footer className="flex items-center justify-center gap-2 text-xs text-slate-500">
          <Users className="h-3.5 w-3.5" />
          <span>4-player lobby · Instant reconnect · Zero sign-up</span>
        </footer>
      </div>
    </div>
  );
}
