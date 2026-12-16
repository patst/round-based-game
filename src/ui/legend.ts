import { BALANCE } from '../core';
import { PALETTE } from '../render/palette';

/**
 * GDD §6 "Terrain explained" (Q32): the entries of the "?" legend.
 * Colours come from the renderer's palette and numbers from balance.ts, so the legend stays true.
 */
export interface LegendEntry {
  /** CSS colour of the swatch. */
  color: string;
  /** Swatch shape: a flat tile, a raised block, a line, or a round marker. */
  shape: 'tile' | 'block' | 'line' | 'dot';
  title: string;
  text: string;
}

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

export function legendEntries(): LegendEntry[] {
  const { cover, tileMoveCost } = BALANCE;
  return [
    {
      color: css(PALETTE.grassA),
      shape: 'tile',
      title: 'Grass',
      text: `${tileMoveCost.grass} MP per step.`,
    },
    {
      color: css(PALETTE.rough),
      shape: 'tile',
      title: 'Rough ground (bushes)',
      text: `${tileMoveCost.rough} MP per step. No cover.`,
    },
    {
      color: css(PALETTE.crate),
      shape: 'block',
      title: 'Crate',
      text: `Half cover (−${cover.half} % to be hit) for a unit right next to it. Can't walk there.`,
    },
    {
      color: css(PALETTE.wall),
      shape: 'block',
      title: 'Wall',
      text: `Full cover (−${cover.full} %) right next to it. Blocks sight. Can't walk there.`,
    },
    {
      color: css(PALETTE.reachable),
      shape: 'tile',
      title: 'Blue tiles',
      text: 'Where the selected soldier can move this turn. Tap once to plan, again to move.',
    },
    {
      color: css(PALETTE.attackable),
      shape: 'tile',
      title: 'Red tiles',
      text: 'Enemies the selected soldier can attack now.',
    },
    {
      color: css(PALETTE.threat),
      shape: 'line',
      title: 'Red line and ⚠ badge',
      text: 'This enemy can hit the soldier there next turn. "side"/"back": more critical hits.',
    },
    {
      color: css(PALETTE.ownTarget),
      shape: 'dot',
      title: 'Crosshair badge',
      text: 'The soldier could attack this enemy from the planned tile.',
    },
    {
      color: css(PALETTE.cover),
      shape: 'dot',
      title: 'Shield',
      text: 'Cover against that enemy: outline = half, filled = full.',
    },
    {
      color: css(PALETTE.background),
      shape: 'tile',
      title: 'Darker tiles',
      text: 'Nobody in your squad sees them. Enemies there stay hidden.',
    },
    {
      color: css(PALETTE.look),
      shape: 'dot',
      title: 'Turn',
      text: 'Face a direction. Attacks from the side or behind crit more often. Free right after a move, else 1 MP.',
    },
  ];
}
