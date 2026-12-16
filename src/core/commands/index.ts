import { BALANCE } from '../balance';
import { DIRECTIONS, chebyshev, coordKey, facingToward, unitAt } from '../grid';
import { RngCursor } from '../rng';
import { refreshBudget } from '../rules/budget';
import {
  attackBlock,
  attackApCost,
  bandageApCost,
  finalDamage,
  critChance,
  hitChanceTerms,
  sumChance,
  weaponOf,
  willAutoDuck,
  type AttackBlock,
} from '../rules/combat';
import { halfToMp, pathTo, reachableTiles } from '../rules/pathfinding';
import { updateIntel, viewFor, visibleEnemyIds } from '../rules/visibility';
import type { BodyPart, Coord, GameState, GameStatus, SideId, Unit } from '../types';
import type {
  AttackCommand,
  BandageCommand,
  Command,
  CommandResult,
  EndTurnCommand,
  FaceCommand,
  FleeCommand,
  GameEvent,
  MoveCommand,
  RejectReason,
  ReloadCommand,
  SetStanceCommand,
} from './types';
import { reject } from './types';

export * from './types';

/**
 * Validates and applies a command. Pure: the input state is never mutated.
 * Invalid commands are rejected with a reason; this function does not throw for rule violations.
 * After every command, both sides' intel is updated (GDD §4.7) and the battle end is checked (§4.8).
 */
export function applyCommand(state: GameState, command: Command): CommandResult {
  if (state.status !== 'playing') return reject('gameOver', 'The game is over.');
  if (command.side !== state.turn.side)
    return reject('notYourTurn', `It is not ${command.side}'s turn.`);

  const result = dispatch(state, command);
  if (!result.ok) return result;
  return finish(result.state, result.events);
}

function dispatch(state: GameState, command: Command): CommandResult {
  switch (command.type) {
    case 'move':
      return applyMove(state, command);
    case 'face':
      return applyFace(state, command);
    case 'setStance':
      return applySetStance(state, command);
    case 'attack':
      return applyAttack(state, command);
    case 'reload':
      return applyReload(state, command);
    case 'bandage':
      return applyBandage(state, command);
    case 'flee':
      return applyFlee(state, command);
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
    if (current.status !== 'playing') break;
  }
  return { ok: true, state: current, events };
}

/**
 * GDD §4.8: won when no enemy is left standing (downed or fled, Q36), lost when no soldier is.
 * Fled units are no longer in the state, so "left standing" covers both.
 */
export function battleStatus(state: GameState): GameStatus {
  const alive = (side: SideId) =>
    state.unitOrder.some((id) => {
      const u = state.units[id]!;
      return u.side === side && !u.downed;
    });
  if (!alive('player')) return 'lost';
  if (!alive('enemy')) return 'won';
  return 'playing';
}

function finish(state: GameState, events: GameEvent[]): CommandResult {
  const withIntel: GameState = { ...state, intel: updateIntel(state) };
  const status = battleStatus(withIntel);
  if (status === 'playing') return { ok: true, state: withIntel, events };
  return {
    ok: true,
    state: { ...withIntel, status },
    events: [...events, { type: 'battleEnded', status }],
  };
}

function ownUnit(
  state: GameState,
  side: SideId,
  unitId: string,
): { unit: Unit } | { error: CommandResult } {
  const unit = state.units[unitId];
  if (!unit) return { error: reject('unknownUnit', `Unknown unit ${unitId}.`) };
  if (unit.side !== side) return { error: reject('notYourUnit', `${unit.name} is not yours.`) };
  if (unit.downed) return { error: reject('downed', `${unit.name} is down.`) };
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

  // GDD §4.7 [Proposed]: the path is planned with what the moving side knows.
  const known = viewFor(state, command.side);
  const reach = reachableTiles(known, unit);
  const path = pathTo(reach, command.to);
  if (!path || path.length < 2) return reject('unreachable', `${unit.name} can't reach that tile.`);

  // GDD §4.7 (Q27): walk step by step; stop when an opponent comes into view.
  const seenAtStart = new Set(visibleEnemyIds(state, command.side));
  const walked: Coord[] = [path[0]!];
  let interrupt: Extract<GameEvent, { type: 'moveInterrupted' }> | null = null;
  for (let i = 1; i < path.length; i++) {
    const next = path[i]!;
    // A unit the side can't see blocks the tile: stop before it. (Rare: units next to a
    // moving unit are in its sight, so they are normally spotted first.)
    if (unitAt(state, next)) break;
    walked.push(next);
    const probe = withUnit(state, { ...unit, pos: next });
    const spotted = visibleEnemyIds(probe, command.side).filter(
      (id) => !seenAtStart.has(id) && !state.units[id]!.downed,
    );
    if (spotted.length > 0 && i < path.length - 1) {
      interrupt = { type: 'moveInterrupted', unitId: unit.id, spotted };
      break;
    }
  }
  if (walked.length < 2) return reject('unreachable', `${unit.name} can't reach that tile.`);

  const last = walked[walked.length - 1]!;
  const beforeLast = walked[walked.length - 2]!;
  const cost = halfToMp(reach[coordKey(last)]!.half);
  const moved: Unit = {
    ...unit,
    pos: { x: last.x, y: last.y },
    mp: unit.mp - cost,
    facing: facingToward(beforeLast, last, unit.facing),
    freeFacing: true,
  };
  const events: GameEvent[] = [{ type: 'unitMoved', unitId: unit.id, path: walked, cost }];
  if (interrupt) events.push(interrupt);
  return { ok: true, state: withUnit(state, moved), events };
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

/** GDD §4.4: change stance (standing/ducked) for 1 MP. Standing up after an auto-duck is free (C8, Q23). */
function applySetStance(state: GameState, command: SetStanceCommand): CommandResult {
  const found = ownUnit(state, command.side, command.unitId);
  if ('error' in found) return found.error;
  const { unit } = found;
  if (unit.stance === command.stance)
    return reject('noChange', `${unit.name} is already ${unit.stance}.`);
  const cost = command.stance === 'standing' && unit.freeStandUp ? 0 : BALANCE.costs.stanceMp;
  if (cost > unit.mp) return reject('notEnoughMp', `${unit.name} has too few movement points.`);
  const changed: Unit = {
    ...unit,
    stance: command.stance,
    mp: unit.mp - cost,
    freeFacing: false,
    freeStandUp: false,
  };
  return {
    ok: true,
    state: withUnit(state, changed),
    events: [{ type: 'stanceChanged', unitId: unit.id, stance: command.stance, cost }],
  };
}

const BLOCK_REASONS: Record<AttackBlock, [RejectReason, string]> = {
  attackerDowned: ['downed', 'is down'],
  sameSide: ['invalidTarget', "can't attack an ally"],
  targetDowned: ['invalidTarget', "can't attack a downed unit"],
  notEnoughAp: ['notEnoughAp', 'has too few action points'],
  notLoaded: ['notLoaded', 'must reload first'],
  outOfRange: ['outOfRange', "can't reach that far"],
  noLineOfSight: ['noLineOfSight', "can't see the target"],
};

/** combat.md C3: random body part of a snap attack. */
function rollBodyPart(roll: number): BodyPart {
  const { torso, legs } = BALANCE.attack.snapBodyParts;
  if (roll < torso) return 'torso';
  if (roll < torso + legs) return 'legs';
  return 'head';
}

/**
 * combat.md "How an attack resolves": auto-duck (C8) → hit roll (C1, C7) → body part (C3)
 * → critical (C5) → damage and armor (C2, C4) → effects (bleeding, leg wound, downed).
 * The attacker turns to face the target (free).
 */
function applyAttack(state: GameState, command: AttackCommand): CommandResult {
  const found = ownUnit(state, command.side, command.unitId);
  if ('error' in found) return found.error;
  const attacker = found.unit;
  const original = state.units[command.targetId];
  if (!original) return reject('unknownUnit', `Unknown unit ${command.targetId}.`);
  const options = { aimed: command.aimed, bodyPart: command.bodyPart ?? 'torso' };
  if (command.aimed && !['head', 'torso', 'legs'].includes(options.bodyPart))
    return reject('invalidTarget', 'Unknown body part.');
  const block = attackBlock(state, attacker, original, options);
  if (block) {
    const [reason, text] = BLOCK_REASONS[block];
    return reject(reason, `${attacker.name} ${text}.`);
  }

  const events: GameEvent[] = [];
  let target = original;
  if (willAutoDuck(target)) {
    target = {
      ...target,
      stance: 'ducked',
      mp: target.mp - BALANCE.autoDuck.mp,
      autoDuckUsed: true,
    };
    events.push({ type: 'autoDucked', unitId: target.id });
  }

  const rng = new RngCursor(state.rng);
  const chance = sumChance(
    hitChanceTerms(state.map, attacker, target, options, target.stance === 'ducked'),
  );
  const hit = rng.float() * 100 < chance;
  const cost = attackApCost(options);
  const weapon = weaponOf(attacker);
  const updatedAttacker: Unit = {
    ...attacker,
    ap: attacker.ap - cost,
    facing: facingToward(attacker.pos, target.pos, attacker.facing),
    loaded: weapon.reloadAp > 0 ? false : attacker.loaded,
    freeFacing: false,
  };

  let bodyPart: BodyPart | null = null;
  let critical = false;
  let damage = 0;
  if (hit) {
    bodyPart = command.aimed ? options.bodyPart : rollBodyPart(rng.float() * 100);
    critical = rng.float() * 100 < critChance(attacker, target, bodyPart);
    const roll = rng.int(weapon.damage[0], weapon.damage[1]);
    damage = finalDamage(attacker, target, roll, bodyPart, critical);
    const w = BALANCE.wounds;
    const hp = Math.max(0, target.hp - damage);
    const legHit = bodyPart === 'legs';
    target = {
      ...target,
      hp,
      bleeding: Math.min(
        w.maxBleeding,
        target.bleeding + (critical ? w.bleedPerCrit : w.bleedPerHit),
      ),
      legWounds: target.legWounds + (legHit ? 1 : 0),
      mp: legHit ? Math.max(0, target.mp - w.legWoundMp) : target.mp,
    };
  }
  events.push({
    type: 'attacked',
    unitId: attacker.id,
    targetId: target.id,
    weapon: attacker.weapon,
    aimed: command.aimed,
    chance,
    hit,
    bodyPart,
    critical,
    damage,
    cost,
  });
  if (hit && target.hp === 0) {
    target = downUnit(target);
    events.push({ type: 'unitDowned', unitId: target.id });
  }

  const next: GameState = {
    ...state,
    units: { ...state.units, [attacker.id]: updatedAttacker, [target.id]: target },
    rng: rng.state,
  };
  return { ok: true, state: next, events };
}

/** GDD §5.3: a downed unit can't act; its bleeding stops. */
function downUnit(unit: Unit): Unit {
  return { ...unit, hp: 0, downed: true, bleeding: 0, mp: 0, ap: 0, stance: 'ducked' };
}

/** GDD §4.4: reload a crossbow (2 AP). */
function applyReload(state: GameState, command: ReloadCommand): CommandResult {
  const found = ownUnit(state, command.side, command.unitId);
  if ('error' in found) return found.error;
  const { unit } = found;
  const weapon = weaponOf(unit);
  if (weapon.reloadAp === 0 || unit.loaded)
    return reject('noChange', `${unit.name}'s ${weapon.name.toLowerCase()} is ready.`);
  if (unit.ap < weapon.reloadAp)
    return reject('notEnoughAp', `${unit.name} has too few action points.`);
  return {
    ok: true,
    state: withUnit(state, { ...unit, loaded: true, ap: unit.ap - weapon.reloadAp }),
    events: [{ type: 'reloaded', unitId: unit.id, cost: weapon.reloadAp }],
  };
}

/** True for tiles on the map border (GDD §4.8): units can flee from here. */
export function isEdgeTile(state: GameState, c: Coord): boolean {
  const { width, height } = state.map;
  return c.x === 0 || c.y === 0 || c.x === width - 1 || c.y === height - 1;
}

/** GDD §4.8 (Q36): a unit on an edge tile leaves the battle; it is removed from the state. */
function applyFlee(state: GameState, command: FleeCommand): CommandResult {
  const found = ownUnit(state, command.side, command.unitId);
  if ('error' in found) return found.error;
  const { unit } = found;
  if (!isEdgeTile(state, unit.pos))
    return reject('notAtEdge', `${unit.name} must stand at the map edge to leave.`);
  if (unit.mp < BALANCE.retreat.fleeMp)
    return reject('notEnoughMp', `${unit.name} has too few movement points.`);
  const units = { ...state.units };
  delete units[unit.id];
  const forget = (known: GameState['intel']['player']) => {
    const next = { ...known };
    delete next[unit.id];
    return next;
  };
  return {
    ok: true,
    state: {
      ...state,
      units,
      unitOrder: state.unitOrder.filter((id) => id !== unit.id),
      intel: { player: forget(state.intel.player), enemy: forget(state.intel.enemy) },
    },
    events: [{ type: 'unitFled', unitId: unit.id, pos: { ...unit.pos } }],
  };
}

/** GDD §5.5: a bandage stops all bleeding of the unit itself or an adjacent ally. */
function applyBandage(state: GameState, command: BandageCommand): CommandResult {
  const found = ownUnit(state, command.side, command.unitId);
  if ('error' in found) return found.error;
  const medic = found.unit;
  const patient = state.units[command.targetId];
  if (!patient) return reject('unknownUnit', `Unknown unit ${command.targetId}.`);
  if (patient.side !== medic.side || patient.downed)
    return reject('invalidTarget', `${medic.name} can't bandage ${patient.name}.`);
  if (chebyshev(medic.pos, patient.pos) > 1)
    return reject('outOfRange', `${patient.name} is too far away.`);
  if (patient.bleeding === 0) return reject('noChange', `${patient.name} is not bleeding.`);
  if (medic.bandages <= 0) return reject('noChange', `${medic.name} has no bandages left.`);
  const cost = bandageApCost(medic, patient);
  if (medic.ap < cost) return reject('notEnoughAp', `${medic.name} has too few action points.`);

  let units = {
    ...state.units,
    [medic.id]: { ...medic, ap: medic.ap - cost, bandages: medic.bandages - 1 },
  };
  units = { ...units, [patient.id]: { ...units[patient.id]!, bleeding: 0 } };
  return {
    ok: true,
    state: { ...state, units },
    events: [{ type: 'bandaged', unitId: medic.id, targetId: patient.id, cost }],
  };
}

/**
 * GDD §4.2, §4.3.2, §4.6: the other side's turn starts. Its units bleed first
 * (1 HP per wound; bleeding can down), then get fresh budgets.
 */
function applyEndTurn(state: GameState, command: EndTurnCommand): CommandResult {
  const nextSide: SideId = command.side === 'player' ? 'enemy' : 'player';
  const nextNumber = nextSide === 'player' ? state.turn.number + 1 : state.turn.number;
  const units: Record<string, Unit> = {};
  const events: GameEvent[] = [
    { type: 'turnEnded', side: command.side },
    { type: 'turnStarted', side: nextSide, number: nextNumber },
  ];
  for (const id of state.unitOrder) {
    let u = state.units[id]!;
    if (u.side !== nextSide) {
      units[id] = { ...u, freeFacing: false };
      continue;
    }
    if (!u.downed && u.bleeding > 0) {
      const damage = Math.min(u.hp, u.bleeding * BALANCE.wounds.bleedHpPerWound);
      u = { ...u, hp: u.hp - damage };
      events.push({ type: 'bled', unitId: id, damage });
      if (u.hp === 0) {
        u = downUnit(u);
        events.push({ type: 'unitDowned', unitId: id });
      }
    }
    units[id] = refreshBudget(u);
  }
  return {
    ok: true,
    state: { ...state, units, turn: { number: nextNumber, side: nextSide } },
    events,
  };
}
