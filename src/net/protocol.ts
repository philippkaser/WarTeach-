import type { Action, FactionId, GameConfig, GameState, PlayerId } from '../game/types';

export type SizeId = 'skirmish' | 'clash';

export interface SeatView {
  name: string;
  faction: FactionId;
  roster: string[];
  ready: boolean;
  connected: boolean;
}

export interface RoomView {
  code: string;
  sizeId: SizeId;
  mapId: string;
  seats: [SeatView | null, SeatView | null];
  started: boolean;
}

export type ClientMsg =
  | { t: 'create'; name: string }
  | { t: 'join'; code: string; name: string }
  | { t: 'rejoin'; code: string; token: string }
  | { t: 'draft'; name: string; faction: FactionId; roster: string[]; ready: boolean }
  | { t: 'settings'; sizeId: SizeId; mapId: string }
  | { t: 'start' }
  | { t: 'action'; action: Action }
  | { t: 'leave' }
  | { t: 'ping' };

export type ServerMsg =
  | { t: 'joined'; code: string; seat: PlayerId; token: string }
  | { t: 'room'; room: RoomView }
  | { t: 'start'; config: GameConfig }
  | { t: 'sync'; config: GameConfig; state: GameState; n: number }
  | { t: 'action'; by: PlayerId; action: Action; n: number }
  | { t: 'reject'; error: string }
  | { t: 'error'; error: string }
  | { t: 'peer'; seat: PlayerId; connected: boolean }
  | { t: 'pong' };
