import * as THREE from 'three';
import { hitLabel, type Coord, type TargetPreview, type Threat } from '../core';
import { PALETTE } from './palette';

/**
 * Threat preview (GDD §6, Q24–Q26): red lines from enemies that can attack a tile, and badges
 * over those enemies with the hit-chance label. Own targets get a crosshair row in the badge.
 * A threat from the side or back gets an extra "side"/"back" tag (Q33: more criticals).
 * Read-only: built from data the controller computed with the core's `threatsAt`/`targetsFrom`.
 */
export interface ThreatOverlay {
  /** The tile the soldier stands on, or the move destination. */
  to: Coord;
  threats: Threat[];
  targets: TargetPreview[];
}

type Row =
  | { kind: 'threat'; chance: number | null; cover: Threat['cover']; angle: Threat['angle'] }
  | { kind: 'target'; chance: number };

const LINE_Y = 0.07;
const LINE_WIDTH = 0.08;
const DASH = 0.22;
const GAP = 0.16;
const BADGE_Y = 1.6;
const ROW_PX = { width: 232, height: 44 };
const ROW_WORLD = { width: 2.1, height: 0.4 };
/** Extra badge width for the side/back tag, in canvas pixels. */
const ANGLE_TAG_PX = 58;
const ANGLE_TAG: Record<Threat['angle'], string | null> = {
  front: null,
  flank: 'side',
  behind: 'back',
};

export class ThreatLayer {
  readonly group = new THREE.Group();
  private readonly segment = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly seenMaterial = lineMaterial(0.9);
  private readonly rememberedMaterial = lineMaterial(0.6);
  private textures: THREE.Texture[] = [];

  constructor() {
    this.group.name = 'threats';
  }

  set(overlay: ThreatOverlay | null): void {
    this.clear();
    if (!overlay) return;
    const rows = new Map<string, { pos: Coord; rows: Row[] }>();
    const rowsFor = (id: string, pos: Coord) => {
      let entry = rows.get(id);
      if (!entry) rows.set(id, (entry = { pos, rows: [] }));
      return entry.rows;
    };
    for (const t of overlay.threats) {
      this.addLine(t.from, overlay.to, !t.seen);
      rowsFor(t.enemyId, t.from).push({
        kind: 'threat',
        chance: t.chance,
        cover: t.cover,
        angle: t.angle,
      });
    }
    for (const t of overlay.targets) {
      rowsFor(t.enemyId, t.pos).push({ kind: 'target', chance: t.chance });
    }
    for (const { pos, rows: list } of rows.values()) this.addBadge(pos, list);
  }

  private clear(): void {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      if (child instanceof THREE.Sprite) child.material.dispose();
    }
    for (const t of this.textures) t.dispose();
    this.textures = [];
  }

  /** A flat strip on the ground; dashed for remembered enemies. Drawn on top of everything. */
  private addLine(from: Coord, to: Coord, dashed: boolean): void {
    const dx = to.x - from.x;
    const dz = to.y - from.y;
    const length = Math.hypot(dx, dz);
    if (length === 0) return;
    const angle = Math.atan2(dx, dz);
    const material = dashed ? this.rememberedMaterial : this.seenMaterial;
    const pieces: [number, number][] = [];
    if (dashed) {
      for (let s = 0; s < length; s += DASH + GAP) pieces.push([s, Math.min(s + DASH, length)]);
    } else {
      pieces.push([0, length]);
    }
    for (const [a, b] of pieces) {
      const mesh = new THREE.Mesh(this.segment, material);
      const mid = (a + b) / 2 / length;
      mesh.position.set(from.x + dx * mid, LINE_Y, from.y + dz * mid);
      mesh.rotation.y = angle;
      mesh.scale.set(LINE_WIDTH, 1, b - a);
      mesh.renderOrder = 5;
      this.group.add(mesh);
    }
  }

  private addBadge(pos: Coord, rows: Row[]): void {
    const tagged = rows.some((r) => r.kind === 'threat' && ANGLE_TAG[r.angle] !== null);
    const width = ROW_PX.width + (tagged ? ANGLE_TAG_PX : 0);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = ROW_PX.height * rows.length;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    rows.forEach((row, i) => drawRow(ctx, row, i * ROW_PX.height, width));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(texture);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true }),
    );
    const h = ROW_WORLD.height * rows.length;
    sprite.scale.set((ROW_WORLD.width * width) / ROW_PX.width, h, 1);
    sprite.position.set(pos.x, BADGE_Y + h / 2, pos.y);
    sprite.renderOrder = 11;
    this.group.add(sprite);
  }
}

function lineMaterial(opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: PALETTE.threat,
    transparent: true,
    opacity,
    depthTest: false,
    side: THREE.DoubleSide,
  });
}

function drawRow(ctx: CanvasRenderingContext2D, row: Row, top: number, width: number): void {
  const { height } = ROW_PX;
  const pad = 3;
  const color = row.kind === 'threat' ? PALETTE.threat : PALETTE.ownTarget;
  ctx.fillStyle = 'rgba(20, 24, 32, 0.88)';
  roundRect(ctx, 0, top + pad, width, height - pad * 2, 8);
  ctx.fill();
  ctx.strokeStyle = hex(color);
  ctx.lineWidth = 3;
  ctx.stroke();

  const cx = 22;
  const cy = top + height / 2;
  if (row.kind === 'threat') drawWarning(ctx, cx, cy, color);
  else drawCrosshair(ctx, cx, cy, color);

  // Text and gauge keep the standard width; a side/back tag goes into the extra space.
  const textWidth = ROW_PX.width - 84;
  const label = row.chance === null ? 'unknown' : hitLabel(row.chance);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 42, cy - 4, textWidth);

  // Gauge (combat.md C9): fill = chance.
  if (row.chance !== null) {
    ctx.fillStyle = '#2a2f3a';
    ctx.fillRect(42, cy + 10, textWidth, 5);
    ctx.fillStyle = hex(color);
    ctx.fillRect(42, cy + 10, (textWidth * row.chance) / 100, 5);
  }
  const tag = row.kind === 'threat' ? ANGLE_TAG[row.angle] : null;
  if (tag) drawTag(ctx, tag, 42 + textWidth + 8, cy, color);
  if (row.kind === 'threat' && row.cover !== 'none') drawShield(ctx, width - 24, cy, row.cover);
}

/** Q33: a small filled pill ("side"/"back") for attacks that crit more often. */
function drawTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  cy: number,
  color: number,
) {
  const w = ANGLE_TAG_PX - 8;
  ctx.fillStyle = hex(color);
  roundRect(ctx, x, cy - 12, w, 24, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, cy + 1, w - 6);
  ctx.textAlign = 'left';
}

function drawWarning(ctx: CanvasRenderingContext2D, x: number, y: number, color: number): void {
  ctx.fillStyle = hex(color);
  ctx.beginPath();
  ctx.moveTo(x, y - 12);
  ctx.lineTo(x + 12, y + 10);
  ctx.lineTo(x - 12, y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#141820';
  ctx.fillRect(x - 1.5, y - 4, 3, 8);
  ctx.fillRect(x - 1.5, y + 5, 3, 3);
}

function drawCrosshair(ctx: CanvasRenderingContext2D, x: number, y: number, color: number): void {
  ctx.strokeStyle = hex(color);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.moveTo(x - 14, y);
  ctx.lineTo(x + 14, y);
  ctx.moveTo(x, y - 14);
  ctx.lineTo(x, y + 14);
  ctx.stroke();
}

/** Half cover: outlined shield; full cover: filled shield. */
function drawShield(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cover: 'half' | 'full',
): void {
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 11);
  ctx.lineTo(x + 10, y - 11);
  ctx.lineTo(x + 10, y);
  ctx.quadraticCurveTo(x + 10, y + 9, x, y + 13);
  ctx.quadraticCurveTo(x - 10, y + 9, x - 10, y);
  ctx.closePath();
  ctx.strokeStyle = hex(PALETTE.cover);
  ctx.lineWidth = 3;
  ctx.stroke();
  if (cover === 'full') {
    ctx.fillStyle = hex(PALETTE.cover);
    ctx.fill();
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hex(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`;
}
