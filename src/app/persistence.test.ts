import { describe, expect, it } from 'vitest';
import { SAVE_KEY, saveKeyFor } from './persistence';

describe('saveKeyFor', () => {
  it('uses the plain key for the main game and local paths', () => {
    expect(saveKeyFor('/')).toBe(SAVE_KEY);
    expect(saveKeyFor('/round-based-game/')).toBe(SAVE_KEY);
    expect(saveKeyFor('/round-based-game/index.html')).toBe(SAVE_KEY);
  });

  it('gives each PR preview its own key', () => {
    expect(saveKeyFor('/round-based-game/pr-preview/pr-7/')).toBe(`${SAVE_KEY}.pr-7`);
    expect(saveKeyFor('/round-based-game/pr-preview/pr-12/index.html')).toBe(`${SAVE_KEY}.pr-12`);
  });
});
