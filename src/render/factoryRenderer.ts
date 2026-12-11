import { DIRS, GRID_H, GRID_W, TILE_SIZE } from "../data/config";
import { getBuildingProcessDurationMs } from "../data/recipes";
import { drawGhostPreview } from "./ghostPreview";
import { drawArrow, drawItemIcon, drawPortMarkers } from "./primitives";
import type { RenderViewState } from "./types";

interface MachineVisualMeta {
  readonly bg: string;
  readonly bd: string;
  readonly tx: string;
  readonly label: string;
}

const MACHINE_STYLE_MAP: Partial<Record<string, MachineVisualMeta>> = {
  electric_smelter: { bg: "#3f1907", bd: "#f97316", tx: "#fdba74", label: "熔炼炉" },
  assembler: { bg: "#1e1b4b", bd: "#a78bfa", tx: "#ddd6fe", label: "组装机" },
  warehouse: { bg: "#1f2937", bd: "#94a3b8", tx: "#e2e8f0", label: "仓库+50" },
};

/**
 * 绘制 16×10 工厂棋盘、所有主格建筑、传输物品与幽灵预览
 */
export function drawFactory(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  ts: number,
  view: RenderViewState,
): void {
  const { state, isPaused } = view;
  ctx.clearRect(0, 0, width, height);

  // 棋盘底格
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? "#151926" : "#181c2b";
      ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }
  }

  const flow = isPaused ? 0 : (ts / 120) % 12;

  // 第一遍：绘制所有建筑主体
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      const m = state.grid[y][x];
      if (!m || !m.isMaster) continue;

      const px = m.mx * TILE_SIZE;
      const py = m.my * TILE_SIZE;
      const pw = m.w * TILE_SIZE;
      const ph = m.h * TILE_SIZE;
      const cx = px + pw / 2;
      const cy = py + ph / 2;
      const pad = 3;

      if (m.type === "conveyor") {
        ctx.fillStyle = "#252b40";
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        const d = DIRS[m.dir];
        const off = (flow - 6) * 0.9;
        drawArrow(ctx, cx + d.dx * off, cy + d.dy * off, m.dir, 16, "#64748b");
        if (m.item) drawItemIcon(ctx, cx, cy, m.item);
      } else if (m.type === "splitter") {
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        drawArrow(ctx, cx, cy, m.dir, 15, "#38bdf8");
        if (m.item) drawItemIcon(ctx, cx, cy, m.item);
      } else if (m.type === "iron_input" || m.type === "copper_input") {
        const isCu = m.type === "copper_input";
        ctx.fillStyle = isCu ? "#431407" : "#172554";
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.strokeStyle = isCu ? "#fb923c" : "#38bdf8";
        ctx.lineWidth = 2;
        ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        drawItemIcon(ctx, cx, cy, isCu ? "copper_ore" : "iron_ore");
        drawPortMarkers(ctx, m.type, m.dir, m.mx, m.my);
      } else if (m.type === "output") {
        const blink = m.blocked && Math.floor(ts / 350) % 2 === 0;
        ctx.fillStyle = m.blocked ? (blink ? "#7f1d1d" : "#450a0a") : "#113a38";
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.strokeStyle = m.blocked ? "#f43f5e" : "#2dd4bf";
        ctx.lineWidth = 2;
        ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.fillStyle = m.blocked ? "#fda4af" : "#5eead4";
        ctx.font = "bold 14px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(m.blocked ? "满" : "库", cx, cy);
      } else if (
        m.type === "electric_smelter" ||
        m.type === "assembler" ||
        m.type === "warehouse"
      ) {
        const style = MACHINE_STYLE_MAP[m.type]!;
        const maxMs = getBuildingProcessDurationMs(m.type);
        ctx.fillStyle = style.bg;
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.strokeStyle = style.bd;
        ctx.lineWidth = 2;
        ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);

        ctx.fillStyle = style.tx;
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(style.label, cx, cy - 3);

        if (maxMs > 0 && m.timer > 0) {
          const pct = Math.min(1, m.timer / maxMs);
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(px + 8, py + ph - 10, pw - 16, 4);
          ctx.fillStyle = style.bd;
          ctx.fillRect(px + 8, py + ph - 10, (pw - 16) * pct, 4);
        }
        drawPortMarkers(ctx, m.type, m.dir, m.mx, m.my);
      } else if (m.type === "precision_workshop") {
        ctx.fillStyle = "#2e1065";
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);

        ctx.fillStyle = "#fde68a";
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("精密工坊", cx, cy - 16);

        // 双料槽指示（齿轮 + 铜线）
        const gCnt = m.buf.gear || 0;
        const wCnt = m.buf.copper_wire || 0;
        ctx.fillStyle = gCnt > 0 ? "#0284c7" : "#1e293b";
        ctx.fillRect(px + 10, cy - 2, 30, 18);
        ctx.fillStyle = "#e0f2fe";
        ctx.font = "bold 10px monospace";
        ctx.fillText(`齿:${gCnt}`, px + 25, cy + 7);

        ctx.fillStyle = wCnt > 0 ? "#ca8a04" : "#1e293b";
        ctx.fillRect(px + 46, cy - 2, 30, 18);
        ctx.fillStyle = "#fef9c3";
        ctx.fillText(`线:${wCnt}`, px + 61, cy + 7);

        // 加工进度条
        const maxMs = getBuildingProcessDurationMs("precision_workshop");
        const pct = maxMs > 0 ? Math.min(1, m.timer / maxMs) : 0;
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(px + 10, py + ph - 12, pw - 20, 5);
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(px + 10, py + ph - 12, (pw - 20) * pct, 5);

        drawPortMarkers(ctx, m.type, m.dir, m.mx, m.my);
      }
    }
  }

  // 第二遍：幽灵预览（Ghost Preview）
  drawGhostPreview(ctx, view);
}
