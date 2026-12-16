import type {
  BodyPart,
  Coord,
  Facing,
  GameState,
  GameStatus,
  SideId,
  Stance,
  WeaponId,
} from '../types';

/**
 * Commands: the ONLY way to change GameState (ADR-0003).
 * Every command names the side that issues it, so a future server can check
 * that a client only commands its own units (multiplayer, GDD §1.3).
 */
export type Command =
  | MoveCommand
  | FaceCommand
  | SetStanceCommand
  | AttackCommand
  | ReloadCommand
  | BandageCommand
  | FleeCommand
  | EndTurnCommand;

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

/** GDD §4.4, combat.md: snap (2 AP) or aimed (3 AP, choose a body part) attack. */
export interface AttackCommand {
  type: 'attack';
  side: SideId;
  unitId: string;
  targetId: string;
  aimed: boolean;
  bodyPart?: BodyPart;
}

/** GDD §4.4: reload a weapon that needs it (crossbow, 2 AP). */
export interface ReloadCommand {
  type: 'reload';
  side: SideId;
  unitId: string;
}

/** GDD §5.5: stop the bleeding of the unit itself or an adjacent ally. */
export interface BandageCommand {
  type: 'bandage';
  side: SideId;
  unitId: string;
  targetId: string;
}

/** GDD §4.8 (Q36): leave the battle from a map edge tile. The unit is gone for the battle. */
export interface FleeCommand {
  type: 'flee';
  side: SideId;
  unitId: string;
}

export interface EndTurnCommand {
  type: 'endTurn';
  side: SideId;
}

/** Events describe what happened. The renderer animates them; it never changes state. */
export type GameEvent =
  | { type: 'unitMoved'; unitId: string; path: Coord[]; cost: number }
  /** GDD §4.7 (Q27): the move stopped early because these opponents came into view. */
  | { type: 'moveInterrupted'; unitId: string; spotted: string[] }
  | { type: 'unitFaced'; unitId: string; facing: Facing; cost: number }
  | { type: 'stanceChanged'; unitId: string; stance: Stance; cost: number }
  | { type: 'autoDucked'; unitId: string }
  | {
      type: 'attacked';
      unitId: string;
      targetId: string;
      weapon: WeaponId;
      aimed: boolean;
      chance: number;
      hit: boolean;
      bodyPart: BodyPart | null;
      critical: boolean;
      damage: number;
      cost: number;
    }
  | { type: 'bled'; unitId: string; damage: number }
  | { type: 'unitDowned'; unitId: string }
  /** GDD §4.8 (Q36): the unit left the map from `pos`. */
  | { type: 'unitFled'; unitId: string; pos: Coord }
  | { type: 'reloaded'; unitId: string; cost: number }
  | { type: 'bandaged'; unitId: string; targetId: string; cost: number }
  | { type: 'turnEnded'; side: SideId }
  | { type: 'turnStarted'; side: SideId; number: number }
  | { type: 'battleEnded'; status: Exclude<GameStatus, 'playing'> };

export type RejectReason =
  | 'gameOver'
  | 'notYourTurn'
  | 'unknownUnit'
  | 'notYourUnit'
  | 'downed'
  | 'unreachable'
  | 'notEnoughMp'
  | 'notEnoughAp'
  | 'invalidTarget'
  | 'outOfRange'
  | 'noLineOfSight'
  | 'notLoaded'
  | 'notAtEdge'
  | 'noChange';

export type CommandResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; reason: RejectReason; message: string };

export function reject(reason: RejectReason, message: string): CommandResult {
  return { ok: false, reason, message };
}
