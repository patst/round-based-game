/**
 * Public API of the rules core. Other layers import from 'core' only through this file.
 * Everything here is pure TypeScript with no DOM or engine dependency (ADR-0003).
 */
export * from './types';
export * from './balance';
export * from './rng';
export * from './grid';
export * from './commands';
export * from './rules/budget';
export * from './rules/pathfinding';
export * from './rules/visibility';
export * from './rules/combat';
export * from './rules/threat';
export * from './scenario';
export * from './serialization';
