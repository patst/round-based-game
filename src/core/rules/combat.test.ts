import { describe, expect, it } from 'vitest';
import { makeAttributes, makeMap, makeState, makeUnit } from '../../../tests/helpers';
import {
  attackAngle,
  attackBlock,
  attackHint,
  bandageApCost,
  coverAgainst,
  critChance,
  damageLabel,
  finalDamage,
  hitLabel,
  previewAttack,
} from './combat';

const open = makeMap([
  '..........', //
  '..........',
  '..........',
  '..........',
  '..........',
]);

describe('cover (combat.md C1, M1)', () => {
  const map = makeMap(
    [
      '.....', //
      '..c..',
      '..T#.',
      '.....',
      '.....',
    ].map((r) => r.replace('T', '.')),
  );
  const target = { x: 2, y: 2 };

  it('half cover from a crate on the attacker side', () => {
    expect(coverAgainst(map, target, { x: 2, y: 0 })).toBe('half');
    expect(coverAgainst(map, target, { x: 1, y: 0 })).toBe('half'); // 2 along, 1 sideways
    expect(coverAgainst(map, target, { x: 0, y: 1 })).toBe('none'); // more sideways than along
  });

  it('full cover from a wall on the attacker side', () => {
    expect(coverAgainst(map, target, { x: 4, y: 2 })).toBe('full');
  });

  it('no cover from the open side', () => {
    expect(coverAgainst(map, target, { x: 2, y: 4 })).toBe('none');
    expect(coverAgainst(map, target, { x: 0, y: 3 })).toBe('none');
  });
});

describe('attack angle (combat.md C5)', () => {
  const target = { pos: { x: 5, y: 5 }, facing: 0 as const }; // looks north
  it('front, flank and behind', () => {
    expect(attackAngle(target, { x: 5, y: 2 })).toBe('front');
    expect(attackAngle(target, { x: 7, y: 3 })).toBe('front');
    expect(attackAngle(target, { x: 8, y: 5 })).toBe('flank');
    expect(attackAngle(target, { x: 7, y: 7 })).toBe('behind');
    expect(attackAngle(target, { x: 5, y: 8 })).toBe('behind');
  });
});

describe('hit chance (combat.md C1)', () => {
  const shooter = makeUnit({
    id: 'a',
    pos: { x: 0, y: 2 },
    attributes: makeAttributes({ marksmanship: 60 }),
  });

  it('follows the ranged formula', () => {
    // 30 + 60/2 + 5 (short bow) − 50/10 dodge (target agility 50) = 60; ducked target −10 via auto-duck.
    const target = makeUnit({ id: 't', side: 'enemy', pos: { x: 5, y: 2 }, mp: 0 });
    const state = makeState(open, [shooter, target]);
    const snap = previewAttack(state, shooter, target, { aimed: false });
    expect(snap.hitChance).toBe(60);
    expect(snap.targetWillDuck).toBe(false);
    const aimedHead = previewAttack(state, shooter, target, { aimed: true, bodyPart: 'head' });
    expect(aimedHead.hitChance).toBe(60 + 30 - 25); // aimed +30 (Q22), head −25
    expect(aimedHead.apCost).toBe(3);
  });

  it('includes auto-duck, range and own wounds', () => {
    const target = makeUnit({ id: 't', side: 'enemy', pos: { x: 8, y: 2 }, mp: 2 });
    const hurt = { ...shooter, hp: Math.floor(shooter.maxHp / 2) }; // 2 wound steps
    const state = makeState(open, [hurt, target]);
    const p = previewAttack(state, hurt, target, { aimed: false });
    // 60 − 2 tiles beyond range 6 × 10 (Q29) − ducked 10 − wounds 2×5 = 20
    expect(p.targetWillDuck).toBe(true);
    expect(p.hitChance).toBe(20);
    expect(hitLabel(p.hitChance)).toBe('unlikely');
  });

  it('is clamped to 5–95', () => {
    const ace = makeUnit({
      id: 'a',
      pos: { x: 0, y: 0 },
      attributes: makeAttributes({ marksmanship: 100 }),
    });
    const target = makeUnit({
      id: 't',
      side: 'enemy',
      pos: { x: 1, y: 0 },
      attributes: makeAttributes({ agility: 0 }),
      mp: 0,
    });
    const state = makeState(open, [ace, target]);
    expect(previewAttack(state, ace, target, { aimed: true }).hitChance).toBe(95);
  });

  it('melee uses strength and agility and ignores cover and stance', () => {
    const map = makeMap(['.c.', '...']);
    const fighter = makeUnit({ id: 'a', pos: { x: 0, y: 0 }, weapon: 'sword' });
    const target = makeUnit({ id: 't', side: 'enemy', pos: { x: 1, y: 1 }, stance: 'ducked' });
    const state = makeState(map, [fighter, target]);
    // 40 + 12.5 + 12.5 + 5 − 5 dodge = 65
    const p = previewAttack(state, fighter, target, { aimed: false });
    expect(p.melee).toBe(true);
    expect(p.hitChance).toBe(65);
    expect(p.cover).toBe('none');
  });
});

describe('critical chance (combat.md C5)', () => {
  it('rises with head shots, flank and rear', () => {
    const a = makeUnit({
      id: 'a',
      pos: { x: 5, y: 0 },
      attributes: makeAttributes({ marksmanship: 60 }),
    });
    const facingA = makeUnit({ id: 't', side: 'enemy', pos: { x: 5, y: 5 }, facing: 0 });
    expect(critChance(a, facingA, 'torso')).toBe(8);
    expect(critChance(a, facingA, 'head')).toBe(18);
    expect(critChance(a, { ...facingA, facing: 2 }, 'torso')).toBe(18);
    expect(critChance(a, { ...facingA, facing: 4 }, 'torso')).toBe(28);
  });
});

describe('damage (combat.md C2–C4)', () => {
  const archer = makeUnit({ id: 'a' });
  const target = makeUnit({ id: 't', side: 'enemy', armor: { head: 0, torso: 15, legs: 0 } });

  it('applies body part, critical and armor', () => {
    expect(finalDamage(archer, target, 10, 'torso', false)).toBe(9); // 10 × 0.85 = 8.5 → 9
    expect(finalDamage(archer, target, 10, 'head', false)).toBe(15);
    expect(finalDamage(archer, target, 10, 'legs', false)).toBe(8); // 7.5 → 8
    expect(finalDamage(archer, target, 10, 'head', true)).toBe(23); // 22.5 → 23
  });

  it('armor piercing lowers armor, never below 0 %', () => {
    const mace = makeUnit({
      id: 'm',
      weapon: 'mace',
      attributes: makeAttributes({ strength: 50 }),
    });
    expect(finalDamage(mace, target, 10, 'torso', false)).toBe(10);
  });

  it('strength adds melee damage', () => {
    const strong = makeUnit({
      id: 's',
      weapon: 'sword',
      attributes: makeAttributes({ strength: 75 }),
    });
    expect(
      finalDamage(strong, { ...target, armor: { head: 0, torso: 0, legs: 0 } }, 10, 'torso', false),
    ).toBe(12);
  });

  it('does at least 1 damage', () => {
    const tank = { ...target, armor: { head: 100, torso: 100, legs: 100 } };
    expect(finalDamage(archer, tank, 8, 'torso', false)).toBe(1);
  });

  it('labels damage relative to target HP (C9)', () => {
    expect(damageLabel({ damage: { min: 7, max: 10 }, maxDamage: 20 }, 40)).toBe('moderate');
    expect(damageLabel({ damage: { min: 7, max: 10 }, maxDamage: 20 }, 15)).toBe(
      'may down the target',
    );
    expect(damageLabel({ damage: { min: 3, max: 5 }, maxDamage: 8 }, 40)).toBe('light');
  });

  it('starting soldiers survive about 3–4 short bow hits (C6)', () => {
    const soldier = makeUnit({ id: 's', armor: { head: 0, torso: 15, legs: 0 } });
    const avg =
      (finalDamage(archer, soldier, 8, 'torso', false) +
        finalDamage(archer, soldier, 12, 'torso', false)) /
      2;
    const hits = Math.ceil(soldier.maxHp / avg);
    expect(hits).toBeGreaterThanOrEqual(4);
    expect(hits).toBeLessThanOrEqual(5);
  });
});

describe('attack checks', () => {
  it('blocks out of range, no line of sight, unloaded and low AP', () => {
    const map = makeMap(['.................', '....#............']);
    const a = makeUnit({ id: 'a', pos: { x: 0, y: 1 } });
    const far = makeUnit({ id: 'f', side: 'enemy', pos: { x: 16, y: 0 } });
    const hidden = makeUnit({ id: 'h', side: 'enemy', pos: { x: 6, y: 1 } });
    const state = makeState(map, [a, far, hidden]);
    expect(attackBlock(state, a, far, { aimed: false })).toBe('outOfRange');
    expect(attackBlock(state, a, hidden, { aimed: false })).toBe('noLineOfSight');
    const cb = { ...a, weapon: 'crossbow' as const, loaded: false };
    const near = makeUnit({ id: 'n', side: 'enemy', pos: { x: 2, y: 0 } });
    expect(attackBlock(state, cb, near, { aimed: false })).toBe('notLoaded');
    expect(attackBlock(state, { ...a, ap: 2 }, near, { aimed: true })).toBe('notEnoughAp');
    expect(attackBlock(state, a, { ...near, downed: true }, { aimed: false })).toBe('targetDowned');
    expect(attackBlock(state, a, { ...near, side: 'player' }, { aimed: false })).toBe('sameSide');
    expect(attackBlock(state, a, near, { aimed: false })).toBeNull();
  });

  it('melee only reaches adjacent tiles', () => {
    const a = makeUnit({ id: 'a', pos: { x: 0, y: 0 }, weapon: 'sword' });
    const t = makeUnit({ id: 't', side: 'enemy', pos: { x: 2, y: 0 } });
    const state = makeState(open, [a, t]);
    expect(attackBlock(state, a, t, { aimed: false })).toBe('outOfRange');
    expect(attackBlock(state, a, { ...t, pos: { x: 1, y: 1 } }, { aimed: false })).toBeNull();
  });
});

describe('bandage cost (GDD §5.5)', () => {
  it('2 AP, 1 with Medicine ≥ 50, +1 on yourself', () => {
    const novice = makeUnit({ id: 'n', attributes: makeAttributes({ medicine: 20 }) });
    const medic = makeUnit({ id: 'm', attributes: makeAttributes({ medicine: 55 }) });
    expect(bandageApCost(novice, medic)).toBe(2);
    expect(bandageApCost(medic, novice)).toBe(1);
    expect(bandageApCost(medic, medic)).toBe(2);
    expect(bandageApCost(novice, novice)).toBe(3);
  });
});

describe('attack hint (combat.md C9 panel)', () => {
  const cross = (ap: number, loaded = false) =>
    makeUnit({ id: 'b', weapon: 'crossbow', loaded, ap });
  const blocked = (b: Parameters<typeof attackHint>[1]['blocked']) => ({ blocked: b, apCost: 2 });

  it('explains a missing reload together with the AP left', () => {
    expect(attackHint(cross(0), blocked('notLoaded'))).toBe('noApLeft');
    expect(attackHint(cross(1), blocked('notLoaded'))).toBe('tooFewApToReload');
    expect(attackHint(cross(3), blocked('notLoaded'))).toBe('reloadThenTooFewAp');
    expect(attackHint(cross(4), blocked('notLoaded'))).toBe('notLoaded');
  });

  it('says "no AP left" at 0 AP and passes other reasons through', () => {
    expect(attackHint(cross(0, true), blocked('notEnoughAp'))).toBe('noApLeft');
    expect(attackHint(cross(1, true), blocked('notEnoughAp'))).toBe('notEnoughAp');
    expect(attackHint(cross(4, true), blocked('outOfRange'))).toBe('outOfRange');
    expect(attackHint(cross(4, true), blocked(null))).toBeNull();
  });
});
