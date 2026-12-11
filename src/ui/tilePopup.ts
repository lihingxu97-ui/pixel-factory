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

type CachedPopupView =
  | {
      readonly kind: "furnace:idle";
      readonly ironStockEl: HTMLElement;
      readonly coalStockEl: HTMLElement;
      readonly loadBtn: HTMLButtonElement;
      readonly warnEl: HTMLElement;
    }
  | {
      readonly kind: "furnace:smelting";
      readonly leftSecEl: HTMLElement;
      readonly barFillEl: HTMLElement;
    }
  | {
      readonly kind: "furnace:done";
      readonly collectBtn: HTMLButtonElement;
      readonly warnEl: HTMLElement;
    }
  | {
      readonly kind: "raw_input";
      readonly statusEl: HTMLElement;
      readonly itemBtns: ReadonlyMap<RawItemId, HTMLButtonElement>;
    };

/**
 * 创建棋盘建筑快捷操作弹窗控制器（采用键值化就地更新 DOM，避免高频刷新打断点击事件）
 */
export function createTilePopupController(): TilePopupController {
  const box = getEl<HTMLDivElement>("tile-popup");
  const titleEl = getEl<HTMLElement>("tile-popup-title");
  const bodyEl = getEl<HTMLDivElement>("tile-popup-body");
  const closeBtn = getEl<HTMLButtonElement>("tile-popup-close");

  let target: GridPos | null = null;
  let renderedKey: string | null = null;
  let cachedView: CachedPopupView | null = null;

  const close = (): void => {
    target = null;
    renderedKey = null;
    cachedView = null;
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
      const f = m.furnace;
      const viewKey = `${m.mx},${m.my}:furnace:${f.status}`;

      if (renderedKey !== viewKey || !cachedView) {
        renderedKey = viewKey;
        titleEl.textContent = `🧱 手动土炉 (${m.mx}, ${m.my}) · 0kW`;
        bodyEl.innerHTML = "";

        if (f.status === "idle") {
          const infoEl = document.createElement("div");
          infoEl.className = "tp-info";

          const ironStockEl = document.createElement("span");
          const coalStockEl = document.createElement("span");
          infoEl.append(
            "状态：",
            Object.assign(document.createElement("b"), { textContent: "空闲待料" }),
          );
          infoEl.append(document.createElement("br"));
          infoEl.append(
            "配方：投入 ",
            Object.assign(document.createElement("b"), { textContent: "1 铁矿" }),
            "（库存 ",
            ironStockEl,
            "）+ ",
            Object.assign(document.createElement("b"), { textContent: "1 煤炭" }),
            "（库存 ",
            coalStockEl,
            "）→ 耗时 ",
            Object.assign(document.createElement("b"), { textContent: "3秒" }),
            " 产出 ",
            Object.assign(document.createElement("b"), { textContent: "1 铁锭" }),
          );

          const loadBtn = document.createElement("button");
          loadBtn.dataset.tpAction = "load-furnace";
          loadBtn.className = "btn btn-amber";
          loadBtn.style.width = "100%";
          loadBtn.textContent = "🔥 投入 1铁矿 + 1煤炭 开始冶炼";

          const warnEl = document.createElement("div");
          warnEl.style.fontSize = "11px";
          warnEl.style.color = "var(--rose)";
          warnEl.textContent = "原料不足，可点击顶部【简易集市】买入铁矿/煤炭。";

          bodyEl.append(infoEl, loadBtn, warnEl);
          cachedView = { kind: "furnace:idle", ironStockEl, coalStockEl, loadBtn, warnEl };
        } else if (f.status === "smelting") {
          const infoEl = document.createElement("div");
          infoEl.className = "tp-info";

          const statusBold = document.createElement("b");
          statusBold.style.color = "var(--amber-light)";
          statusBold.textContent = "🔥 正在冶炼铁锭...";

          const leftSecEl = document.createElement("b");
          leftSecEl.className = "mono";

          infoEl.append("状态：", statusBold, "（剩余 ", leftSecEl, "）");

          const trackEl = document.createElement("div");
          trackEl.className = "bar-track";
          trackEl.style.width = "100%";
          trackEl.style.height = "8px";

          const barFillEl = document.createElement("div");
          barFillEl.className = "bar-fill";
          barFillEl.style.background = "#f97316";
          trackEl.appendChild(barFillEl);

          bodyEl.append(infoEl, trackEl);
          cachedView = { kind: "furnace:smelting", leftSecEl, barFillEl };
        } else {
          const infoEl = document.createElement("div");
          infoEl.className = "tp-info";

          const statusBold = document.createElement("b");
          statusBold.style.color = "var(--teal-light)";
          statusBold.textContent = "✅ 冶炼完成！";

          infoEl.append(
            "状态：",
            statusBold,
            " 炉内暂存 ",
            Object.assign(document.createElement("b"), { textContent: "1 × 铁锭" }),
          );

          const collectBtn = document.createElement("button");
          collectBtn.dataset.tpAction = "collect-furnace";
          collectBtn.className = "btn btn-teal";
          collectBtn.style.width = "100%";
          collectBtn.textContent = "🔩 取出 1 铁锭 至全局仓库";

          const warnEl = document.createElement("div");
          warnEl.style.fontSize = "11px";
          warnEl.style.color = "var(--rose)";
          warnEl.textContent = "仓库已满，请先在【简易集市】卖货或在【工坊设施】扩容！";

          bodyEl.append(infoEl, collectBtn, warnEl);
          cachedView = { kind: "furnace:done", collectBtn, warnEl };
        }
      }

      // 就地更新动态数值与禁用状态，保持 <button> 节点不被替换
      if (cachedView.kind === "furnace:idle") {
        const ironCnt = state.warehouse.iron_ore || 0;
        const coalCnt = state.warehouse.coal || 0;
        const canLoad =
          ironCnt >= MANUAL_FURNACE_CONFIG.inputs.iron_ore &&
          coalCnt >= MANUAL_FURNACE_CONFIG.inputs.coal;
        cachedView.ironStockEl.textContent = String(ironCnt);
        cachedView.coalStockEl.textContent = String(coalCnt);
        cachedView.loadBtn.disabled = !canLoad;
        cachedView.warnEl.classList.toggle("hidden", canLoad);
      } else if (cachedView.kind === "furnace:smelting") {
        const pct = Math.min(100, (f.timer / MANUAL_FURNACE_CONFIG.durationMs) * 100);
        const leftSec = Math.max(0, (MANUAL_FURNACE_CONFIG.durationMs - f.timer) / 1000).toFixed(1);
        cachedView.leftSecEl.textContent = `${leftSec}s`;
        cachedView.barFillEl.style.width = `${pct}%`;
      } else if (cachedView.kind === "furnace:done") {
        const whFull = isWarehouseFull(state);
        cachedView.collectBtn.disabled = whFull;
        cachedView.warnEl.classList.toggle("hidden", !whFull);
      }
      return;
    }

    if (m.type === "raw_input") {
      const viewKey = `${m.mx},${m.my}:raw_input`;
      if (renderedKey !== viewKey || !cachedView || cachedView.kind !== "raw_input") {
        renderedKey = viewKey;
        titleEl.textContent = `📥 原料进口 (${m.mx}, ${m.my})`;
        bodyEl.innerHTML = "";

        const infoEl = document.createElement("div");
        infoEl.className = "tp-info";

        const statusEl = document.createElement("span");
        statusEl.style.fontWeight = "700";

        const hintEl = document.createElement("span");
        hintEl.style.color = "var(--text-dim)";
        hintEl.textContent = "每次吐出将自动从全局仓库扣除 1 件对应原料。";

        infoEl.append(statusEl, document.createElement("br"), hintEl);

        const btnGroup = document.createElement("div");
        btnGroup.style.display = "flex";
        btnGroup.style.flexWrap = "wrap";
        btnGroup.style.gap = "6px";

        const itemBtns = new Map<RawItemId, HTMLButtonElement>();
        for (const itemId of RAW_INPUT_ITEMS) {
          const btn = document.createElement("button");
          btn.dataset.tpBind = itemId;
          btn.className = "btn btn-sm";
          btnGroup.appendChild(btn);
          itemBtns.set(itemId, btn);
        }

        const unbindBtn = document.createElement("button");
        unbindBtn.dataset.tpBind = "__none__";
        unbindBtn.className = "btn btn-sm btn-rose";
        unbindBtn.textContent = "解绑";
        btnGroup.appendChild(unbindBtn);

        bodyEl.append(infoEl, btnGroup);
        cachedView = { kind: "raw_input", statusEl, itemBtns };
      }

      const bound = m.boundItem ?? null;
      if (!bound) {
        cachedView.statusEl.textContent = "未绑定原料（暂停输出）";
        cachedView.statusEl.style.color = "var(--amber-light)";
      } else if ((state.warehouse[bound] || 0) <= 0) {
        cachedView.statusEl.textContent = `已绑定 ${ITEMS[bound].icon}${ITEMS[bound].name} · 库存为 0（缺料暂停）`;
        cachedView.statusEl.style.color = "var(--rose)";
      } else {
        cachedView.statusEl.textContent = `已绑定 ${ITEMS[bound].icon}${ITEMS[bound].name} · 仓库库存 ${state.warehouse[bound]}`;
        cachedView.statusEl.style.color = "var(--teal-light)";
      }

      for (const itemId of RAW_INPUT_ITEMS) {
        const btn = cachedView.itemBtns.get(itemId);
        if (!btn) continue;
        const item = ITEMS[itemId];
        const qty = state.warehouse[itemId] || 0;
        btn.textContent = `${item.icon} ${item.name} (${qty})`;
        btn.classList.toggle("btn-amber", bound === itemId);
      }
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
