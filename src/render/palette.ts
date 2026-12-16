/** Placeholder low-poly colours until real CC0 assets arrive (GDD §7). */
export const PALETTE = {
  background: 0x1d2330,
  grassA: 0x5d8a3c,
  grassB: 0x55813a,
  rough: 0x7a6a3a,
  /** Low bushes on rough ground (GDD §6, Q32). */
  bush: 0x5f7a2e,
  wall: 0x8b8d94,
  crate: 0x9a6b3c,
  crateTop: 0xb7854f,
  player: 0x3d7bd9,
  enemy: 0xc8473d,
  head: 0xe8c39e,
  selection: 0xffd84a,
  facing: 0xffffff,
  reachable: 0x4aa3ff,
  path: 0xffd84a,
  target: 0xff9a3c,
  look: 0xb98cff,
  attackable: 0xff4d4d,
  /** Threat preview (GDD §6): lines and badges of enemies that can attack a tile. */
  threat: 0xff3b3b,
  /** Threat preview: the soldier's own targets from a tile. */
  ownTarget: 0x5ad1ff,
  /** Cover shield icon in threat badges. */
  cover: 0xd9c27a,
  downed: 0x6b6f78,
  hpBack: 0x1a1d24,
  hpGood: 0x4cc46a,
  hpMid: 0xe0b43a,
  hpLow: 0xd8483d,
  bleeding: 0xff2a2a,
  projectile: 0xfff1c1,
  /** Brightness of tiles that no soldier sees (fog, GDD §4.7). */
  fogFactor: 0.5,
} as const;
