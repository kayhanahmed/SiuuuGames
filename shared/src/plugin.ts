import type { RoomPlayer } from './types.js';

export interface ActionValidationResult {
  valid: boolean;
  reason?: string;
}

export interface GamePlugin<TState = unknown, TAction = unknown, TPlayerView = unknown> {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  description?: string;
  hasTeams?: boolean;
  createInitialState(players: RoomPlayer[], options?: Record<string, unknown>): TState;
  validateAction(state: TState, playerId: string, action: TAction): ActionValidationResult;
  applyAction(state: TState, playerId: string, action: TAction): TState;
  getPlayerView(state: TState, playerId: string): TPlayerView;
  chooseBotAction?(state: TState, playerId: string): TAction | null;
}
