import type { GameState } from '../game/types';

export const BOARD_W = 44;
export const BOARD_H = 30;

/** Board inches (x right, y away from player 1) → world (X, Z). */
export function toWorld(g: Pick<GameState, 'board'> | null, x: number, y: number): [number, number] {
  const w = g?.board.w ?? BOARD_W;
  const h = g?.board.h ?? BOARD_H;
  return [x - w / 2, h / 2 - y];
}

export function toBoard(g: Pick<GameState, 'board'> | null, X: number, Z: number): { x: number; y: number } {
  const w = g?.board.w ?? BOARD_W;
  const h = g?.board.h ?? BOARD_H;
  return { x: X + w / 2, y: h / 2 - Z };
}

/** Board-space facing angle → rotation.y for a model built facing +Z. */
export function facingToRotY(theta: number): number {
  return Math.atan2(Math.cos(theta), -Math.sin(theta));
}
