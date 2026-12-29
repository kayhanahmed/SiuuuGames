import type { TwentyNinePlayerView } from '@siuuugames/shared';
import { Sparkles } from 'lucide-react';
import { PlayingCard } from './PlayingCard';
import { SUIT_META, cardLabel } from './cardUtils';

interface ScoreHudProps {
  view: TwentyNinePlayerView;
}

function stakeLabel(view: TwentyNinePlayerView): string {
  if (view.prePlay.singleHandSeat !== null) return 'Single Hand ±3';
  if (view.prePlay.redoubledBySeat !== null) return '4× Redouble';
  if (view.prePlay.doubledBySeat !== null) return '2× Double';
  return '1×';
}

export function ScoreHud({ view }: ScoreHudProps) {
  const { matchScores, myTeam, trump, bidAmount, effectiveTarget, bidderSeat } = view;
  const singleHand = view.prePlay.singleHandSeat !== null;
  const bidder = bidderSeat !== null ? view.players.find((p) => p.seat === bidderSeat) : null;

  const teamPill = (team: 'A' | 'B') => (
    <div
      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
        team === 'A'
          ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200'
          : 'border-sky-400/40 bg-sky-400/10 text-sky-200'
      } ${myTeam === team ? 'ring-1 ring-[#d4af37]/70' : ''}`}
    >
      <span>Team {team}</span>
      <span className="text-sm font-bold text-white">{matchScores[team] > 0 ? `+${matchScores[team]}` : matchScores[team]}</span>
    </div>
  );

  let trumpBadge;
  if (view.phase === 'BIDDING' || view.phase === 'DEAL_1' || bidderSeat === null) {
    trumpBadge = <span className="text-slate-400">—</span>;
  } else if (singleHand) {
    trumpBadge = <span className="text-[#e9d58a]">No Trump (Solo)</span>;
  } else if (trump.mode === 'REVERSE') {
    trumpBadge = <span className="font-bold text-amber-200">Reverse · No Trump</span>;
  } else if (trump.mode === 'JOKER') {
    trumpBadge = <span className="font-bold text-violet-200">Joker · No Trump</span>;
  } else if (trump.revealed && trump.revealedSuit) {
    const meta = SUIT_META[trump.revealedSuit];
    trumpBadge = (
      <span className="inline-flex items-center gap-1 rounded bg-[#f8f3e9] px-1.5 py-0.5 font-bold text-[#14181f]">
        <span className={meta.textClass}>{meta.symbol}</span>
        {meta.label}
      </span>
    );
  } else if (trump.privateSuit) {
    const meta = SUIT_META[trump.privateSuit];
    trumpBadge = (
      <span className="inline-flex items-center gap-1 rounded border border-[#d4af37]/60 bg-[#d4af37]/10 px-1.5 py-0.5 text-[#f3e3a1]">
        Peek: <span className="font-bold">{meta.symbol} {meta.label}</span>
        {trump.privateSeventhCard && <span className="text-[10px]">(7th: {cardLabel(trump.privateSeventhCard)})</span>}
      </span>
    );
  } else {
    trumpBadge = (
      <span className="inline-flex items-center gap-1.5 text-slate-300">
        <PlayingCard faceDown size="xs" className="!h-6 !w-4" />
        Hidden
      </span>
    );
  }

  return (
    <div className="salon-glass flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl px-3 py-2 text-xs text-slate-200">
      <div className="flex flex-wrap items-center gap-2">
        {teamPill('A')}
        <span className="text-[10px] text-slate-500">first to ±6</span>
        {teamPill('B')}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>
          Round <b className="text-white">{view.roundNumber}</b>
        </span>
        {bidAmount !== null && (
          <span className="inline-flex items-center gap-1.5">
            Bid <b className="text-white">{bidAmount}</b>
            {bidder && <span className="text-slate-400">({bidder.nickname})</span>}
            {effectiveTarget !== null && effectiveTarget !== bidAmount && (
              <span>
                → Target <b className="text-[#f3e3a1]">{effectiveTarget}</b>
              </span>
            )}
            {trump.pairBonus && (
              <span className="inline-flex items-center gap-0.5 rounded-full border border-[#d4af37]/70 bg-[#d4af37]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#f3e3a1]">
                <Sparkles className="h-3 w-3" />
                Pair {trump.pairBonus.adjustment > 0 ? '+4' : '-4'}
              </span>
            )}
          </span>
        )}
        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-semibold text-[#f3e3a1]">
          {stakeLabel(view)}
        </span>
        {view.isReverse && (
          <span className="turn-pulse rounded-full border border-[#d4af37] bg-[#d4af37]/20 px-2 py-0.5 text-[10px] font-extrabold tracking-widest text-[#f3e3a1]">
            REVERSE
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>
          Pts <b className="text-emerald-300">A {view.roundPoints.A}</b> · <b className="text-sky-300">B {view.roundPoints.B}</b>
        </span>
        <span>
          Tricks <b className="text-emerald-300">{view.tricksWon.A}</b>–<b className="text-sky-300">{view.tricksWon.B}</b>
        </span>
        <span className="inline-flex items-center gap-1">
          Trump: {trumpBadge}
        </span>
      </div>
    </div>
  );
}
