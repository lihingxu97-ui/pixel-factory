import { getPorts } from "../core/grid";
import type { Direction } from "../core/types";
import type { BuildingId } from "../data/buildings";
import { DIRS, TILE_SIZE } from "../data/config";
import { ITEMS, type ItemId } from "../data/items";

/**
 * 绘制方向三角形箭头（用于传送带流向与端口指示）
 */
export function drawArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dir: Direction,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(((dir - 1) * Math.PI) / 2);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(size * 0.45, 0);
  ctx.lineTo(-size * 0.28, -size * 0.34);
  ctx.lineTo(-size * 0.28, size * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 绘制物品像素方块与简写标识（支持自定义尺寸与深色物品文字反色）
 */
export function drawItemIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  itemId: ItemId,
  radius: number = 11,
): void {
  const it = ITEMS[itemId];
  if (!it) return;
  const r = radius;
  ctx.fillStyle = it.color;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.strokeStyle = "#0b0d14";
  ctx.lineWidth = r >= 10 ? 2 : 1.5;
  ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.fillRect(cx - r + 2, cy - r + 2, Math.max(4, Math.floor(r * 0.65)), 2.5);
  ctx.fillStyle = it.textColor ?? "#0f172a";
  ctx.font = `bold ${r >= 10 ? 10 : 9}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(it.short[0], cx, cy + 1);
}

/**
 * 绘制建筑的青色 IN 入口与琥珀色 OUT 出口方向箭头
 */
export function drawPortMarkers(
  ctx: CanvasRenderingContext2D,
  type: BuildingId,
  dir: Direction,
  mx: number,
  my: number,
  alpha: number = 1,
): void {
  const ports = getPorts(type, dir, mx, my);
  ctx.save();
  ctx.globalAlpha = alpha;

  // 青色 IN 入口箭头
  for (const p of ports.inputs) {
    if (p.side === undefined) continue;
    const cx = p.x * TILE_SIZE + TILE_SIZE / 2;
    const cy = p.y * TILE_SIZE + TILE_SIZE / 2;
    const d = DIRS[p.side];
    const ex = cx + d.dx * (TILE_SIZE * 0.42);
    const ey = cy + d.dy * (TILE_SIZE * 0.42);
    const inDir = ((p.side + 2) % 4) as Direction;
    drawArrow(ctx, ex, ey, inDir, 13, "#2dd4bf");
  }

  // 琥珀色 OUT 出口箭头
  for (const p of ports.outputs) {
    const cx = p.x * TILE_SIZE + TILE_SIZE / 2;
    const cy = p.y * TILE_SIZE + TILE_SIZE / 2;
    const d = DIRS[p.dir];
    const ex = cx + d.dx * (TILE_SIZE * 0.42);
    const ey = cy + d.dy * (TILE_SIZE * 0.42);
    drawArrow(ctx, ex, ey, p.dir, 13, "#fbbf24");
  }

  ctx.restore();
}
