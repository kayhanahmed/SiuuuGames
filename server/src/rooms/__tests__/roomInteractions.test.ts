import {
  ALLOWED_REACTIONS,
  NUDGE_COOLDOWN_MS,
  REACTION_COOLDOWN_MS,
  type RoomNudgeEvent,
  type RoomReactionEvent,
} from '@siuuugames/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameRegistry } from '../../games/GameRegistry.js';
import { twentyNinePlugin } from '../../games/twenty-nine/index.js';
import { RoomManager } from '../RoomManager.js';

describe('RoomManager platform reactions & nudges', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-29T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function setupRoom() {
    const registry = new GameRegistry();
    registry.register(twentyNinePlugin);

    const reactions: Array<{ code: string; event: RoomReactionEvent }> = [];
    const nudges: Array<{ code: string; event: RoomNudgeEvent }> = [];

    const manager = new RoomManager(registry, {
      onRoomState() {},
      onChatMessage() {},
      onGameView() {},
      onReaction(code, event) {
        reactions.push({ code, event });
      },
      onNudge(code, event) {
        nudges.push({ code, event });
      },
    });

    const c0 = manager.createRoom('s0', { nickname: 'Alice', playerToken: 't0' });
    if (!c0.ok) throw new Error('Failed to create room');
    const code = c0.room.code;

    const c1 = manager.joinRoom('s1', { code, nickname: 'Bob', playerToken: 't1' });
    const c2 = manager.joinRoom('s2', { code, nickname: 'Cara', playerToken: 't2' });
    if (!c1.ok || !c2.ok) throw new Error('Failed to join room');

    return {
      manager,
      code,
      p0: c0.playerId,
      p1: c1.playerId,
      p2: c2.playerId,
      reactions,
      nudges,
    };
  }

  it('broadcasts allowed reactions and enforces per-player 1.5s rate limit', () => {
    const { manager, code, p0, reactions } = setupRoom();

    // Disallowed emoji rejected
    expect(manager.sendReaction('s0', '🤡').ok).toBe(false);
    expect(reactions).toHaveLength(0);

    // Allowed emoji succeeds
    const res1 = manager.sendReaction('s0', ALLOWED_REACTIONS[0]);
    expect(res1.ok).toBe(true);
    expect(reactions).toHaveLength(1);
    expect(reactions[0].code).toBe(code);
    expect(reactions[0].event.playerId).toBe(p0);
    expect(reactions[0].event.nickname).toBe('Alice');
    expect(reactions[0].event.seat).toBe(0);
    expect(reactions[0].event.emoji).toBe('🔥');

    // Immediate second reaction from same player is rate-limited
    expect(manager.sendReaction('s0', '😂').ok).toBe(false);
    expect(reactions).toHaveLength(1);

    // Different player can react immediately (per-player limit)
    expect(manager.sendReaction('s1', '👏').ok).toBe(true);
    expect(reactions).toHaveLength(2);

    // After 1.5s, first player can react again
    vi.advanceTimersByTime(REACTION_COOLDOWN_MS);
    expect(manager.sendReaction('s0', '⚽').ok).toBe(true);
    expect(reactions).toHaveLength(3);

    manager.dispose();
  });

  it('broadcasts nudges, blocks self/unknown targets, and enforces per-room 10s cooldown', () => {
    const { manager, code, p0, p1, nudges } = setupRoom();

    // Cannot nudge self or unknown player
    expect(manager.sendNudge('s0', p0).ok).toBe(false);
    expect(manager.sendNudge('s0', 'unknown-id').ok).toBe(false);
    expect(nudges).toHaveLength(0);

    // Valid nudge succeeds
    const res1 = manager.sendNudge('s0', p1);
    expect(res1.ok).toBe(true);
    expect(nudges).toHaveLength(1);
    expect(nudges[0].code).toBe(code);
    expect(nudges[0].event.fromPlayerId).toBe(p0);
    expect(nudges[0].event.fromNickname).toBe('Alice');
    expect(nudges[0].event.targetPlayerId).toBe(p1);

    // Another player in the same room is blocked during the 10s per-room cooldown
    vi.advanceTimersByTime(4_000);
    const blocked = manager.sendNudge('s2', p1);
    expect(blocked.ok).toBe(false);
    expect(nudges).toHaveLength(1);

    // After 10s total, nudge is allowed again
    vi.advanceTimersByTime(NUDGE_COOLDOWN_MS - 4_000);
    expect(manager.sendNudge('s2', p1).ok).toBe(true);
    expect(nudges).toHaveLength(2);
    expect(nudges[1].event.fromNickname).toBe('Cara');

    manager.dispose();
  });
});
