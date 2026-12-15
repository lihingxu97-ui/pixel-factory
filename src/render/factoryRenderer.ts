import type { MasterCell } from "../core/types";
import { getBeltMs } from "../core/warehouse";
import { BUILDINGS } from "../data/buildings";
import { DIRS, GRID_H, GRID_W, MANUAL_FURNACE_CONFIG, TILE_SIZE } from "../data/config";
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
};

/**
 * 绘制 1×1 立体十字交叉传送带（下层垂直通道 + 上层高架水平桥面）
 */
function drawCrossConveyor(
  ctx: CanvasRenderingContext2D,
  m: MasterCell,
  px: number,
  py: number,
  beltMs: number,
  flow: number,
): void {
  const cx = px + TILE_SIZE / 2;
  const cy = py + TILE_SIZE / 2;

  // 底层暖深木凹槽
  ctx.fillStyle = "#221B17";
  ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);

  // 1. 下层垂直通道（上下贯穿）
  const vX = px + 13;
  const vW = 18;
  ctx.fillStyle = "#332B25";
  ctx.fillRect(vX, py + 2, vW, TILE_SIZE - 4);
  ctx.fillStyle = "#7D6C5D";
  ctx.fillRect(vX, py + 2, 2, TILE_SIZE - 4);
  ctx.fillRect(vX + vW - 2, py + 2, 2, TILE_SIZE - 4);

  // 垂直通道滚动像素条纹
  ctx.fillStyle = "#5B4D42";
  const vDash = Math.floor(flow) % 8;
  for (let yOff = 4 + vDash; yOff < TILE_SIZE - 4; yOff += 8) {
    ctx.fillRect(vX + 4, py + yOff, vW - 8, 2);
  }

  // 2. 高架桥上下投影（暖色纵深感）
  const hY = py + 13;
  const hH = 18;
  ctx.fillStyle = "rgba(28, 18, 12, 0.58)";
  ctx.fillRect(px + 2, hY - 3, TILE_SIZE - 4, 3);
  ctx.fillRect(px + 2, hY + hH, TILE_SIZE - 4, 4);

  // 3. 上层高架水平桥面（左右贯穿）
  ctx.fillStyle = "#473C34";
  ctx.fillRect(px + 2, hY, TILE_SIZE - 4, hH);
  // 暖铜金属上沿与深木下沿倒角
  ctx.fillStyle = "#C5B09A";
  ctx.fillRect(px + 2, hY, TILE_SIZE - 4, 2);
  ctx.fillStyle = "#1F1814";
  ctx.fillRect(px + 2, hY + hH - 2, TILE_SIZE - 4, 2);

  // 桥面横向像素导轨条纹
  ctx.fillStyle = "#6B5B4D";
  const hDash = Math.floor(flow) % 8;
  for (let xOff = 4 + hDash; xOff < TILE_SIZE - 4; xOff += 8) {
    ctx.fillRect(px + xOff, hY + 5, 2, hH - 10);
  }

  // 四角桥墩黄铜铆钉
  ctx.fillStyle = "#E2D0B7";
  ctx.fillRect(vX - 1, hY - 1, 3, 3);
  ctx.fillRect(vX + vW - 2, hY - 1, 3, 3);
  ctx.fillRect(vX - 1, hY + hH - 2, 3, 3);
  ctx.fillRect(vX + vW - 2, hY + hH - 2, 3, 3);

  // 进出口微小方向标识
  ctx.fillStyle = "#8D7A67";
  ctx.fillRect(cx - 2, py + 4, 4, 2);
  ctx.fillRect(cx - 2, py + TILE_SIZE - 6, 4, 2);
  ctx.fillStyle = "#E2D0B7";
  ctx.fillRect(px + 4, cy - 2, 2, 4);
  ctx.fillRect(px + TILE_SIZE - 6, cy - 2, 2, 4);

  // 4. 分别绘制垂直通道与水平通道上的独立物品
  const vLane = m.cross?.vertical;
  const hLane = m.cross?.horizontal;

  if (vLane?.item && vLane.dir !== null) {
    const vProg = Math.min(1, vLane.timer / beltMs);
    const vd = DIRS[vLane.dir];
    // 若水平桥面同时有物品，垂直物品偏置至洞口侧以免被完全遮挡
    const vOffset = hLane?.item ? vd.dy * 11 : vd.dy * (vProg - 0.5) * 16;
    drawItemIcon(ctx, cx, cy + vOffset, vLane.item, hLane?.item ? 8 : 9);
  }

  if (hLane?.item && hLane.dir !== null) {
    const hProg = Math.min(1, hLane.timer / beltMs);
    const hd = DIRS[hLane.dir];
    const hOffset = hd.dx * (hProg - 0.5) * 14;
    drawItemIcon(ctx, cx + hOffset, cy, hLane.item, 9);
  }
}

/**
 * 绘制 1×1 手动土炉（空闲 / 冶炼中火焰进度 / 完成可取金光提示）
 */
function drawManualFurnace(
  ctx: CanvasRenderingContext2D,
  m: MasterCell,
  px: number,
  py: number,
  ts: number,
): void {
  const pad = 3;
  const pw = TILE_SIZE;
  const ph = TILE_SIZE;
  const cx = px + pw / 2;
  const cy = py + ph / 2;
  const furnace = m.furnace;
  const status = furnace?.status ?? "idle";
  const blink = Math.floor(ts / 320) % 2 === 0;

  // 砖窑外框
  ctx.fillStyle = status === "done" ? (blink ? "#713f12" : "#522a08") : "#431407";
  ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
  ctx.strokeStyle = status === "done" ? "#fbbf24" : status === "smelting" ? "#f97316" : "#c2410c";
  ctx.lineWidth = status === "done" ? 2.5 : 2;
  ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);

  // 炉膛像素口
  ctx.fillStyle = status === "smelting" ? (blink ? "#f97316" : "#ea580c") : "#211915";
  ctx.fillRect(cx - 8, cy - 2, 16, 10);
  if (status === "smelting") {
    ctx.fillStyle = "#fde047";
    ctx.fillRect(cx - 4, cy + 1, 8, 5);
  }

  // 顶部标题
  ctx.fillStyle = status === "done" ? "#fef08a" : "#fed7aa";
  ctx.font = "bold 10px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("土炉", cx, py + 11);

  if (status === "smelting" && furnace) {
    const pct = Math.min(1, furnace.timer / MANUAL_FURNACE_CONFIG.durationMs);
    ctx.fillStyle = "#1F1814";
    ctx.fillRect(px + 6, py + ph - 9, pw - 12, 4);
    ctx.fillStyle = "#fb923c";
    ctx.fillRect(px + 6, py + ph - 9, (pw - 12) * pct, 4);
  } else if (status === "done") {
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(px + 6, py + ph - 15, pw - 12, 11);
    ctx.fillStyle = "#241710";
    ctx.font = "bold 9px sans-serif";
    ctx.fillText("可取锭", cx, py + ph - 9);
  }
}

/**
 * 绘制电动机器欠电警告小图标
 */
function drawLowPowerBadge(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pw: number,
  ts: number,
): void {
  if (Math.floor(ts / 350) % 2 !== 0) return;
  ctx.fillStyle = "#be123c";
  ctx.fillRect(px + pw - 15, py + 4, 11, 11);
  ctx.fillStyle = "#fef08a";
  ctx.font = "bold 9px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("⚡", px + pw - 9.5, py + 9.5);
}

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
  const baseBeltMs = getBeltMs("conveyor");
  ctx.clearRect(0, 0, width, height);

  // 温润暖石板 / 暗木灰棕棋盘底格
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? "#2A231E" : "#312923";
      ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }
  }

  // 低对比度暖黄铜网格参考线与极淡交叉点
  ctx.strokeStyle = "rgba(200, 155, 84, 0.14)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < GRID_W; x += 1) {
    const gx = x * TILE_SIZE + 0.5;
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
  }
  for (let y = 1; y < GRID_H; y += 1) {
    const gy = y * TILE_SIZE + 0.5;
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
  }
  ctx.stroke();

  ctx.fillStyle = "rgba(227, 190, 120, 0.18)";
  for (let y = 1; y < GRID_H; y += 1) {
    for (let x = 1; x < GRID_W; x += 1) {
      ctx.fillRect(x * TILE_SIZE - 1, y * TILE_SIZE - 1, 2, 2);
    }
  }

  const flow = isPaused ? 0 : (ts / 120) % 12;
  const fastFlow = isPaused ? 0 : (ts / 60) % 12;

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
        ctx.fillStyle = "#3D342D";
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        const d = DIRS[m.dir];
        const off = (flow - 6) * 0.9;
        drawArrow(ctx, cx + d.dx * off, cy + d.dy * off, m.dir, 16, "#BFA992");
        if (m.item) drawItemIcon(ctx, cx, cy, m.item);
      } else if (m.type === "fast_conveyor") {
        // 高速传送带：青色导轨边框 + 双倍速双箭头
        ctx.fillStyle = "#153A42";
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.strokeStyle = "#14b8a6";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        const d = DIRS[m.dir];
        const offA = (fastFlow - 6) * 1.1;
        const offB = (((fastFlow + 6) % 12) - 6) * 1.1;
        drawArrow(ctx, cx + d.dx * offA, cy + d.dy * offA, m.dir, 13, "#2DD4BF");
        drawArrow(ctx, cx + d.dx * offB, cy + d.dy * offB, m.dir, 13, "#E3BE78");
        if (m.item) drawItemIcon(ctx, cx, cy, m.item);
      } else if (m.type === "cross_conveyor") {
        drawCrossConveyor(ctx, m, px, py, baseBeltMs, flow);
      } else if (m.type === "splitter") {
        ctx.fillStyle = "#2A363D";
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        drawArrow(ctx, cx, cy, m.dir, 15, "#38bdf8");
        if (m.item) drawItemIcon(ctx, cx, cy, m.item);
      } else if (m.type === "raw_input") {
        const bound = m.boundItem ?? null;
        const isLimited = m.feedMode === "limited";
        const quotaDone = isLimited && (m.feedRemaining ?? 0) <= 0;
        const isOutOfStock =
          !!bound && !quotaDone && ((state.warehouse[bound] || 0) <= 0 || !!m.shortage);
        const blink = Math.floor(ts / 350) % 2 === 0;

        ctx.fillStyle = quotaDone
          ? "#1e293b"
          : isOutOfStock
            ? blink
              ? "#5f1325"
              : "#3b0d19"
            : bound === "copper_ore"
              ? "#431407"
              : bound === "coal"
                ? "#1e293b"
                : "#172554";
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.strokeStyle = quotaDone
          ? "#10b981"
          : isOutOfStock
            ? "#f43f5e"
            : !bound
              ? "#f59e0b"
              : bound === "copper_ore"
                ? "#fb923c"
                : bound === "coal"
                  ? "#94a3b8"
                  : "#38bdf8";
        ctx.lineWidth = 2;
        ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);

        if (bound) {
          drawItemIcon(ctx, cx, cy - 3, bound, 9);
        } else {
          ctx.fillStyle = "#fbbf24";
          ctx.font = "bold 14px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("?", cx, cy - 4);
        }

        // 未绑定 / 定量完成 / 缺料 / 定量剩余数量角标
        if (!bound) {
          ctx.fillStyle = "#b45309";
          ctx.fillRect(px + 6, py + ph - 14, pw - 12, 10);
          ctx.fillStyle = "#fef3c7";
          ctx.font = "bold 9px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("未绑", cx, py + ph - 9);
        } else if (quotaDone) {
          ctx.fillStyle = "#065f46";
          ctx.fillRect(px + 5, py + ph - 14, pw - 10, 10);
          ctx.fillStyle = "#a7f3d0";
          ctx.font = "bold 9px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("完成", cx, py + ph - 9);
        } else if (isOutOfStock) {
          ctx.fillStyle = "#e11d48";
          ctx.fillRect(px + 5, py + ph - 14, pw - 10, 10);
          ctx.fillStyle = "#fff1f2";
          ctx.font = "bold 9px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("缺料", cx, py + ph - 9);
        } else if (isLimited) {
          ctx.fillStyle = "#0f766e";
          ctx.fillRect(px + 5, py + ph - 14, pw - 10, 10);
          ctx.fillStyle = "#ccfbf1";
          ctx.font = "bold 9px monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(`剩${m.feedRemaining ?? 0}`, cx, py + ph - 9);
        }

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
      } else if (m.type === "manual_furnace") {
        drawManualFurnace(ctx, m, px, py, ts);
      } else if (m.type === "electric_smelter" || m.type === "assembler") {
        const style = MACHINE_STYLE_MAP[m.type]!;
        const maxMs = getBuildingProcessDurationMs(m.type);
        ctx.fillStyle = style.bg;
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.strokeStyle = state.power.isLowPower ? "#f43f5e" : style.bd;
        ctx.lineWidth = 2;
        ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);

        ctx.fillStyle = style.tx;
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(style.label, cx, cy - 3);

        if (maxMs > 0 && m.timer > 0) {
          const pct = Math.min(1, m.timer / maxMs);
          ctx.fillStyle = "#1F1814";
          ctx.fillRect(px + 8, py + ph - 10, pw - 16, 4);
          ctx.fillStyle = style.bd;
          ctx.fillRect(px + 8, py + ph - 10, (pw - 16) * pct, 4);
        }
        if (state.power.isLowPower && BUILDINGS[m.type].powerKw > 0) {
          drawLowPowerBadge(ctx, px, py, pw, ts);
        }
        drawPortMarkers(ctx, m.type, m.dir, m.mx, m.my);
      } else if (m.type === "precision_workshop") {
        ctx.fillStyle = "#2e1065";
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.strokeStyle = state.power.isLowPower ? "#f43f5e" : "#fbbf24";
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
        ctx.fillStyle = gCnt > 0 ? "#0284c7" : "#1F1814";
        ctx.fillRect(px + 10, cy - 2, 30, 18);
        ctx.fillStyle = "#e0f2fe";
        ctx.font = "bold 10px monospace";
        ctx.fillText(`齿:${gCnt}`, px + 25, cy + 7);

        ctx.fillStyle = wCnt > 0 ? "#ca8a04" : "#1F1814";
        ctx.fillRect(px + 46, cy - 2, 30, 18);
        ctx.fillStyle = "#fef9c3";
        ctx.fillText(`线:${wCnt}`, px + 61, cy + 7);

        // 加工进度条
        const maxMs = getBuildingProcessDurationMs("precision_workshop");
        const pct = maxMs > 0 ? Math.min(1, m.timer / maxMs) : 0;
        ctx.fillStyle = "#1F1814";
        ctx.fillRect(px + 10, py + ph - 12, pw - 20, 5);
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(px + 10, py + ph - 12, (pw - 20) * pct, 5);

        if (state.power.isLowPower) {
          drawLowPowerBadge(ctx, px, py, pw, ts);
        }
        drawPortMarkers(ctx, m.type, m.dir, m.mx, m.my);
      }
    }
  }

  // 第二遍：幽灵预览（Ghost Preview）
  drawGhostPreview(ctx, view);
}
