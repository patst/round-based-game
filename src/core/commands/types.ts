import type { Coord, Facing, GameState, SideId, Stance } from '../types';

/**
 * Commands: the ONLY way to change GameState (ADR-0003).
 * Every command names the side that issues it, so a future server can check
 * that a client only commands its own units (multiplayer, GDD §1.3).
 */
export type Command = MoveCommand | FaceCommand | SetStanceCommand | EndTurnCommand;

export interface MoveCommand {
  type: 'move';
  side: SideId;
  unitId: string;
  to: Coord;
}

/** Choose where a unit looks. Free right after a move, otherwise costs MP (GDD §6, Q21). */
export interface FaceCommand {
  type: 'face';
  side: SideId;
  unitId: string;
  facing: Facing;
}

export interface SetStanceCommand {
  type: 'setStance';
  side: SideId;
  unitId: string;
  stance: Stance;
}

export interface EndTurnCommand {
  type: 'endTurn';
  side: SideId;
}

/** Events describe what happened. The renderer animates them; it never changes state. */
export type GameEvent =
  | { type: 'unitMoved'; unitId: string; path: Coord[]; cost: number }
  | { type: 'unitFaced'; unitId: string; facing: Facing; cost: number }
  | { type: 'stanceChanged'; unitId: string; stance: Stance; cost: number }
  | { type: 'turnEnded'; side: SideId }
  | { type: 'turnStarted'; side: SideId; number: number };

export type RejectReason =
  | 'gameOver'
  | 'notYourTurn'
  | 'unknownUnit'
  | 'notYourUnit'
  | 'unreachable'
  | 'notEnoughMp'
  | 'noChange';

export type CommandResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; reason: RejectReason; message: string };

export function reject(reason: RejectReason, message: string): CommandResult {
  return { ok: false, reason, message };
}
