import { getMasterAt } from "../core/grid";
import type { GameState, GridPos } from "../core/types";
import { isWarehouseFull } from "../core/warehouse";
import { MANUAL_FURNACE_CONFIG } from "../data/config";
import { ITEMS, RAW_INPUT_ITEMS, type RawItemId } from "../data/items";
import { getEl } from "./dom";

/**
 * 棋盘建筑快捷操作菜单控制器（支持手动土炉与原料进口点击交互）
 */
export interface TilePopupController {
  open(x: number, y: number, state: GameState): void;
  close(): void;
  getTarget(): GridPos | null;
  render(state: GameState): void;
  bindEvents(handlers: {
    onBindRawInput: (mx: number, my: number, itemId: RawItemId | null) => void;
    onLoadFurnace: (mx: number, my: number) => void;
    onCollectFurnace: (mx: number, my: number) => void;
  }): void;
}

/**
 * 创建棋盘建筑快捷操作弹窗控制器
 */
export function createTilePopupController(): TilePopupController {
  const box = getEl<HTMLDivElement>("tile-popup");
  const titleEl = getEl<HTMLElement>("tile-popup-title");
  const bodyEl = getEl<HTMLDivElement>("tile-popup-body");
  const closeBtn = getEl<HTMLButtonElement>("tile-popup-close");

  let target: GridPos | null = null;

  const close = (): void => {
    target = null;
    box.classList.add("hidden");
  };

  const render = (state: GameState): void => {
    if (!target) return;
    const m = getMasterAt(state.grid, target.x, target.y);
    if (!m || (m.type !== "manual_furnace" && m.type !== "raw_input")) {
      close();
      return;
    }

    if (m.type === "manual_furnace" && m.furnace) {
      titleEl.textContent = `🧱 手动土炉 (${m.mx}, ${m.my}) · 0kW`;
      const f = m.furnace;
      const ironCnt = state.warehouse.iron_ore || 0;
      const coalCnt = state.warehouse.coal || 0;
      const canLoad =
        ironCnt >= MANUAL_FURNACE_CONFIG.inputs.iron_ore &&
        coalCnt >= MANUAL_FURNACE_CONFIG.inputs.coal;
      const whFull = isWarehouseFull(state);

      if (f.status === "idle") {
        bodyEl.innerHTML = `
          <div class="tp-info">
            状态：<b>空闲待料</b><br/>
            配方：投入 <b>1 铁矿</b>（库存 ${ironCnt}）+ <b>1 煤炭</b>（库存 ${coalCnt}）→ 耗时 <b>3秒</b> 产出 <b>1 铁锭</b>
          </div>
          <button data-tp-action="load-furnace" ${!canLoad ? "disabled" : ""} class="btn btn-amber" style="width:100%">
            🔥 投入 1铁矿 + 1煤炭 开始冶炼
          </button>
          ${
            !canLoad
              ? `<div style="font-size:11px;color:var(--rose);">原料不足，可点击顶部【简易集市】买入铁矿/煤炭。</div>`
              : ""
          }
        `;
      } else if (f.status === "smelting") {
        const pct = Math.min(100, (f.timer / MANUAL_FURNACE_CONFIG.durationMs) * 100);
        const leftSec = Math.max(0, (MANUAL_FURNACE_CONFIG.durationMs - f.timer) / 1000).toFixed(1);
        bodyEl.innerHTML = `
          <div class="tp-info">
            状态：<b style="color:var(--amber-light)">🔥 正在冶炼铁锭...</b>（剩余 <b class="mono">${leftSec}s</b>）
          </div>
          <div class="bar-track" style="width:100%;height:8px;">
            <div class="bar-fill" style="width:${pct}%;background:#f97316;"></div>
          </div>
        `;
      } else {
        bodyEl.innerHTML = `
          <div class="tp-info">
            状态：<b style="color:var(--teal-light)">✅ 冶炼完成！</b> 炉内暂存 <b>1 × 铁锭</b>
          </div>
          <button data-tp-action="collect-furnace" ${whFull ? "disabled" : ""} class="btn btn-teal" style="width:100%">
            🔩 取出 1 铁锭 至全局仓库
          </button>
          ${
            whFull
              ? `<div style="font-size:11px;color:var(--rose);">仓库已满，请先在【简易集市】卖货或在【工坊设施】扩容！</div>`
              : ""
          }
        `;
      }
      return;
    }

    if (m.type === "raw_input") {
      titleEl.textContent = `📥 原料进口 (${m.mx}, ${m.my})`;
      const bound = m.boundItem ?? null;
      const statusText = !bound
        ? `<b style="color:var(--amber-light)">未绑定原料（暂停输出）</b>`
        : (state.warehouse[bound] || 0) <= 0
          ? `<b style="color:var(--rose)">已绑定 ${ITEMS[bound].icon}${ITEMS[bound].name} · 库存为 0（缺料暂停）</b>`
          : `<b style="color:var(--teal-light)">已绑定 ${ITEMS[bound].icon}${ITEMS[bound].name} · 仓库库存 ${state.warehouse[bound]}</b>`;

      const buttons = RAW_INPUT_ITEMS.map((itemId) => {
        const item = ITEMS[itemId];
        const qty = state.warehouse[itemId] || 0;
        const active = bound === itemId;
        return `
          <button data-tp-bind="${itemId}" class="btn btn-sm ${active ? "btn-amber" : ""}">
            ${item.icon} ${item.name} (${qty})
          </button>
        `;
      }).join("");

      bodyEl.innerHTML = `
        <div class="tp-info">
          ${statusText}<br/>
          <span style="color:var(--text-dim)">每次吐出将自动从全局仓库扣除 1 件对应原料。</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${buttons}
          <button data-tp-bind="__none__" class="btn btn-sm btn-rose">解绑</button>
        </div>
      `;
    }
  };

  closeBtn.addEventListener("click", close);

  return {
    open(x: number, y: number, state: GameState): void {
      const m = getMasterAt(state.grid, x, y);
      if (!m || (m.type !== "manual_furnace" && m.type !== "raw_input")) return;
      target = { x: m.mx, y: m.my };
      render(state);
      box.classList.remove("hidden");
    },
    close,
    getTarget(): GridPos | null {
      return target;
    },
    render,
    bindEvents(handlers): void {
      bodyEl.addEventListener("click", (e) => {
        if (!target) return;
        const actionBtn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-tp-action]");
        if (actionBtn && !actionBtn.disabled) {
          const action = actionBtn.dataset.tpAction;
          if (action === "load-furnace") {
            handlers.onLoadFurnace(target.x, target.y);
          } else if (action === "collect-furnace") {
            handlers.onCollectFurnace(target.x, target.y);
          }
          return;
        }

        const bindBtn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-tp-bind]");
        if (bindBtn && !bindBtn.disabled) {
          const raw = bindBtn.dataset.tpBind;
          if (raw === "__none__") {
            handlers.onBindRawInput(target.x, target.y, null);
          } else if (raw) {
            handlers.onBindRawInput(target.x, target.y, raw as RawItemId);
          }
        }
      });
    },
  };
}
