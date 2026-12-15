import { buildFacility, removeFacility, upgradeFacility } from "./core/facilities";
import { clearAllBuildings, getMasterAt, placeBuilding, removeBuildingAt } from "./core/grid";
import { getCompletedTechCount, startResearch } from "./core/research";
import {
  advanceGameTick,
  bindRawInputItem,
  collectManualFurnace,
  loadManualFurnace,
  setRawInputFeedConfig,
} from "./core/simulation";
import { createStarterGameState } from "./core/state";
import type { Direction, GridPos, SpeedMultiplier, TabId } from "./core/types";
import {
  buyPlot,
  buyRawMaterial,
  npcChatAction,
  npcGiftAction,
  sellAllItems,
  sellItem,
  toggleContract,
} from "./core/warehouse";
import type { BuildTrayCategory, ToolId } from "./data/buildings";
import {
  GRID_H,
  GRID_W,
  HUD_TICK_MODULO,
  TAB_TICK_MODULO,
  TICK_INTERVAL_MS,
  TILE_SIZE,
} from "./data/config";
import { FACILITIES } from "./data/facilities";
import { ITEMS } from "./data/items";
import { TECHS } from "./data/techs";
import { createCanvasRenderController } from "./render/renderLoop";
import { bindCanvasAndKeyboardInput } from "./ui/canvasInput";
import { bindContractsEvents, renderContracts } from "./ui/contracts";
import { createModalController, showToast } from "./ui/dialog";
import { getEl } from "./ui/dom";
import { bindFacilitiesEvents, renderFacilities } from "./ui/facilities";
import {
  bindHudEvents,
  type DockNavId,
  dockNavToTabId,
  updateHUD,
  updateNavTabs,
  updatePauseButton,
  updateSpeedButton,
  updateStatusBadge,
} from "./ui/hud";
import {
  bindMarketEvents,
  initMarketScene,
  onEnterMarket,
  onMarketTradeBlocked,
  onMarketTradeSuccess,
  renderMarket,
  resetMarketNpc,
} from "./ui/market";
import {
  bindResearchEvents,
  initResearchScene,
  onEnterResearch,
  onResearchCompleted,
  onResearchStarted,
  redrawTechTreeLines,
  renderResearch,
  resetResearchNpc,
} from "./ui/research";
import {
  bindSidebarEvents,
  hideToolTooltip,
  renderCategoryTabs,
  renderToolList,
  updateDirIndicator,
  updateInspector,
} from "./ui/sidebar";
import { createSocialController } from "./ui/social";
import { createTilePopupController } from "./ui/tilePopup";

const canvas = getEl<HTMLCanvasElement>("factory-canvas");
const ctx = canvas.getContext("2d");
if (!ctx) {
  throw new Error("2D canvas context is unavailable");
}
canvas.width = GRID_W * TILE_SIZE;
canvas.height = GRID_H * TILE_SIZE;

const canvasStageEl = getEl<HTMLElement>("prod-canvas-stage");
const canvasHeaderEl = getEl<HTMLElement>("prod-canvas-header");
const toolboxEl = getEl<HTMLElement>("prod-toolbox");
const toggleToolboxBtn = getEl<HTMLButtonElement>("btn-toggle-toolbox");
const prodViewEl = getEl<HTMLElement>("view-production");

// 核心状态与 UI 运行态（默认选中开局已解锁的手动土炉）
let state = createStarterGameState();
let activeNav: DockNavId = "production";
let activeTab: TabId = "production";
let activeCat: BuildTrayCategory = "prod";
let selectedTool: ToolId | null = "manual_furnace";
let currentDir: Direction = 1;
let isPaused = false;
let speedMult: SpeedMultiplier = 1;
let hoverCell: GridPos | null = null;
let lastCompletedTechCount = getCompletedTechCount(state);
let isToolboxCollapsed = false;

const modal = createModalController();
const social = createSocialController();
const tilePopup = createTilePopupController();

const renderController = createCanvasRenderController(
  canvas,
  ctx,
  () => activeTab === "production",
  () => ({
    state,
    isPaused,
    selectedTool,
    currentDir,
    hoverCell,
  }),
);

/**
 * 根据生产区安全区实时尺寸按整格像素比例缩放 16:10 棋盘，保证缩放与托盘收放后点击定位 100% 精确
 */
function fitFactoryCanvas(): void {
  if (activeTab !== "production") return;
  const stageStyle = getComputedStyle(canvasStageEl);
  const padL = parseFloat(stageStyle.paddingLeft) || 0;
  const padR = parseFloat(stageStyle.paddingRight) || 0;
  const padT = parseFloat(stageStyle.paddingTop) || 0;
  const padB = parseFloat(stageStyle.paddingBottom) || 0;
  const availW = Math.max(320, canvasStageEl.clientWidth - padL - padR - 44);
  const headerH = canvasHeaderEl.offsetHeight || 26;
  const availH = Math.max(200, canvasStageEl.clientHeight - padT - padB - headerH - 42);

  const tilePx = Math.max(
    20,
    Math.floor(Math.min(availW / GRID_W, availH / GRID_H, TILE_SIZE * 1.8)),
  );
  canvas.style.width = `${tilePx * GRID_W}px`;
  canvas.style.height = `${tilePx * GRID_H}px`;
  if (tilePopup.getTarget()) {
    tilePopup.reposition();
  }
}

function refreshActiveTab(): void {
  if (activeTab === "facilities") renderFacilities(state);
  else if (activeTab === "market") renderMarket(state);
  else if (activeTab === "contracts") renderContracts(state);
  else if (activeTab === "research") renderResearch(state, isPaused);
  else if (activeTab === "social") social.renderSocial(state);
}

function refreshOverlays(): void {
  if (tilePopup.getTarget()) {
    tilePopup.render(state);
  }
}

function switchTab(nav: DockNavId): void {
  activeNav = nav;
  activeTab = dockNavToTabId(nav);
  updateNavTabs(activeNav);
  if (activeTab === "production") {
    fitFactoryCanvas();
    requestAnimationFrame(() => fitFactoryCanvas());
    renderController.start();
    updateStatusBadge(isPaused, activeTab);
  } else {
    hideToolTooltip();
    renderController.stop();
    updateStatusBadge(isPaused, activeTab);
    if (activeTab === "market") {
      onEnterMarket();
    } else if (activeTab === "research") {
      onEnterResearch(state, isPaused);
    } else if (activeTab === "social") {
      social.onEnterSocial(state);
    }
    refreshActiveTab();
    if (activeTab === "research") {
      requestAnimationFrame(() => redrawTechTreeLines(state));
    }
  }
}

function togglePause(): void {
  isPaused = !isPaused;
  updatePauseButton(isPaused);
  updateStatusBadge(isPaused, activeTab);
  updateHUD(state, isPaused);
  if (activeTab === "research") {
    renderResearch(state, isPaused);
  }
}

function toggleSpeed(): void {
  speedMult = speedMult === 1 ? 2 : 1;
  updateSpeedButton(speedMult);
}

function rotateDir(): void {
  currentDir = ((currentDir + 1) % 4) as Direction;
  updateDirIndicator(currentDir);
}

function selectCategory(cat: BuildTrayCategory): void {
  activeCat = cat;
  renderCategoryTabs(activeCat);
  renderToolList(state, activeCat, selectedTool);
}

function selectTool(tool: ToolId | null): void {
  selectedTool = tool;
  renderToolList(state, activeCat, selectedTool);
}

function handleCancel(): void {
  if (tilePopup.getTarget()) {
    tilePopup.close();
  }
  if (selectedTool !== null) {
    selectTool(null);
  }
}

function handleDemolish(x: number, y: number): void {
  const popupTarget = tilePopup.getTarget();
  const targetMaster = getMasterAt(state.grid, x, y);
  if (removeBuildingAt(state, x, y)) {
    if (
      popupTarget &&
      targetMaster &&
      popupTarget.x === targetMaster.mx &&
      popupTarget.y === targetMaster.my
    ) {
      tilePopup.close();
    }
    updateHUD(state, isPaused);
    updateInspector(state, x, y);
    refreshOverlays();
  }
}

function handlePlace(x: number, y: number, isDrag: boolean): void {
  if (selectedTool === "demolish") {
    handleDemolish(x, y);
    return;
  }

  // 非拖拽单击已存在的手动土炉或原料进口时，直接打开快捷操作菜单（无选中工具时同样生效）
  if (!isDrag) {
    const existing = getMasterAt(state.grid, x, y);
    if (existing && (existing.type === "manual_furnace" || existing.type === "raw_input")) {
      tilePopup.open(existing.mx, existing.my, state);
      updateInspector(state, x, y);
      return;
    }
  }

  if (!selectedTool) return;

  const res = placeBuilding(state, selectedTool, x, y, currentDir);
  if (!res.placed) {
    if (!isDrag) {
      if (res.reason === "locked") {
        const reqName = res.requiredTech ? TECHS[res.requiredTech].name : "前置科技";
        showToast(`🔒 尚未解锁，请先研发【${reqName}】`, "rose");
      } else if (res.reason === "insufficient_gold") {
        showToast(`资金不足，需要 ${res.requiredGold}G`, "rose");
      }
    }
    return;
  }

  // 新放置原料进口或手动土炉时立即弹出快捷菜单方便配置/操作
  if (!isDrag && (selectedTool === "raw_input" || selectedTool === "manual_furnace")) {
    tilePopup.open(res.master.mx, res.master.my, state);
  }

  updateHUD(state, isPaused);
  updateInspector(state, x, y);
  refreshOverlays();
}

function openClearModal(): void {
  modal.openModal("清空工厂画布", "确定要拆除网格上所有建筑并 100% 返还造价吗？", () => {
    clearAllBuildings(state);
    tilePopup.close();
    updateHUD(state, isPaused);
    refreshOverlays();
    if (hoverCell) {
      updateInspector(state, hoverCell.x, hoverCell.y);
    }
  });
}

function openResetModal(): void {
  modal.openModal("重置 v0.5 游戏", "确定要清空当前进度并重新开始吗？", () => {
    state = createStarterGameState();
    lastCompletedTechCount = getCompletedTechCount(state);
    activeCat = "prod";
    selectedTool = "manual_furnace";
    isPaused = false;
    tilePopup.close();
    updatePauseButton(isPaused);
    updateHUD(state, isPaused);
    renderCategoryTabs(activeCat);
    renderToolList(state, activeCat, selectedTool);
    refreshActiveTab();
    updateStatusBadge(isPaused, activeTab);
    social.resetDialogue();
    resetMarketNpc();
    resetResearchNpc();
  });
}

// 绑定全局 HUD、侧边栏、画布、设施面板、统一交易区、研究所与子页面交互事件
bindHudEvents({
  onTogglePause: togglePause,
  onToggleSpeed: toggleSpeed,
  onOpenResetModal: openResetModal,
  onSwitchTab: switchTab,
});

bindSidebarEvents({
  onRotate: rotateDir,
  onSelectCategory: selectCategory,
  onSelectTool: selectTool,
  onSelectFacility: () => {
    switchTab("facilities");
    showToast("🏗️ 已前往【工坊设施】，请选择空闲槽位部署", "teal");
  },
  onLockedToolClick: (reqName) => {
    showToast(`🔒 尚未解锁，请先在【研究所】研发【${reqName}】`, "rose");
  },
  onOpenClearModal: openClearModal,
});

bindCanvasAndKeyboardInput(canvas, {
  onPlace: handlePlace,
  onRightClickDemolish: handleDemolish,
  onHoverChange: (pos) => {
    hoverCell = pos;
    if (pos) {
      updateInspector(state, pos.x, pos.y);
    }
  },
  isDraggableTool: () =>
    selectedTool === "conveyor" || selectedTool === "fast_conveyor" || selectedTool === "demolish",
  onTogglePause: togglePause,
  onRotate: rotateDir,
  onCancel: handleCancel,
});

tilePopup.bindEvents({
  onBindRawInput: (mx, my, itemId) => {
    if (bindRawInputItem(state, mx, my, itemId)) {
      if (itemId) {
        showToast(`📥 原料进口已绑定【${ITEMS[itemId].name}】`, "teal");
      } else {
        showToast("📥 原料进口已解绑", "amber");
      }
      tilePopup.render(state);
      if (hoverCell) updateInspector(state, hoverCell.x, hoverCell.y);
    }
  },
  onSetRawFeedMode: (mx, my, mode, targetAmount) => {
    if (setRawInputFeedConfig(state, mx, my, mode, targetAmount)) {
      if (mode === "infinite") {
        showToast("♾️ 已切换为【无限投放】模式", "teal");
      } else {
        showToast(`🎯 已设置【定量投放】：${targetAmount ?? 10} 个`, "amber");
      }
      tilePopup.render(state);
      if (hoverCell) updateInspector(state, hoverCell.x, hoverCell.y);
    }
  },
  onLoadFurnace: (mx, my) => {
    const res = loadManualFurnace(state, mx, my);
    if (res.ok) {
      showToast("🔥 已投入 1 铁矿 + 1 煤炭，开始 3 秒冶炼！", "amber");
      updateHUD(state, isPaused);
      refreshOverlays();
    } else if (res.reason === "missing_both") {
      showToast("缺少铁矿与煤炭，请先在【交易区】采购！", "rose");
    } else if (res.reason === "missing_iron") {
      showToast("铁矿不足（需要 1 铁矿）", "rose");
    } else if (res.reason === "missing_coal") {
      showToast("煤炭不足（需要 1 煤炭）", "rose");
    }
  },
  onCollectFurnace: (mx, my) => {
    const res = collectManualFurnace(state, mx, my, Date.now());
    if (res.ok) {
      showToast(`🔩 已取出 ${res.qty} × ${ITEMS[res.itemId].name} 存入全局仓库！`, "teal");
      updateHUD(state, isPaused);
      refreshOverlays();
    } else if (res.reason === "warehouse_full") {
      showToast("仓库已满，请先出售货物或在【工坊设施】扩容！", "rose");
    }
  },
});

bindFacilitiesEvents({
  onBuild: (zone, slotIndex, facilityId) => {
    const res = buildFacility(state, zone, slotIndex, facilityId);
    if (res.ok) {
      const def = FACILITIES[facilityId];
      showToast(`🏗️ 已建造【${def.name}】（-${def.cost}G）`, "teal");
      updateHUD(state, isPaused);
      renderFacilities(state);
      refreshOverlays();
    } else if (res.reason === "locked") {
      const reqName = res.requiredTech ? TECHS[res.requiredTech].name : "前置科技";
      showToast(`🔒 尚未解锁，请先研发【${reqName}】`, "rose");
    } else if (res.reason === "insufficient_gold") {
      showToast(`资金不足，需要 ${res.requiredGold}G`, "rose");
    }
  },
  onUpgrade: (zone, slotIndex) => {
    const res = upgradeFacility(state, zone, slotIndex);
    if (res.ok) {
      const def = FACILITIES[res.facilityId];
      showToast(`⬆️ 已升级为【${def.name}】（-${res.cost}G）`, "amber");
      updateHUD(state, isPaused);
      renderFacilities(state);
      refreshOverlays();
    } else if (res.reason === "locked") {
      const reqName = res.requiredTech ? TECHS[res.requiredTech].name : "仓储扩容";
      showToast(`🔒 需先研发【${reqName}】方可升级`, "rose");
    } else if (res.reason === "insufficient_gold") {
      showToast(`资金不足，升级需要 ${res.requiredGold}G`, "rose");
    }
  },
  onRemove: (zone, slotIndex) => {
    const res = removeFacility(state, zone, slotIndex);
    if (res.removed) {
      showToast(`♻️ 已拆除工坊设施，返还 ${res.refund}G`, "amber");
      updateHUD(state, isPaused);
      renderFacilities(state);
      refreshOverlays();
    }
  },
});

bindMarketEvents({
  onBuyRaw: (itemId, count) => {
    const res = buyRawMaterial(state, itemId, count);
    if (res.ok) {
      showToast(`🛒 购入 ${res.qty} × ${ITEMS[itemId].name}（-${res.cost}G）`, "teal");
      onMarketTradeSuccess("buy", `购入 ${res.qty}×${ITEMS[itemId].name}（-${res.cost}G）`);
      updateHUD(state, isPaused);
      renderMarket(state);
      refreshOverlays();
    } else if (res.reason === "locked") {
      const reqName = res.requiredTech ? TECHS[res.requiredTech].name : "机械组装";
      showToast(`🔒 尚未解锁采购，请先研发【${reqName}】`, "rose");
      onMarketTradeBlocked("locked", ITEMS[itemId].name);
    } else if (res.reason === "warehouse_full") {
      showToast("全局仓库已满，无法继续购入！", "rose");
      onMarketTradeBlocked("warehouse_full", ITEMS[itemId].name);
    } else if (res.reason === "insufficient_gold") {
      showToast("资金不足，无法购入！", "rose");
      onMarketTradeBlocked("insufficient_gold", ITEMS[itemId].name);
    }
  },
  onSellItem: (itemId, count) => {
    const earned = sellItem(state, itemId, count);
    if (earned > 0) {
      onMarketTradeSuccess("sell", `售出【${ITEMS[itemId].name}】入账 +${earned}G`);
      updateHUD(state, isPaused);
      renderMarket(state);
      refreshOverlays();
    } else {
      showToast(`仓库中【${ITEMS[itemId].name}】库存不足，无法出售！`, "rose");
      onMarketTradeBlocked("insufficient_stock", ITEMS[itemId].name);
    }
  },
  onSellAll: () => {
    const { earn } = sellAllItems(state);
    if (earn > 0) {
      showToast(`💰 一键清仓成功！获得 ${earn}G，仓库空间已释放`, "amber");
      onMarketTradeSuccess("sell_all", `一键清仓入账 +${earn}G`);
      updateHUD(state, isPaused);
      renderMarket(state);
      refreshOverlays();
    } else {
      showToast("仓库当前为空", "rose");
      onMarketTradeBlocked("empty_warehouse");
    }
  },
});

bindContractsEvents({
  onToggleContract: (id, active) => {
    const note = toggleContract(state, id, active);
    if (note) showToast(note.message, note.level);
    renderContracts(state);
  },
  onBuyPlot: (id) => {
    const note = buyPlot(state, id);
    if (note) {
      showToast(note.message, note.level);
      updateHUD(state, isPaused);
      renderContracts(state);
    }
  },
  onGotoResearch: () => switchTab("research"),
});

bindResearchEvents({
  onStartResearch: (id) => {
    const res = startResearch(state, id);
    if (res.ok) {
      showToast(`🔬 已启动研发【${res.tech.name}】（耗时 ${res.tech.durationSec} 秒）`, "amber");
      onResearchStarted(res.tech.name);
      updateHUD(state, isPaused);
      renderResearch(state, isPaused);
      refreshOverlays();
    } else if (res.reason === "already_researching") {
      showToast("研究所同时仅限研发 1 项，请等待当前研发完成！", "rose");
    } else if (res.reason === "missing_prereq") {
      showToast("前置科技尚未完成！", "rose");
    } else if (res.reason === "insufficient_gold") {
      showToast(`资金不足，需要 ${res.requiredGold}G`, "rose");
    } else if (res.reason === "insufficient_items") {
      const name = res.missingItemId ? ITEMS[res.missingItemId].name : "所需物资";
      showToast(`仓库中【${name}】数量不足！`, "rose");
    }
  },
});

social.bindEvents({
  onChat: () => {
    const res = npcChatAction(state);
    if (!res.ok) {
      showToast("☕ 本月日常闲聊次数已用完，请等待跨月后刷新", "amber");
      social.onEnterSocial(state);
      social.renderSocial(state);
      return;
    }
    social.say(res.line.text, res.line.expr);
    social.renderSocial(state);
  },
  onMarketTip: () => {
    social.showMarketTip();
  },
  onGift: (itemId) => {
    const res = npcGiftAction(state, itemId);
    if (!res.gifted) return;
    social.say(res.replyText, "happy");
    updateHUD(state, isPaused);
    social.renderSocial(state);
  },
});

toggleToolboxBtn.addEventListener("click", () => {
  isToolboxCollapsed = !isToolboxCollapsed;
  toolboxEl.classList.toggle("build-tray-collapsed", isToolboxCollapsed);
  prodViewEl.classList.toggle("prod-stage-tray-collapsed", isToolboxCollapsed);
  toggleToolboxBtn.textContent = isToolboxCollapsed ? "▲ 展开建造托盘" : "▼ 收起建造托盘";
  toggleToolboxBtn.setAttribute("aria-expanded", isToolboxCollapsed ? "false" : "true");
  hideToolTooltip();
  fitFactoryCanvas();
  setTimeout(() => {
    fitFactoryCanvas();
    tilePopup.reposition();
  }, 240);
});

canvasStageEl.addEventListener("transitionend", (e) => {
  if (e.propertyName === "padding-bottom" || e.propertyName === "padding-top") {
    fitFactoryCanvas();
    tilePopup.reposition();
  }
});

window.addEventListener("resize", () => {
  if (activeTab === "production") {
    fitFactoryCanvas();
    tilePopup.reposition();
  } else if (activeTab === "research") {
    redrawTechTreeLines(state);
  }
});

// 100ms 后台主循环（与 Canvas 渲染完全独立）
let uiTick = 0;
setInterval(() => {
  if (isPaused) return;
  const prevActiveTechId = state.activeResearch?.techId ?? null;
  const notifications = advanceGameTick(state, TICK_INTERVAL_MS, speedMult, Date.now());
  for (const note of notifications) {
    showToast(note.message, note.level);
  }

  const completedTechCount = getCompletedTechCount(state);
  if (completedTechCount !== lastCompletedTechCount) {
    lastCompletedTechCount = completedTechCount;
    if (prevActiveTechId) {
      onResearchCompleted(TECHS[prevActiveTechId].name);
    }
    renderToolList(state, activeCat, selectedTool);
    updateHUD(state, isPaused);
    refreshActiveTab();
    refreshOverlays();
  }

  uiTick += 1;
  if (uiTick % HUD_TICK_MODULO === 0) {
    updateHUD(state, isPaused);
    refreshOverlays();
  }
  if (uiTick % TAB_TICK_MODULO === 0) refreshActiveTab();
}, TICK_INTERVAL_MS);

// 初始化界面并启动生产区渲染循环
initMarketScene();
initResearchScene();
updateNavTabs(activeNav);
renderCategoryTabs(activeCat);
renderToolList(state, activeCat, selectedTool);
updateDirIndicator(currentDir);
updatePauseButton(isPaused);
updateSpeedButton(speedMult);
updateHUD(state, isPaused);
updateStatusBadge(isPaused, activeTab);
fitFactoryCanvas();
requestAnimationFrame(() => fitFactoryCanvas());
renderController.start();
