import { BALANCE } from '../balance';
import { DIRECTIONS, facingToward } from '../grid';
import { refreshBudget } from '../rules/budget';
import { planMove } from '../rules/pathfinding';
import type { GameState, SideId, Unit } from '../types';
import type {
  Command,
  CommandResult,
  EndTurnCommand,
  FaceCommand,
  GameEvent,
  MoveCommand,
  SetStanceCommand,
} from './types';
import { reject } from './types';

export * from './types';

/**
 * Validates and applies a command. Pure: the input state is never mutated.
 * Invalid commands are rejected with a reason; this function does not throw for rule violations.
 */
export function applyCommand(state: GameState, command: Command): CommandResult {
  if (state.status !== 'playing') return reject('gameOver', 'The game is over.');
  if (command.side !== state.turn.side)
    return reject('notYourTurn', `It is not ${command.side}'s turn.`);

  switch (command.type) {
    case 'move':
      return applyMove(state, command);
    case 'face':
      return applyFace(state, command);
    case 'setStance':
      return applySetStance(state, command);
    case 'endTurn':
      return applyEndTurn(state, command);
  }
}

/** Shortcut for tests and the AI: applies a list of commands, stops at the first rejection. */
export function applyCommands(state: GameState, commands: Command[]): CommandResult {
  let current = state;
  const events: GameEvent[] = [];
  for (const command of commands) {
    const result = applyCommand(current, command);
    if (!result.ok) return result;
    current = result.state;
    events.push(...result.events);
  }
  return { ok: true, state: current, events };
}

function ownUnit(
  state: GameState,
  side: SideId,
  unitId: string,
): { unit: Unit } | { error: CommandResult } {
  const unit = state.units[unitId];
  if (!unit) return { error: reject('unknownUnit', `Unknown unit ${unitId}.`) };
  if (unit.side !== side) return { error: reject('notYourUnit', `${unit.name} is not yours.`) };
  return { unit };
}

function withUnit(state: GameState, unit: Unit): GameState {
  return { ...state, units: { ...state.units, [unit.id]: unit } };
}

/** GDD §4.3, §4.4: move along the cheapest path; costs MP. */
function applyMove(state: GameState, command: MoveCommand): CommandResult {
  const found = ownUnit(state, command.side, command.unitId);
  if ('error' in found) return found.error;
  const { unit } = found;

  const plan = planMove(state, unit, command.to);
  if (!plan) return reject('unreachable', `${unit.name} can't reach that tile.`);
  if (plan.cost > unit.mp)
    return reject('notEnoughMp', `${unit.name} has too few movement points.`);

  const last = plan.path[plan.path.length - 1]!;
  const beforeLast = plan.path[plan.path.length - 2]!;
  const moved: Unit = {
    ...unit,
    pos: { x: last.x, y: last.y },
    mp: unit.mp - plan.cost,
    facing: facingToward(beforeLast, last, unit.facing),
    freeFacing: true,
  };
  return {
    ok: true,
    state: withUnit(state, moved),
    events: [{ type: 'unitMoved', unitId: unit.id, path: plan.path, cost: plan.cost }],
  };
}

/** GDD §6 / Q21: choosing the look direction is free right after a move, otherwise 1 MP. */
function applyFace(state: GameState, command: FaceCommand): CommandResult {
  const found = ownUnit(state, command.side, command.unitId);
  if ('error' in found) return found.error;
  const { unit } = found;
  if (!Number.isInteger(command.facing) || DIRECTIONS[command.facing] === undefined) {
    return reject('noChange', 'Invalid direction.');
  }
  if (unit.facing === command.facing)
    return reject('noChange', `${unit.name} already looks that way.`);

  const cost = unit.freeFacing ? 0 : BALANCE.costs.turnMp;
  if (cost > unit.mp)
    return reject('notEnoughMp', `${unit.name} has too few movement points to turn.`);
  const turned: Unit = { ...unit, facing: command.facing, mp: unit.mp - cost };
  return {
    ok: true,
    state: withUnit(state, turned),
    events: [{ type: 'unitFaced', unitId: unit.id, facing: command.facing, cost }],
  };
}

/** GDD §4.4: change stance (standing/ducked) for 1 MP. */
function applySetStance(state: GameState, command: SetStanceCommand): CommandResult {
  const found = ownUnit(state, command.side, command.unitId);
  if ('error' in found) return found.error;
  const { unit } = found;
  if (unit.stance === command.stance)
    return reject('noChange', `${unit.name} is already ${unit.stance}.`);
  const cost = BALANCE.costs.stanceMp;
  if (cost > unit.mp) return reject('notEnoughMp', `${unit.name} has too few movement points.`);
  const changed: Unit = { ...unit, stance: command.stance, mp: unit.mp - cost, freeFacing: false };
  return {
    ok: true,
    state: withUnit(state, changed),
    events: [{ type: 'stanceChanged', unitId: unit.id, stance: command.stance, cost }],
  };
}

/** GDD §4.2, §4.3.2: the other side's turn starts; its units get fresh budgets. */
function applyEndTurn(state: GameState, command: EndTurnCommand): CommandResult {
  const nextSide: SideId = command.side === 'player' ? 'enemy' : 'player';
  const nextNumber = nextSide === 'player' ? state.turn.number + 1 : state.turn.number;
  const units: Record<string, Unit> = {};
  for (const id of state.unitOrder) {
    const u = state.units[id]!;
    units[id] = u.side === nextSide ? refreshBudget(u) : { ...u, freeFacing: false };
  }
  return {
    ok: true,
    state: { ...state, units, turn: { number: nextNumber, side: nextSide } },
    events: [
      { type: 'turnEnded', side: command.side },
      { type: 'turnStarted', side: nextSide, number: nextNumber },
    ],
  };
}
