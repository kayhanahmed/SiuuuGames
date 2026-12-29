# SiuuuGames — Project Specification (`SPEC.md`)

## 1. Overview

**SiuuuGames** is a private, mobile-friendly multiplayer browser game hub built for a friend circle across Bangladesh, the UK, and Europe.

* **v1 Game:** 29 Card Game (4-player partnership trick-taking game).
* **Extensibility:** Built with a shared Room/Lobby platform and a pluggable Game Engine interface so new games (e.g., Callbreak, Ludo, Uno, Spades) can be added cleanly later without rewriting networking or lobby code.

## 2. Tech Stack & Deployment

* **Language:** TypeScript everywhere (monorepo).
* **Structure:**
  * `client/` — React + Vite + Tailwind CSS + Socket.IO Client
  * `server/` — Node.js + Express + Socket.IO Server
  * `shared/` — Shared TypeScript types, Socket event contracts, and constants
* **State Storage (v1):** In-memory on the server (no database required for v1).
* **Deployment Target:**
  * Frontend: Vercel
  * Backend: Render or Fly.io in **Singapore (`sin`)**, **Mumbai (`bom`)**, or **Frankfurt (`fra`)** for balanced latency across Bangladesh, the UK, and Europe.

## 3. Modular Platform Architecture (Multi-Game Ready)

### 3.1 Core Platform Layer (Shared Across All Games)

* **Zero-Friction Access:** Players enter a display nickname (stored with a persistent `playerToken` in `localStorage` for seamless reconnection).
* **Room & Lobby System:**
  * Create Room -> generates a 6-character uppercase room code (e.g., `SIUU29`) and a copyable invite URL (`/room/SIUU29`).
  * Game Selector (host picks which game to play; defaults to `twenty-nine`).
  * Seat Selection: Players can pick or swap seats (for 29: Seats 0 & 2 = Team A, Seats 1 & 3 = Team B).
  * Ready-Up & Host "Start Game" button.
  * In-room text chat & quick emoji reactions.
* **Reconnection Handling:**
  * If a player refreshes or loses connection on mobile data, their seat is held for 120 seconds.
  * Reconnecting with the same `playerToken` immediately restores their full private view of the active game.

### 3.2 Game Plugin Interface (`server/games/types.ts`)

Every game lives in `server/games/<game-id>/` and implements:

```ts
export interface GamePlugin<TState, TAction, TPlayerView> {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  createInitialState(players: RoomPlayer[], options?: Record<string, unknown>): TState;
  validateAction(state: TState, playerId: string, action: TAction): { valid: boolean; reason?: string };
  applyAction(state: TState, playerId: string, action: TAction): TState;
  getPlayerView(state: TState, playerId: string): TPlayerView;
}
```

* **Server-Authoritative Anti-Cheat:** All shuffling, dealing, hidden trump storage, and move validation happen strictly on the server. `getPlayerView` must **never** leak other players' hands or an unrevealed trump suit.

## 4. Game 1: 29 Card Game (`twenty-nine`) Ruleset

### 4.1 Deck, Rank & Point Values

* **32-card deck:** `J, 9, A, 10, K, Q, 8, 7` in 4 suits (`spades`, `hearts`, `diamonds`, `clubs`).
* **Rank order (highest -> lowest):** `J > 9 > A > 10 > K > Q > 8 > 7`.
* **Card points:** `J = 3`, `9 = 2`, `A = 1`, `10 = 1`, `K = 0`, `Q = 0`, `8 = 0`, `7 = 0`.
* **Total points per round:** 28 card points + 1 point for winning the 8th (last) trick = **29 points**.
* **Teams & Turn Order:** 4 players; Seats 0 & 2 (Team A) vs. Seats 1 & 3 (Team B). Turn order is counter-clockwise (`0 -> 1 -> 2 -> 3 -> 0`). Dealer rotates each round.

### 4.2 Round Flow & State Machine

1. **First Deal (`DEAL_1`):**
   * Deal 4 cards to each player.
   * **Auto-Redeal Check #1:** If any player has 0 points in their first 4 cards, automatically announce the redeal and deal a fresh hand.
2. **Bidding (`BIDDING`):**
   * Starts with the player next to the dealer.
   * **Range:** Minimum bid **16**, maximum **28**.
   * Players can **Bid** (higher than current highest bid, or match if holding priority in sequential bidding) or **Pass**.
   * If all 4 players pass without a bid, auto-redeal.
   * Highest bidder becomes the **Bidder** (Declarer).
3. **Trump / Mode Selection (`TRUMP_SELECT`):**
   * Only the **Bidder** chooses one of the following:
     * **Trump Suit** (`spades` | `hearts` | `diamonds` | `clubs`): hidden trump suit until revealed during trick play. May optionally be combined with **Reverse**.
     * **Seventh Card:** the 7th card dealt to the Bidder (3rd card of their second 4-card deal) automatically determines the hidden trump suit. May optionally be combined with **Reverse**.
     * **Reverse (modifier with Trump Suit or Seventh Card):** keeps the hidden trump suit and flips card ranking to `7 > 8 > Q > K > 10 > A > 9 > J` in both the led suit and trump suit (card point values stay unchanged). Both the trump suit and Reverse stay hidden face-down for **everyone (including the Bidder)** until revealed when void in the led suit.
     * **Joker:** round played with **no trump** and normal card ranking (`J > 9 > A > 10 > K > Q > 8 > 7`). Announced immediately.
   * All hidden trump cards (`SUIT` and `SEVENTH_CARD`, with or without `Reverse`) remain completely face-down for **everyone (including the Bidder)** until revealed during trick play.
4. **Second Deal (`DEAL_2`):**
   * Deal the remaining 4 cards to each player (8 cards total).
   * **Auto-Redeal Check #2:** Automatically redeal if any player has **0 points across all 8 cards** OR holds **all 4 Jacks**.
5. **Pre-Play Calls (`PRE_PLAY_CALLS`):**
   * Short interactive phase before Trick 1 begins (players can confirm "Ready / Play" or make a permitted call):
     * **Defenders (opposing team):** may call **Double** (round stake becomes ±2 game points) or **Single Hand** (solo 1v2 play with no trump; their partner's cards are folded/inactive; the solo player must win **all 8 tricks** for ±3 game points).
     * **Bidder's partner:** may call **Single Hand** only (cannot Double or Redouble).
     * **Bidder (who set trump):** may **only** call **Redouble** (round stake becomes ±4 game points, only if a defender called Double; cannot Double or Single Hand).
6. **Trick Play (`PLAYING`):**
   * 8 tricks total. Player next to the dealer leads Trick 1; each trick's winner leads the next.
   * **Follow Suit:** Players must play a card of the led suit if they hold one.
   * **Revealing Trump:** If a player has no card of the led suit and trump is still hidden (and not Single Hand), they may choose to **Reveal Trump** before playing their card.
     * Trump suit is immediately broadcast to all players.
     * The player who requested the reveal **must play a trump card** on that trick if they hold one.
   * **Automatic Pair / Marriage (`K + Q` of Trump):**
     * Immediately upon trump reveal, the server checks if any player currently holds **both the King and Queen of the trump suit** unplayed in their hand.
     * If held by the **Bidding Team:** effective target bid decreases by **4** (floored at 16).
     * If held by the **Defending Team:** effective target bid increases by **4** (capped at 28).
     * Broadcast a "Pair!" notification to the table with the updated target.
   * **Trick Winner:** Highest trump card played wins; if no trump was played, highest card of the led suit wins.
7. **Round Scoring & Match End (`ROUND_OVER` / `MATCH_OVER`):**
   * Calculate bidding team's card points + 1 if they won Trick 8.
   * **Standard / Double / Redouble:**
     * If `biddingTeamPoints >= effectiveTarget`, bidding team gains `+stake` (1, 2, or 4); otherwise loses `-stake`.
   * **Single Hand:**
     * If solo player wins all 8 tricks, their team gains `+3`; otherwise loses `-3`.
   * **Match Score:** Tracked from 0 toward **+6** (win) or **-6** (loss) per team.

## 5. Build Milestones (Execute One Phase at a Time)

* **Phase 1 (Scaffold & Lobby):** Monorepo setup, nickname login, create/join room, seat picker, chat, and reconnect test across 4 tabs.
* **Phase 2 (29 Engine + Tests):** Pure TypeScript `twenty-nine` plugin + comprehensive Vitest/Jest unit tests for every rule (bidding, auto-redeal, 7th card, Double/Redouble, Single Hand, hidden trump, auto-Pair, scoring).
* **Phase 3 (29 Table UI):** Responsive 4-seat card table (mobile + desktop), fanned hand, bidding modal, hidden/revealed trump badge, trick animations, and scoreboard.
* **Phase 4 (Polish):** Sound effects, turn indicator/nudge, quick reactions, and "Play Again / Back to Lobby".
* **Phase 5 (Deploy):** Push to GitHub, deploy frontend to Vercel and backend to Render/Fly.io (Singapore/Mumbai/Frankfurt), and playtest with friends.
