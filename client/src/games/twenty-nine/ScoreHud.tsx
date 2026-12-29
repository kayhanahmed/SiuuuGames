import type { TwentyNinePlayerView } from '@siuuugames/shared';
import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSoundMute } from '../../lib/sound';
import { PlayingCard } from './PlayingCard';
import { SUIT_META } from './cardUtils';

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
  const [muted, toggleMuted] = useSoundMute();
  const { trump, bidAmount, effectiveTarget, bidderSeat } = view;
  const singleHand = view.prePlay.singleHandSeat !== null;
  const bidder = bidderSeat !== null ? view.players.find((p) => p.seat === bidderSeat) : null;

  const weTeam = view.myTeam ?? 'A';
  const theyTeam = weTeam === 'A' ? 'B' : 'A';
  const wePts = view.roundPoints[weTeam];
  const theyPts = view.roundPoints[theyTeam];
  const weTricks = view.tricksWon[weTeam];
  const theyTricks = view.tricksWon[theyTeam];

  const [flashWe, setFlashWe] = useState(false);
  const [flashThey, setFlashThey] = useState(false);
  const prevPtsRef = useRef({ we: wePts, they: theyPts, round: view.roundNumber });

  useEffect(() => {
    const prev = prevPtsRef.current;
    if (prev.round !== view.roundNumber) {
      prevPtsRef.current = { we: wePts, they: theyPts, round: view.roundNumber };
      return;
    }

    let timerWe: number | undefined;
    let timerThey: number | undefined;

    if (wePts > prev.we) {
      setFlashWe(true);
      timerWe = window.setTimeout(() => setFlashWe(false), 750);
    }
    if (theyPts > prev.they) {
      setFlashThey(true);
      timerThey = window.setTimeout(() => setFlashThey(false), 750);
    }

    prevPtsRef.current = { we: wePts, they: theyPts, round: view.roundNumber };
    return () => {
      if (timerWe) window.clearTimeout(timerWe);
      if (timerThey) window.clearTimeout(timerThey);
    };
  }, [wePts, theyPts, view.roundNumber]);

  let trumpBadge;
  if (view.phase === 'BIDDING' || view.phase === 'DEAL_1' || bidderSeat === null) {
    trumpBadge = <span className="text-slate-400">—</span>;
  } else if (singleHand) {
    trumpBadge = <span className="text-[#e9d58a]">No Trump (Solo)</span>;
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
  } else {
    // Strictly hidden for ALL players (no private peek)
    trumpBadge = (
      <span className="inline-flex items-center gap-1.5 text-slate-300">
        <PlayingCard faceDown size="xs" className="!h-6 !w-4" />
        Hidden
      </span>
    );
  }

  return (
    <div className="salon-glass flex items-center justify-between gap-2 rounded-2xl px-2.5 py-1.5 text-xs text-slate-200 sm:flex-wrap sm:gap-x-4 sm:gap-y-2 sm:px-3 sm:py-2">
      {/* Clean, prominent Live Ongoing Round Score */}
      <div className="flex items-center gap-1.5 sm:flex-wrap sm:gap-2">
        <div
          className={`flex items-center gap-1.5 rounded-full border border-[#d4af37]/45 bg-black/35 px-2.5 py-0.5 transition sm:gap-2 sm:px-3 sm:py-1 ${
            flashWe ? 'score-flash border-[#f3e3a1]' : ''
          }`}
        >
          <span className="text-[10px] font-bold tracking-wider text-emerald-300 uppercase">We</span>
          <span className="text-sm font-extrabold text-white">{wePts}</span>
          <span className="hidden text-[10px] text-slate-400 sm:inline">pts</span>
        </div>

        <span className="text-slate-500">·</span>

        <div
          className={`flex items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-2.5 py-0.5 transition sm:gap-2 sm:px-3 sm:py-1 ${
            flashThey ? 'score-flash border-sky-300' : ''
          }`}
        >
          <span className="text-[10px] font-bold tracking-wider text-sky-300 uppercase">They</span>
          <span className="text-sm font-extrabold text-white">{theyPts}</span>
          <span className="hidden text-[10px] text-slate-400 sm:inline">pts</span>
        </div>

        {effectiveTarget !== null && !singleHand && (
          <span className="rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-2 py-0.5 text-[11px] font-bold text-[#f3e3a1] sm:px-2.5 sm:py-1">
            Call {effectiveTarget}
          </span>
        )}

        {trump.pairBonus && (
          <span className="inline-flex items-center gap-0.5 rounded-full border border-[#d4af37]/70 bg-[#d4af37]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#f3e3a1] sm:hidden">
            <Sparkles className="h-2.5 w-2.5" />
            {trump.pairBonus.adjustment > 0 ? '+4' : '-4'}
          </span>
        )}

        {view.isReverse && (
          <span className="rounded-full border border-[#d4af37]/80 bg-[#d4af37]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold tracking-wider text-[#f3e3a1] sm:hidden">
            REV
          </span>
        )}
      </div>

      {/* Round / Bid / Stake — desktop & tablet detail */}
      <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 sm:flex">
        <span>
          Round <b className="text-white">{view.roundNumber}</b>
        </span>
        {bidAmount !== null && (
          <span className="inline-flex items-center gap-1.5">
            Bid <b className="text-white">{bidAmount}</b>
            {bidder && <span className="text-slate-400">({bidder.nickname})</span>}
            {trump.pairBonus && (
              <span className="inline-flex items-center gap-0.5 rounded-full border border-[#d4af37]/70 bg-[#d4af37]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#f3e3a1]">
                <Sparkles className="h-3 w-3" />
                Marriage {trump.pairBonus.adjustment > 0 ? '+4' : '-4'}
              </span>
            )}
          </span>
        )}
        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-semibold text-[#f3e3a1]">
          {stakeLabel(view)}
        </span>
        {view.isReverse && (
          <span className="turn-pulse rounded-full border border-[#d4af37] bg-[#d4af37]/20 px-2 py-0.5 text-[10px] font-extrabold tracking-widest text-[#f3e3a1]">
            REVERSE (7 &gt; J)
          </span>
        )}
      </div>

      {/* Tricks, Trump (desktop) & Mute (always) */}
      <div className="flex items-center gap-2 sm:flex-wrap sm:gap-x-3 sm:gap-y-1">
        <span className="hidden sm:inline">
          Tricks <b className="text-emerald-300">We {weTricks}</b> · <b className="text-sky-300">They {theyTricks}</b>{' '}
          <span className="text-slate-400">({view.completedTricksCount}/8)</span>
        </span>
        <span className="hidden items-center gap-1 sm:inline-flex">
          Trump: {trumpBadge}
        </span>
        <button
          type="button"
          onClick={toggleMuted}
          aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
          title={muted ? 'Unmute sounds' : 'Mute sounds'}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-200 transition hover:border-[#d4af37]/60 hover:text-[#f3e3a1] active:scale-95"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5 text-slate-400" /> : <Volume2 className="h-3.5 w-3.5 text-[#f3e3a1]" />}
        </button>
      </div>
    </div>
  );
}
