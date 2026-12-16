import {
  applyCommand,
  BALANCE,
  bandageApCost,
  chebyshev,
  coordKey,
  coverAgainst,
  facingToward,
  halfToMp,
  isEdgeTile,
  previewAttack,
  reachableTiles,
  tileAt,
  visibleEnemyIds,
  weaponOf,
  type AttackOptions,
  type Command,
  type Coord,
  type GameState,
  type SideId,
  type Unit,
} from '../core';

/**
 * M1 enemy AI: a small, fair utility AI (GDD §4.9, docs/milestones/M1-vertical-slice.md).
 *
 * - Fair: it only uses what its side sees now or saw before (state.intel), never hidden positions.
 * - It produces the same Commands as the player (ADR-0003) and plans against the real rules:
 *   every command is applied to a copy of the state before the next one is chosen.
 * - Deterministic: ties are broken by tile key order, never by randomness.
 * - Roles (GDD §4.9, Q35): brutes (melee) charge, flank and pick on the weakest soldier;
 *   archers (ranged) keep their distance; badly hurt units retreat and flee at a map edge.
 */

/** Tunable weights of the tile score. Not gameplay rules, so they live here, not in balance.ts. */
const WEIGHTS = {
  canAttack: 100,
  expectedDamage: 5,
  cover: { none: 0, half: 8, full: 14 },
  /** Per MP of walking distance to the nearest known enemy (walls count, so no dead ends). */
  distance: 3,
  mp: 0.5,
  /** Brutes: extra for flank/rear tiles (combat.md C5, Q35). */
  angle: { front: 0, flank: 12, behind: 24 },
  /** Brutes pick on the weakest soldier: per share of max HP the target has lost (Q35). */
  weakTarget: 30,
  /** Same preference when choosing whom to attack, in expected-damage units. */
  weakAttack: 6,
  /** Archers: penalty per tile closer than `keepDistance` to a known soldier (Q35). */
  tooClose: 30,
  keepDistance: 3,
  /** Retreat: per MP of walking distance to the exit tile (Q35). */
  exit: 6,
  /** Retreat: a tile from which the unit can flee this turn. */
  fleeNow: 1000,
  /** Retreat: choosing the exit, per tile of distance to the nearest known enemy. */
  exitAwayFromEnemy: 0.5,
} as const;

export type Role = 'brute' | 'archer';

/** GDD §4.9 [Proposed]: the role follows the weapon. */
export function roleOf(unit: Pick<Unit, 'weapon'>): Role {
  return weaponOf(unit).melee ? 'brute' : 'archer';
}

/** GDD §4.9 (Q35) [Proposed]: badly hurt units retreat, unless they hold their ground. */
export function isRetreating(unit: Unit): boolean {
  return !unit.holdsGround && unit.hp <= unit.maxHp * BALANCE.retreat.hpFraction;
}

interface KnownEnemy {
  id: string;
  pos: Coord;
  /** True if the side sees this unit right now (it can be attacked). */
  visible: boolean;
}

export function planTurn(state: GameState, side: SideId = 'enemy'): Command[] {
  const commands: Command[] = [];
  let current = state;
  const run = (command: Command): boolean => {
    const result = applyCommand(current, command);
    if (!result.ok) return false;
    commands.push(command);
    current = result.state;
    return true;
  };

  for (const id of state.unitOrder) {
    if (current.status !== 'playing') break;
    const start = current.units[id];
    if (!start || start.side !== side || start.downed) continue;

    // 1. Treat own bleeding when it matters (GDD §5.5).
    if (
      start.bleeding > 0 &&
      start.bandages > 0 &&
      (start.bleeding >= 2 || start.hp < start.maxHp / 2) &&
      start.ap >= bandageApCost(start, start)
    ) {
      run({ type: 'bandage', side, unitId: id, targetId: id });
    }

    // 2. Stand up after an auto-duck while it is free (combat.md C8, Q23): moving ducked costs double.
    if (start.stance === 'ducked' && start.freeStandUp) {
      run({ type: 'setStance', side, unitId: id, stance: 'standing' });
    }

    // Reload first, so the unit can shoot this turn.
    reloadIfNeeded(current, id, run);

    // 3. Badly hurt: fall back to a map edge and flee there (GDD §4.9, Q35, Q36).
    const fleeIfAtEdge = () => {
      const u = current.units[id];
      return !!u && isEdgeTile(current, u.pos) && run({ type: 'flee', side, unitId: id });
    };
    if (isRetreating(current.units[id]!)) {
      if (fleeIfAtEdge()) continue;
      for (let moves = 0; moves < 2; moves++) {
        const unit = current.units[id]!;
        const to = bestRetreatTile(current, unit, knownEnemies(current, side));
        if (!to || !run({ type: 'move', side, unitId: id, to })) break;
        const after = current.units[id]!.pos;
        if (after.x === to.x && after.y === to.y) break;
      }
      if (fleeIfAtEdge()) continue;
      // Still shoots back when it can (but doesn't turn to face anyone).
      attackWhileAp(() => current, id, run);
      continue;
    }

    // 4. Guard until an enemy is known.
    const known = knownEnemies(current, side);
    if (known.length === 0) continue;

    // 5. Move to the best tile.
    // An interrupted move (GDD §4.7, Q27) stops early: think again with what the unit now sees.
    for (let moves = 0; moves < 2; moves++) {
      const unit = current.units[id]!;
      const to = bestTile(current, unit, knownEnemies(current, side));
      if (!to || !run({ type: 'move', side, unitId: id, to })) break;
      const after = current.units[id]!.pos;
      if (after.x === to.x && after.y === to.y) break;
    }

    // 6. Attack while AP last.
    attackWhileAp(() => current, id, run);

    // 7. Look at the closest known enemy (free right after a move).
    const after = current.units[id];
    if (!after) continue;
    const closest = closestKnown(after, knownEnemies(current, side));
    if (closest && after.freeFacing) {
      const facing = facingToward(after.pos, closest.pos, after.facing);
      if (facing !== after.facing) run({ type: 'face', side, unitId: id, facing });
    }
  }

  if (current.status === 'playing') commands.push({ type: 'endTurn', side });
  return commands;
}

function attackWhileAp(current: () => GameState, id: string, run: (c: Command) => boolean): void {
  for (let i = 0; i < 4 && current().status === 'playing'; i++) {
    const unit = current().units[id];
    const attack = unit ? bestAttack(current(), unit) : null;
    if (!attack || !run(attack)) break;
  }
  if (current().status === 'playing' && current().units[id]) reloadIfNeeded(current(), id, run);
}

function reloadIfNeeded(state: GameState, id: string, run: (c: Command) => boolean): void {
  const unit = state.units[id]!;
  const weapon = weaponOf(unit);
  if (weapon.reloadAp > 0 && !unit.loaded && unit.ap >= weapon.reloadAp) {
    run({ type: 'reload', side: unit.side, unitId: id });
  }
}

/** Enemies the side sees now plus last known positions (GDD §4.7). */
export function knownEnemies(state: GameState, side: SideId): KnownEnemy[] {
  const visible = new Set(visibleEnemyIds(state, side));
  const result: KnownEnemy[] = [];
  for (const id of state.unitOrder) {
    const u = state.units[id]!;
    if (u.side === side) continue;
    if (visible.has(id)) {
      if (!u.downed) result.push({ id, pos: u.pos, visible: true });
    } else {
      const last = state.intel[side][id];
      if (last && !u.downed) result.push({ id, pos: last, visible: false });
    }
  }
  return result;
}

function closestKnown(unit: Unit, known: KnownEnemy[]): KnownEnemy | undefined {
  let best: KnownEnemy | undefined;
  for (const k of known) {
    if (!best || chebyshev(unit.pos, k.pos) < chebyshev(unit.pos, best.pos)) best = k;
  }
  return best;
}

function expectedDamage(state: GameState, attacker: Unit, target: Unit, options: AttackOptions) {
  const p = previewAttack(state, attacker, target, options);
  if (p.blocked) return null;
  return { value: (p.hitChance / 100) * ((p.damage.min + p.damage.max) / 2), preview: p };
}

/** The attack option for the AP left: 3 AP → aimed (torso), otherwise snap (GDD §4.4). */
function optionsFor(unit: Unit): AttackOptions {
  return unit.ap === 3 ? { aimed: true, bodyPart: 'torso' } : { aimed: false };
}

function bestAttack(state: GameState, unit: Unit): Command | null {
  const options = optionsFor(unit);
  let best: { id: string; value: number } | null = null;
  const brute = roleOf(unit) === 'brute';
  for (const id of visibleEnemyIds(state, unit.side)) {
    const target = state.units[id]!;
    const e = expectedDamage(state, unit, target, options);
    if (!e) continue;
    const value = e.value + (brute ? lostShare(target) * WEIGHTS.weakAttack : 0);
    if (!best || value > best.value) best = { id, value };
  }
  if (!best) return null;
  return { type: 'attack', side: unit.side, unitId: unit.id, targetId: best.id, ...options };
}

/** Scores every reachable tile; returns the best one, or null to stay. */
function bestTile(state: GameState, unit: Unit, known: KnownEnemy[]): Coord | null {
  const reach = reachableTiles(state, unit);
  const weapon = weaponOf(unit);
  const melee = weapon.melee;
  // Plan the attack with the AP left after moving (reload needs are handled before).
  const options: AttackOptions = { aimed: false };
  let bestKey = coordKey(unit.pos);
  let bestScore = -Infinity;
  const walk = known.map((k) => walkingDistances(state, unit, k.pos));

  for (const key of Object.keys(reach).sort()) {
    const node = reach[key]!;
    const moved: Unit = { ...unit, pos: node.pos };
    const there: GameState = { ...state, units: { ...state.units, [unit.id]: moved } };
    let attackScore = 0;
    for (const k of known) {
      if (!k.visible) continue;
      const target = state.units[k.id]!;
      const e = expectedDamage(there, moved, target, options);
      if (!e) continue;
      // Brutes flank and pick on the weakest (Q35).
      const angle = melee ? WEIGHTS.angle[e.preview.angle] : 0;
      const weak = melee ? lostShare(target) * WEIGHTS.weakTarget : 0;
      attackScore = Math.max(
        attackScore,
        WEIGHTS.canAttack + e.value * WEIGHTS.expectedDamage + angle + weak,
      );
    }
    let cover = 0;
    if (!melee) {
      for (const k of known) cover += WEIGHTS.cover[coverAgainst(state.map, node.pos, k.pos)];
      cover /= known.length;
    }
    const nearest = Math.min(...walk.map((w) => walkingDistance(w, node.pos)));
    const approach = attackScore > 0 ? 0 : -nearest * WEIGHTS.distance;
    // Archers keep their distance from soldiers (Q35).
    let tooClose = 0;
    if (!melee) {
      for (const k of known) {
        const d = chebyshev(node.pos, k.pos);
        if (d < WEIGHTS.keepDistance) tooClose += (WEIGHTS.keepDistance - d) * WEIGHTS.tooClose;
      }
    }
    const score = attackScore + cover + approach - tooClose - halfToMp(node.half) * WEIGHTS.mp;
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }
  if (bestKey === coordKey(unit.pos)) return null;
  return reach[bestKey]!.pos;
}

/** Fallback for tiles no path reaches: far, but still ordered by straight distance. */
const UNREACHABLE_MP = 1000;

interface WalkField {
  reach: ReturnType<typeof reachableTiles>;
  from: Coord;
}

/**
 * Walking distances (MP) from a known enemy position to every tile, ignoring units.
 * Straight-line distance led into dead ends behind walls on bigger maps (Q30).
 */
function walkingDistances(state: GameState, unit: Unit, from: Coord): WalkField {
  const empty: GameState = { ...state, units: {}, unitOrder: [] };
  const probe: Unit = { ...unit, pos: from, stance: 'standing' };
  return { reach: reachableTiles(empty, probe, UNREACHABLE_MP), from };
}

function walkingDistance(field: WalkField, to: Coord): number {
  const node = field.reach[coordKey(to)];
  return node ? halfToMp(node.half) : UNREACHABLE_MP + chebyshev(field.from, to);
}

/** Share of max HP a unit has lost (0 = unhurt, 1 = at 0 HP). */
function lostShare(unit: Unit): number {
  return unit.maxHp > 0 ? 1 - unit.hp / unit.maxHp : 0;
}

/**
 * Retreat (GDD §4.9, Q35): the edge tile to head for. Close to the unit and away from known
 * enemies; walls and units are ignored here, the walking-distance field handles walls.
 */
function exitTile(state: GameState, unit: Unit, known: KnownEnemy[]): Coord | null {
  const { width, height } = state.map;
  let best: { c: Coord; score: number } | null = null;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = { x, y };
      if (!isEdgeTile(state, c)) continue;
      const kind = tileAt(state.map, c)?.kind;
      if (!kind || BALANCE.tileMoveCost[kind] === null) continue;
      const away = known.length ? Math.min(...known.map((k) => chebyshev(c, k.pos))) : 0;
      const score = chebyshev(unit.pos, c) - away * WEIGHTS.exitAwayFromEnemy;
      if (!best || score < best.score) best = { c, score };
    }
  }
  return best?.c ?? null;
}

/** Retreat (GDD §4.9, Q35): the reachable tile closest to the exit, preferring cover. */
function bestRetreatTile(state: GameState, unit: Unit, known: KnownEnemy[]): Coord | null {
  const exit = exitTile(state, unit, known);
  if (!exit) return null;
  const field = walkingDistances(state, unit, exit);
  const reach = reachableTiles(state, unit);
  let bestKey = coordKey(unit.pos);
  let bestScore = -Infinity;
  for (const key of Object.keys(reach).sort()) {
    const node = reach[key]!;
    let cover = 0;
    for (const k of known) cover += WEIGHTS.cover[coverAgainst(state.map, node.pos, k.pos)];
    if (known.length) cover /= known.length;
    const mpLeft = unit.mp - halfToMp(node.half);
    const fleeNow =
      isEdgeTile(state, node.pos) && mpLeft >= BALANCE.retreat.fleeMp ? WEIGHTS.fleeNow : 0;
    const score =
      fleeNow +
      cover -
      walkingDistance(field, node.pos) * WEIGHTS.exit -
      halfToMp(node.half) * WEIGHTS.mp;
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }
  if (bestKey === coordKey(unit.pos)) return null;
  return reach[bestKey]!.pos;
}
