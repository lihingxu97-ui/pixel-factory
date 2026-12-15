import { getMasterAt } from "../core/grid";
import { isRawInputItemUnlocked } from "../core/research";
import type { GameState, GridPos, RawFeedMode } from "../core/types";
import { isWarehouseFull } from "../core/warehouse";
import { GRID_H, GRID_W, MANUAL_FURNACE_CONFIG } from "../data/config";
import { ITEMS, RAW_INPUT_ITEMS, RAW_INPUT_REQUIRED_TECH, type RawItemId } from "../data/items";
import { TECHS } from "../data/techs";
import { getEl } from "./dom";

/**
 * 棋盘建筑快捷操作菜单控制器（支持手动土炉与原料进口设置浮窗）
 */
export interface TilePopupController {
  open(x: number, y: number, state: GameState): void;
  close(): void;
  reposition(): void;
  getTarget(): GridPos | null;
  render(state: GameState): void;
  bindEvents(handlers: {
    onBindRawInput: (mx: number, my: number, itemId: RawItemId | null) => void;
    onSetRawFeedMode: (mx: number, my: number, mode: RawFeedMode, targetAmount?: number) => void;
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
      readonly infiniteBtn: HTMLButtonElement;
      readonly limitedBtn: HTMLButtonElement;
      readonly limitRow: HTMLDivElement;
      readonly limitInput: HTMLInputElement;
      readonly applyLimitBtn: HTMLButtonElement;
      readonly feedStatusEl: HTMLDivElement;
    };

/**
 * 创建棋盘建筑快捷操作弹窗控制器（采用键值化就地更新 DOM，并动态计算防遮挡视口坐标）
 */
export function createTilePopupController(): TilePopupController {
  const box = getEl<HTMLDivElement>("tile-popup");
  const titleEl = getEl<HTMLElement>("tile-popup-title");
  const bodyEl = getEl<HTMLDivElement>("tile-popup-body");
  const closeBtn = getEl<HTMLButtonElement>("tile-popup-close");

  let target: GridPos | null = null;
  let renderedKey: string | null = null;
  let cachedView: CachedPopupView | null = null;
  let lastLimitVisible: boolean | null = null;

  const positionPopup = (): void => {
    if (!target || box.classList.contains("hidden")) return;
    const canvasRect = getEl("factory-canvas").getBoundingClientRect();
    if (canvasRect.width <= 0 || canvasRect.height <= 0) return;

    const cellW = canvasRect.width / GRID_W;
    const cellH = canvasRect.height / GRID_H;
    const tileLeft = canvasRect.left + target.x * cellW;
    const tileRight = tileLeft + cellW;
    const tileTop = canvasRect.top + target.y * cellH;

    const popW = box.offsetWidth || 320;
    const popH = box.offsetHeight || 220;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const trayRect = getEl("prod-toolbox").getBoundingClientRect();
    const safeTop = 112;
    const safeBottom = trayRect.height > 0 ? Math.min(vh - 94, trayRect.top - 12) : vh - 94;

    const rightSpace = vw - 16 - (tileRight + 14);
    const rawLeft = rightSpace >= popW ? tileRight + 14 : tileLeft - popW - 14;
    const left = Math.max(16, Math.min(vw - popW - 16, rawLeft));
    const maxTop = Math.max(safeTop, safeBottom - popH);
    const top = Math.max(safeTop, Math.min(maxTop, tileTop - 16));

    box.style.left = `${Math.round(left)}px`;
    box.style.top = `${Math.round(top)}px`;
    box.style.right = "auto";
    box.style.bottom = "auto";
  };

  const close = (): void => {
    target = null;
    renderedKey = null;
    cachedView = null;
    lastLimitVisible = null;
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
      let keyChanged = false;

      if (renderedKey !== viewKey || !cachedView) {
        keyChanged = true;
        renderedKey = viewKey;
        lastLimitVisible = null;
        titleEl.textContent = `🧱 手动土炉 (${m.mx}, ${m.my}) · 0kW`;
        bodyEl.innerHTML = "";

        if (f.status === "idle") {
          const infoEl = document.createElement("div");
          infoEl.className = "tp-info";

          const ironStockEl = document.createElement("span");
          ironStockEl.className = "mono";
          const coalStockEl = document.createElement("span");
          coalStockEl.className = "mono";
          infoEl.append(
            "状态：",
            Object.assign(document.createElement("b"), { textContent: "空闲待料" }),
          );
          infoEl.append(document.createElement("br"));
          infoEl.append(
            "配方：投入 ",
            Object.assign(document.createElement("b"), { textContent: "1 铁矿" }),
            "（库 ",
            ironStockEl,
            "）+ ",
            Object.assign(document.createElement("b"), { textContent: "1 煤炭" }),
            "（库 ",
            coalStockEl,
            "）→ ",
            Object.assign(document.createElement("b"), { textContent: "3秒" }),
            " 产出 ",
            Object.assign(document.createElement("b"), { textContent: "1 铁锭" }),
          );

          const loadBtn = document.createElement("button");
          loadBtn.type = "button";
          loadBtn.dataset.tpAction = "load-furnace";
          loadBtn.className = "btn btn-amber";
          loadBtn.style.width = "100%";
          loadBtn.textContent = "🔥 投入 1铁矿 + 1煤炭 开始冶炼";

          const warnEl = document.createElement("div");
          warnEl.className = "tp-warn";
          warnEl.textContent = "原料不足，可前往【交易区】采购铁矿/煤炭。";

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
          barFillEl.style.background = "var(--brass-main)";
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
          collectBtn.type = "button";
          collectBtn.dataset.tpAction = "collect-furnace";
          collectBtn.className = "btn btn-teal";
          collectBtn.style.width = "100%";
          collectBtn.textContent = "🔩 取出 1 铁锭 至全局仓库";

          const warnEl = document.createElement("div");
          warnEl.className = "tp-warn";
          warnEl.textContent = "仓库已满，请先在【交易区】卖货或在【工坊设施】扩容！";

          bodyEl.append(infoEl, collectBtn, warnEl);
          cachedView = { kind: "furnace:done", collectBtn, warnEl };
        }
      }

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

      if (keyChanged) {
        positionPopup();
      }
      return;
    }

    if (m.type === "raw_input") {
      const viewKey = `${m.mx},${m.my}:raw_input`;
      let keyChanged = false;
      if (renderedKey !== viewKey || !cachedView || cachedView.kind !== "raw_input") {
        keyChanged = true;
        renderedKey = viewKey;
        titleEl.textContent = `📥 原料进口设置 (${m.mx}, ${m.my})`;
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
          btn.type = "button";
          btn.dataset.tpBind = itemId;
          btn.className = "btn btn-sm";
          btnGroup.appendChild(btn);
          itemBtns.set(itemId, btn);
        }

        const unbindBtn = document.createElement("button");
        unbindBtn.type = "button";
        unbindBtn.dataset.tpBind = "__none__";
        unbindBtn.className = "btn btn-sm btn-rose";
        unbindBtn.textContent = "解绑";
        btnGroup.appendChild(unbindBtn);

        // 投放模式切换（无限投放 vs 定量投放 N 个）
        const feedControls = document.createElement("div");
        feedControls.className = "raw-feed-controls";

        const modeRow = document.createElement("div");
        modeRow.style.display = "flex";
        modeRow.style.alignItems = "center";
        modeRow.style.gap = "6px";
        modeRow.style.flexWrap = "wrap";

        const modeLabel = document.createElement("span");
        modeLabel.style.fontSize = "11px";
        modeLabel.style.color = "var(--text-muted)";
        modeLabel.style.fontWeight = "700";
        modeLabel.textContent = "投放模式：";

        const infiniteBtn = document.createElement("button");
        infiniteBtn.type = "button";
        infiniteBtn.dataset.tpFeedMode = "infinite";
        infiniteBtn.className = "btn btn-sm";
        infiniteBtn.textContent = "♾️ 无限投放";

        const limitedBtn = document.createElement("button");
        limitedBtn.type = "button";
        limitedBtn.dataset.tpFeedMode = "limited";
        limitedBtn.className = "btn btn-sm";
        limitedBtn.textContent = "🎯 定量投放";

        modeRow.append(modeLabel, infiniteBtn, limitedBtn);

        const limitRow = document.createElement("div");
        limitRow.className = "raw-feed-input-row";

        const qtyLabel = document.createElement("span");
        qtyLabel.style.fontSize = "11px";
        qtyLabel.style.color = "var(--text-muted)";
        qtyLabel.textContent = "定量数量 N：";

        const limitInput = document.createElement("input");
        limitInput.type = "number";
        limitInput.min = "1";
        limitInput.max = "9999";
        limitInput.step = "1";
        limitInput.className = "raw-feed-input mono";
        limitInput.value = String(m.feedTarget && m.feedTarget > 0 ? m.feedTarget : 10);

        const applyLimitBtn = document.createElement("button");
        applyLimitBtn.type = "button";
        applyLimitBtn.dataset.tpApplyLimit = "true";
        applyLimitBtn.className = "btn btn-sm btn-teal";
        applyLimitBtn.textContent = "应用定量";

        limitRow.append(qtyLabel, limitInput, applyLimitBtn);

        const feedStatusEl = document.createElement("div");
        feedStatusEl.style.fontSize = "11px";
        feedStatusEl.style.fontWeight = "700";

        feedControls.append(modeRow, limitRow, feedStatusEl);
        bodyEl.append(infoEl, btnGroup, feedControls);

        cachedView = {
          kind: "raw_input",
          statusEl,
          itemBtns,
          infiniteBtn,
          limitedBtn,
          limitRow,
          limitInput,
          applyLimitBtn,
          feedStatusEl,
        };
      }

      const bound = m.boundItem ?? null;
      const mode = m.feedMode ?? "infinite";
      const rem = m.feedRemaining ?? 0;
      const tgt = m.feedTarget ?? 0;

      if (!bound) {
        cachedView.statusEl.textContent = "未绑定原料（暂停输出）";
        cachedView.statusEl.style.color = "var(--amber-light)";
      } else if (mode === "limited" && rem <= 0) {
        cachedView.statusEl.textContent = `已绑定 ${ITEMS[bound].icon}${ITEMS[bound].name} · 定量已完成（已暂停）`;
        cachedView.statusEl.style.color = "var(--emerald)";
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
        const unlocked = isRawInputItemUnlocked(state, itemId);
        const qty = state.warehouse[itemId] || 0;
        btn.disabled = !unlocked;
        if (!unlocked) {
          const reqName = TECHS[RAW_INPUT_REQUIRED_TECH[itemId]].name;
          btn.textContent = `${item.icon} ${item.name} 🔒(${reqName})`;
          btn.classList.remove("btn-amber");
        } else {
          btn.textContent = `${item.icon} ${item.name} (${qty})`;
          btn.classList.toggle("btn-amber", bound === itemId);
        }
      }

      const isLimited = mode === "limited";
      cachedView.infiniteBtn.classList.toggle("btn-amber", !isLimited);
      cachedView.limitedBtn.classList.toggle("btn-amber", isLimited);
      cachedView.limitRow.classList.toggle("hidden", !isLimited);

      if (!isLimited) {
        cachedView.feedStatusEl.textContent = "当前模式：♾️ 无限连续投放（只要仓库有货即持续输出）";
        cachedView.feedStatusEl.style.color = "var(--text-muted)";
      } else if (rem <= 0) {
        cachedView.feedStatusEl.textContent = `✅ 定量投放已完成 (0/${tgt})，已停止输出；重新点击“应用定量”可再次投放`;
        cachedView.feedStatusEl.style.color = "var(--emerald)";
      } else {
        cachedView.feedStatusEl.textContent = `🎯 定量模式运行中：剩余 ${rem} / ${tgt} 个`;
        cachedView.feedStatusEl.style.color = "var(--teal-light)";
      }

      if (keyChanged || lastLimitVisible !== isLimited) {
        lastLimitVisible = isLimited;
        positionPopup();
      }
    }
  };

  closeBtn.addEventListener("click", close);

  return {
    open(x: number, y: number, state: GameState): void {
      const m = getMasterAt(state.grid, x, y);
      if (!m || (m.type !== "manual_furnace" && m.type !== "raw_input")) return;
      target = { x: m.mx, y: m.my };
      box.classList.remove("hidden");
      render(state);
      positionPopup();
    },
    close,
    reposition: positionPopup,
    getTarget(): GridPos | null {
      return target;
    },
    render,
    bindEvents(handlers): void {
      const parseLimitQuota = (): number => {
        if (!cachedView || cachedView.kind !== "raw_input") return 10;
        const rawVal = Number(cachedView.limitInput.value);
        const clamped = Number.isFinite(rawVal)
          ? Math.max(1, Math.min(9999, Math.floor(rawVal)))
          : 10;
        cachedView.limitInput.value = String(clamped);
        return clamped;
      };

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
          return;
        }

        const modeBtn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-tp-feed-mode]");
        if (modeBtn && !modeBtn.disabled) {
          const mode = modeBtn.dataset.tpFeedMode as RawFeedMode | undefined;
          if (mode === "infinite") {
            handlers.onSetRawFeedMode(target.x, target.y, "infinite");
          } else if (mode === "limited") {
            handlers.onSetRawFeedMode(target.x, target.y, "limited", parseLimitQuota());
          }
          return;
        }

        const applyBtn = (e.target as HTMLElement).closest<HTMLButtonElement>(
          "[data-tp-apply-limit]",
        );
        if (applyBtn && !applyBtn.disabled) {
          handlers.onSetRawFeedMode(target.x, target.y, "limited", parseLimitQuota());
        }
      });

      bodyEl.addEventListener("keydown", (e) => {
        if (!target || e.key !== "Enter") return;
        if (e.target instanceof HTMLInputElement && e.target.classList.contains("raw-feed-input")) {
          e.preventDefault();
          handlers.onSetRawFeedMode(target.x, target.y, "limited", parseLimitQuota());
        }
      });
    },
  };
}
