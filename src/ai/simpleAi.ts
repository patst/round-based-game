import {
  applyCommand,
  chebyshev,
  coordKey,
  facingToward,
  halfToMp,
  reachableTiles,
  type Command,
  type GameState,
  type SideId,
  type Unit,
} from '../core';

/**
 * M0 enemy AI: each enemy walks towards the nearest player soldier and stops next to it,
 * then looks at it. There are no attacks in M0.
 *
 * The AI only produces Commands — the same ones the player uses (GDD §4.9, ADR-0003).
 * It is deterministic: ties are broken by tile order, not by randomness.
 * Later this becomes a utility-based AI (GDD §4.9).
 */
export function planTurn(state: GameState, side: SideId = 'enemy'): Command[] {
  const commands: Command[] = [];
  let current = state;

  for (const id of current.unitOrder) {
    const unit = current.units[id];
    if (!unit || unit.side !== side) continue;
    const target = nearestOpponent(current, unit);
    if (!target) continue;

    const move = bestMoveToward(current, unit, target);
    if (move) {
      const result = applyCommand(current, move);
      if (result.ok) {
        commands.push(move);
        current = result.state;
      }
    }

    const moved = current.units[id]!;
    const facing = facingToward(moved.pos, target.pos, moved.facing);
    if (facing !== moved.facing && moved.freeFacing) {
      const face: Command = { type: 'face', side, unitId: id, facing };
      const result = applyCommand(current, face);
      if (result.ok) {
        commands.push(face);
        current = result.state;
      }
    }
  }

  commands.push({ type: 'endTurn', side });
  return commands;
}

function nearestOpponent(state: GameState, unit: Unit): Unit | undefined {
  let best: Unit | undefined;
  let bestDistance = Infinity;
  for (const id of state.unitOrder) {
    const other = state.units[id];
    if (!other || other.side === unit.side) continue;
    const d = chebyshev(unit.pos, other.pos);
    if (d < bestDistance) {
      best = other;
      bestDistance = d;
    }
  }
  return best;
}

function bestMoveToward(state: GameState, unit: Unit, target: Unit): Command | null {
  if (chebyshev(unit.pos, target.pos) <= 1) return null;
  const reach = reachableTiles(state, unit);
  let bestKey: string | null = null;
  let bestScore = Infinity;
  for (const key of Object.keys(reach).sort()) {
    const node = reach[key]!;
    // Distance to target dominates; spend fewer MP when equal.
    const score = chebyshev(node.pos, target.pos) * 100 + halfToMp(node.half);
    if (score < bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }
  if (bestKey === null || bestKey === coordKey(unit.pos)) return null;
  const to = reach[bestKey]!.pos;
  return { type: 'move', side: unit.side, unitId: unit.id, to };
}
