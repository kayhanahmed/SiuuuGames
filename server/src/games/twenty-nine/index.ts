import {
  DEFAULT_GAME_ID,
  type TwentyNineAction,
  type TwentyNinePlayerView,
} from '@siuuugames/shared';
import type { GamePlugin } from '../types.js';
import { chooseTwentyNineBotAction } from './bot.js';
import {
  applyAction,
  createInitialState,
  getPlayerView,
  validateAction,
  type TwentyNineOptions,
  type TwentyNineState,
} from './engine.js';

export { chooseTwentyNineBotAction };
export type { TwentyNineOptions, TwentyNineState };

export const twentyNinePlugin: GamePlugin<
  TwentyNineState,
  TwentyNineAction,
  TwentyNinePlayerView
> = {
  id: DEFAULT_GAME_ID,
  name: '29 Card Game',
  description:
    '4-player partnership trick-taking classic (Team A: Seats 0 & 2 vs Team B: Seats 1 & 3).',
  minPlayers: 4,
  maxPlayers: 4,
  hasTeams: true,
  createInitialState,
  validateAction,
  applyAction,
  getPlayerView,
  chooseBotAction: chooseTwentyNineBotAction,
};
