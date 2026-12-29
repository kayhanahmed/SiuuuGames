import type { TwentyNineAction, TwentyNinePlayerView } from '@siuuugames/shared';
import { ArrowLeft, Trophy } from 'lucide-react';

interface RoundSummaryModalProps {
  view: TwentyNinePlayerView;
  isHost: boolean;
  busy?: boolean;
  onAction: (action: TwentyNineAction) => void;
  onBackToLobby: () => void;
}

export function RoundSummaryModal({ view, isHost, busy = false, onAction, onBackToLobby }: RoundSummaryModalProps) {
  const result = view.lastRoundResult;
  const matchOver = view.phase === 'MATCH_OVER';
  if (!result) return null;

  const other = result.scoringTeam === 'A' ? 'B' : 'A';
  const iWon = view.myTeam !== null && matchOver && view.matchWinner === view.myTeam;
  const lastTrickPoint = result.mode === 'SINGLE_HAND' ? null : result.lastTrickWinnerTeam;
  const deltaLabel = result.scoreDelta > 0 ? `+${result.scoreDelta}` : String(result.scoreDelta);

  const row = (label: string, value: string) => (
    <div className="flex items-center justify-between border-b border-white/5 py-1.5 text-sm">
      <span className="text-slate-400">{label}</span>
      <span className="font-semibold text-white">{value}</span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="salon-glass max-h-full w-full max-w-md overflow-y-auto rounded-3xl p-5">
        <div className="text-center">
          {matchOver ? (
            <>
              <Trophy className="mx-auto h-8 w-8 text-[#d4af37]" />
              <h2 className="mt-1 text-xl font-bold text-[#f3e3a1]">
                Team {view.matchWinner} wins the match!
              </h2>
              {view.myTeam && <p className="text-xs text-slate-400">{iWon ? 'Congratulations — well played.' : 'Better luck next match.'}</p>}
            </>
          ) : (
            <h2 className="text-xl font-bold text-white">
              Round {result.roundNumber}: Team {result.scoringTeam} {result.succeeded ? 'succeeded' : 'failed'}
            </h2>
          )}
        </div>

        <div className="mt-4">
          {row('Mode', result.mode.replace('_', ' '))}
          {result.mode !== 'SINGLE_HAND' && result.bidAmount !== null && row('Bid / Target', `${result.bidAmount} / ${result.effectiveTarget}`)}
          {row('Tricks won', `A ${result.tricksWon.A} – B ${result.tricksWon.B}`)}
          {row(
            `Team ${result.scoringTeam} card points`,
            `${result.biddingTeamPoints}${lastTrickPoint === result.scoringTeam ? ' (incl. +1 last trick)' : ''}`,
          )}
          {row(
            `Team ${other} card points`,
            `${result.defendingTeamPoints}${lastTrickPoint === other ? ' (incl. +1 last trick)' : ''}`,
          )}
          {result.pairBonus && row('Pair bonus', `Team ${result.pairBonus.team} ${result.pairBonus.adjustment > 0 ? '+4' : '-4'} → target ${result.pairBonus.newTarget}`)}
          {result.mode !== 'SINGLE_HAND' && result.trumpMode === 'JOKER' && row('Trump mode', 'Joker (No trump, normal rank)')}
          {result.isReverse && row('Trump mode', 'Reverse (with trump, 7 high)')}
          {row('Stake', result.mode === 'SINGLE_HAND' ? '±3' : `${result.stake}×`)}
          {row(`Team ${result.scoringTeam} score change`, deltaLabel)}
          {row('Match score', `A ${view.matchScores.A} – B ${view.matchScores.B}`)}
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {matchOver ? (
            <button
              type="button"
              onClick={() => onAction({ type: 'NEW_MATCH' })}
              className="rounded-xl bg-gradient-to-b from-[#e9d58a] to-[#b8912c] px-4 py-3 text-sm font-bold text-[#1a1405] active:scale-[0.98]"
            >
              New Match
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onAction({ type: 'NEXT_ROUND' })}
              className="rounded-xl bg-gradient-to-b from-[#e9d58a] to-[#b8912c] px-4 py-3 text-sm font-bold text-[#1a1405] active:scale-[0.98]"
            >
              Next Round
            </button>
          )}
          {isHost && (
            <button
              type="button"
              disabled={busy}
              onClick={onBackToLobby}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Lobby
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
