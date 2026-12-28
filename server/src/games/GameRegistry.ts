import { SEAT_COUNT, type GameMetadata } from '@siuuugames/shared';
import type { GamePlugin } from './types.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGamePlugin = GamePlugin<any, any, any>;

export class GameRegistry {
  private readonly plugins = new Map<string, AnyGamePlugin>();

  register(plugin: AnyGamePlugin): void {
    if (this.plugins.has(plugin.id)) {
      throw new Error(`Game plugin with id "${plugin.id}" is already registered.`);
    }
    this.plugins.set(plugin.id, plugin);
  }

  get(id: string): AnyGamePlugin | undefined {
    return this.plugins.get(id);
  }

  has(id: string): boolean {
    return this.plugins.has(id);
  }

  list(): AnyGamePlugin[] {
    return Array.from(this.plugins.values());
  }

  listMetadata(): GameMetadata[] {
    return this.list().map((plugin) => ({
      id: plugin.id,
      name: plugin.name,
      description: plugin.description ?? '',
      minPlayers: plugin.minPlayers,
      maxPlayers: plugin.maxPlayers,
      seatCount: Math.max(SEAT_COUNT, plugin.maxPlayers),
      hasTeams: plugin.hasTeams ?? false,
    }));
  }
}
