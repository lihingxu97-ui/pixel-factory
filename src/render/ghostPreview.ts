import { canPlace, getFootprint, getMasterAt } from "../core/grid";
import { isBuildingUnlocked } from "../core/research";
import { BUILDINGS } from "../data/buildings";
import { TILE_SIZE } from "../data/config";
import { drawPortMarkers } from "./primitives";
import type { RenderViewState } from "./types";

/**
 * 绘制悬停幽灵预览（建造可放/未解锁/不可放高亮框 + 端口箭头，或拆除整座建筑红框）
 */
export function drawGhostPreview(ctx: CanvasRenderingContext2D, view: RenderViewState): void {
  const { hoverCell, selectedTool, currentDir, state } = view;
  if (!hoverCell || !selectedTool) return;

  const { x, y } = hoverCell;
  if (selectedTool === "demolish") {
    const m = getMasterAt(state.grid, x, y);
    const rx = m ? m.mx * TILE_SIZE : x * TILE_SIZE;
    const ry = m ? m.my * TILE_SIZE : y * TILE_SIZE;
    const rw = m ? m.w * TILE_SIZE : TILE_SIZE;
    const rh = m ? m.h * TILE_SIZE : TILE_SIZE;
    ctx.fillStyle = "rgba(168, 59, 59, 0.38)";
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = "#C94A4A";
    ctx.lineWidth = 2.2;
    ctx.strokeRect(rx + 1, ry + 1, rw - 2, rh - 2);
    return;
  }

  const building = BUILDINGS[selectedTool];
  if (!building) return;

  const { w, h } = getFootprint(selectedTool, currentDir);
  const unlocked = isBuildingUnlocked(state, selectedTool);
  const ok =
    unlocked && canPlace(state.grid, selectedTool, x, y, currentDir) && state.gold >= building.cost;
  ctx.fillStyle = ok ? "rgba(200, 155, 84, 0.30)" : "rgba(168, 59, 59, 0.38)";
  ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, w * TILE_SIZE, h * TILE_SIZE);
  ctx.strokeStyle = ok ? "#E3BE78" : "#C94A4A";
  ctx.lineWidth = 2.2;
  ctx.strokeRect(x * TILE_SIZE + 1, y * TILE_SIZE + 1, w * TILE_SIZE - 2, h * TILE_SIZE - 2);
  if (ok) {
    ctx.strokeStyle = "rgba(255, 244, 214, 0.55)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x * TILE_SIZE + 3.5, y * TILE_SIZE + 3.5, w * TILE_SIZE - 7, h * TILE_SIZE - 7);
  }
  drawPortMarkers(ctx, selectedTool, currentDir, x, y, 0.95);
}
