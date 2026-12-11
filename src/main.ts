import { buildFacility, removeFacility } from "./core/facilities";
import { clearAllBuildings, getMasterAt, placeBuilding, removeBuildingAt } from "./core/grid";
import {
  advanceGameTick,
  bindRawInputItem,
  collectManualFurnace,
  loadManualFurnace,
} from "./core/simulation";
import { createStarterGameState } from "./core/state";
import type { Direction, GridPos, SpeedMultiplier, TabId } from "./core/types";
import {
  buyPlot,
  buySimpleMarketItem,
  buyTech,
  npcChatAction,
  npcGiftAction,
  sellAllItems,
  sellItem,
  sellSimpleMarketItem,
  toggleContract,
} from "./core/warehouse";
import type { BuildingCategory, ToolId } from "./data/buildings";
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
import { createCanvasRenderController } from "./render/renderLoop";
import { bindCanvasAndKeyboardInput } from "./ui/canvasInput";
import { bindContractsEvents, renderContracts } from "./ui/contracts";
import { createModalController, showToast } from "./ui/dialog";
import { getEl } from "./ui/dom";
import { bindFacilitiesEvents, renderFacilities } from "./ui/facilities";
import {
  bindHudEvents,
  updateHUD,
  updateNavTabs,
  updatePauseButton,
  updateSpeedButton,
  updateStatusBadge,
} from "./ui/hud";
import { bindMarketEvents, renderMarket } from "./ui/market";
import { bindResearchEvents, renderResearch } from "./ui/research";
import {
  bindSidebarEvents,
  renderCategoryTabs,
  renderToolList,
  updateDirIndicator,
  updateInspector,
} from "./ui/sidebar";
import { createSimpleMarketController } from "./ui/simpleMarket";
import { createSocialController } from "./ui/social";
import { createTilePopupController } from "./ui/tilePopup";

const canvas = getEl<HTMLCanvasElement>("factory-canvas");
const ctx = canvas.getContext("2d");
if (!ctx) {
  throw new Error("2D canvas context is unavailable");
}
canvas.width = GRID_W * TILE_SIZE;
canvas.height = GRID_H * TILE_SIZE;

// 核心状态与 UI 运行态
let state = createStarterGameState();
let activeTab: TabId = "production";
let activeCat: BuildingCategory = "io";
let selectedTool: ToolId = "conveyor";
let currentDir: Direction = 1;
let isPaused = false;
let speedMult: SpeedMultiplier = 1;
let hoverCell: GridPos | null = null;

const modal = createModalController();
const social = createSocialController();
const simpleMarket = createSimpleMarketController();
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

function refreshActiveTab(): void {
  if (activeTab === "facilities") renderFacilities(state);
  else if (activeTab === "market") renderMarket(state);
  else if (activeTab === "contracts") renderContracts(state);
  else if (activeTab === "research") renderResearch(state);
  else if (activeTab === "social") social.renderSocial(state);
}

function refreshOverlays(): void {
  if (simpleMarket.isOpen()) {
    simpleMarket.render(state);
  }
  if (tilePopup.getTarget()) {
    tilePopup.render(state);
  }
}

function switchTab(tab: TabId): void {
  activeTab = tab;
  updateNavTabs(activeTab);
  if (tab === "production") {
    renderController.start();
    updateStatusBadge(isPaused, activeTab);
  } else {
    renderController.stop();
    updateStatusBadge(isPaused, activeTab);
    refreshActiveTab();
  }
}

function togglePause(): void {
  isPaused = !isPaused;
  updatePauseButton(isPaused);
  updateStatusBadge(isPaused, activeTab);
}

function toggleSpeed(): void {
  speedMult = speedMult === 1 ? 2 : 1;
  updateSpeedButton(speedMult);
}

function rotateDir(): void {
  currentDir = ((currentDir + 1) % 4) as Direction;
  updateDirIndicator(currentDir);
}

function selectCategory(cat: BuildingCategory): void {
  activeCat = cat;
  renderCategoryTabs(activeCat);
  renderToolList(activeCat, selectedTool);
}

function selectTool(tool: ToolId): void {
  selectedTool = tool;
  renderToolList(activeCat, selectedTool);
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
    updateHUD(state);
    updateInspector(state, x, y);
    refreshOverlays();
  }
}

function handlePlace(x: number, y: number, isDrag: boolean): void {
  if (selectedTool === "demolish") {
    handleDemolish(x, y);
    return;
  }

  // 非拖拽单击已存在的手动土炉或原料进口时，直接打开快捷操作菜单
  if (!isDrag) {
    const existing = getMasterAt(state.grid, x, y);
    if (existing && (existing.type === "manual_furnace" || existing.type === "raw_input")) {
      tilePopup.open(existing.mx, existing.my, state);
      updateInspector(state, x, y);
      return;
    }
  }

  const res = placeBuilding(state, selectedTool, x, y, currentDir);
  if (!res.placed) {
    if (res.reason === "insufficient_gold" && !isDrag) {
      showToast(`资金不足，需要 ${res.requiredGold}G`, "rose");
    }
    return;
  }

  // 新放置原料进口或手动土炉时立即弹出快捷菜单方便配置/操作
  if (!isDrag && (selectedTool === "raw_input" || selectedTool === "manual_furnace")) {
    tilePopup.open(res.master.mx, res.master.my, state);
  }

  updateHUD(state);
  updateInspector(state, x, y);
  refreshOverlays();
}

function openClearModal(): void {
  modal.openModal("清空工厂画布", "确定要拆除网格上所有建筑并 100% 返还造价吗？", () => {
    clearAllBuildings(state);
    tilePopup.close();
    updateHUD(state);
    refreshOverlays();
    if (hoverCell) {
      updateInspector(state, hoverCell.x, hoverCell.y);
    }
  });
}

function openResetModal(): void {
  modal.openModal("重置 v0.4 游戏", "确定要清空当前进度并重新开始吗？", () => {
    state = createStarterGameState();
    isPaused = false;
    tilePopup.close();
    simpleMarket.close();
    updatePauseButton(isPaused);
    updateHUD(state);
    renderCategoryTabs(activeCat);
    renderToolList(activeCat, selectedTool);
    refreshActiveTab();
    updateStatusBadge(isPaused, activeTab);
    social.resetDialogue();
  });
}

// 绑定全局 HUD、侧边栏、画布、设施面板、简易集市与子页面交互事件
bindHudEvents({
  onTogglePause: togglePause,
  onToggleSpeed: toggleSpeed,
  onOpenResetModal: openResetModal,
  onOpenSimpleMarket: () => simpleMarket.open(state),
  onSwitchTab: switchTab,
});

bindSidebarEvents({
  onRotate: rotateDir,
  onSelectCategory: selectCategory,
  onSelectTool: selectTool,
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
  isDraggableTool: () => selectedTool === "conveyor" || selectedTool === "demolish",
  onTogglePause: togglePause,
  onRotate: rotateDir,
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
  onLoadFurnace: (mx, my) => {
    const res = loadManualFurnace(state, mx, my);
    if (res.ok) {
      showToast("🔥 已投入 1 铁矿 + 1 煤炭，开始 3 秒冶炼！", "amber");
      updateHUD(state);
      tilePopup.render(state);
      refreshOverlays();
    } else if (res.reason === "missing_both") {
      showToast("缺少铁矿与煤炭，请先在【简易集市】购买！", "rose");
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
      updateHUD(state);
      tilePopup.render(state);
      refreshOverlays();
    } else if (res.reason === "warehouse_full") {
      showToast("仓库已满，请先出售货物或在【工坊设施】扩容！", "rose");
    }
  },
});

simpleMarket.bindEvents({
  onBuy: (itemId, qty) => {
    const res = buySimpleMarketItem(state, itemId, qty);
    if (res.ok) {
      showToast(`🏪 购入 ${res.qty} × ${ITEMS[itemId].name}（-${res.cost}G）`, "teal");
      updateHUD(state);
      simpleMarket.render(state);
      refreshActiveTab();
      if (tilePopup.getTarget()) tilePopup.render(state);
    } else if (res.reason === "warehouse_full") {
      showToast("全局仓库已满，无法继续买入！", "rose");
    } else if (res.reason === "insufficient_gold") {
      showToast("资金不足，无法买入！", "rose");
    }
  },
  onSell: (itemId, qty) => {
    const res = sellSimpleMarketItem(state, itemId, qty);
    if (res.qty > 0) {
      showToast(`💰 卖出 ${res.qty} × ${ITEMS[itemId].name}（+${res.earn}G）`, "amber");
      updateHUD(state);
      simpleMarket.render(state);
      refreshActiveTab();
      if (tilePopup.getTarget()) tilePopup.render(state);
    }
  },
});

bindFacilitiesEvents({
  onBuild: (zone, slotIndex, facilityId) => {
    const res = buildFacility(state, zone, slotIndex, facilityId);
    if (res.ok) {
      const def = FACILITIES[facilityId];
      showToast(`🏗️ 已建造【${def.name}】（-${def.cost}G）`, "teal");
      updateHUD(state);
      renderFacilities(state);
      refreshOverlays();
    } else if (res.reason === "insufficient_gold") {
      showToast(`资金不足，需要 ${res.requiredGold}G`, "rose");
    }
  },
  onRemove: (zone, slotIndex) => {
    const res = removeFacility(state, zone, slotIndex);
    if (res.removed) {
      showToast(`♻️ 已拆除工坊设施，返还 ${res.refund}G`, "amber");
      updateHUD(state);
      renderFacilities(state);
      refreshOverlays();
    }
  },
});

bindMarketEvents({
  onSellItem: (itemId, count) => {
    if (sellItem(state, itemId, count) > 0) {
      updateHUD(state);
      renderMarket(state);
      refreshOverlays();
    }
  },
  onSellAll: () => {
    const { earn } = sellAllItems(state);
    if (earn > 0) {
      showToast(`💰 一键清仓成功！获得 ${earn}G，仓库空间已释放`, "amber");
      updateHUD(state);
      renderMarket(state);
      refreshOverlays();
    } else {
      showToast("仓库当前为空", "rose");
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
      updateHUD(state);
      renderContracts(state);
    }
  },
});

bindResearchEvents({
  onBuyTech: (id) => {
    const note = buyTech(state, id);
    if (note) {
      showToast(note.message, note.level);
      updateHUD(state);
      renderResearch(state);
    }
  },
});

social.bindEvents({
  onChat: () => {
    const line = npcChatAction(state);
    social.say(line.text, line.expr);
    social.renderSocial(state);
  },
  onGift: (itemId) => {
    const res = npcGiftAction(state, itemId);
    if (!res.gifted) return;
    social.say(res.replyText, "happy");
    updateHUD(state);
    social.renderSocial(state);
  },
});

// 100ms 后台主循环（与 Canvas 渲染完全独立）
let uiTick = 0;
setInterval(() => {
  if (isPaused) return;
  const notifications = advanceGameTick(state, TICK_INTERVAL_MS, speedMult, Date.now());
  for (const note of notifications) {
    showToast(note.message, note.level);
  }

  uiTick += 1;
  if (uiTick % HUD_TICK_MODULO === 0) {
    updateHUD(state);
    refreshOverlays();
  }
  if (uiTick % TAB_TICK_MODULO === 0) refreshActiveTab();
}, TICK_INTERVAL_MS);

// 初始化界面并启动生产区渲染循环
renderCategoryTabs(activeCat);
renderToolList(activeCat, selectedTool);
updateDirIndicator(currentDir);
updatePauseButton(isPaused);
updateSpeedButton(speedMult);
updateHUD(state);
updateStatusBadge(isPaused, activeTab);
renderController.start();
