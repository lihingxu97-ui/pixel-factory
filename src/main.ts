import { clearAllBuildings, placeBuilding, removeBuildingAt } from "./core/grid";
import { advanceGameTick } from "./core/simulation";
import { createStarterGameState } from "./core/state";
import type { Direction, GridPos, SpeedMultiplier, TabId } from "./core/types";
import {
  buyPlot,
  buyTech,
  npcChatAction,
  npcGiftAction,
  sellAllItems,
  sellItem,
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
import { createCanvasRenderController } from "./render/renderLoop";
import { bindCanvasAndKeyboardInput } from "./ui/canvasInput";
import { bindContractsEvents, renderContracts } from "./ui/contracts";
import { createModalController, showToast } from "./ui/dialog";
import { getEl } from "./ui/dom";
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
import { createSocialController } from "./ui/social";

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
  if (activeTab === "market") renderMarket(state);
  else if (activeTab === "contracts") renderContracts(state);
  else if (activeTab === "research") renderResearch(state);
  else if (activeTab === "social") social.renderSocial(state);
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

function handlePlace(x: number, y: number, isDrag: boolean): void {
  if (selectedTool === "demolish") {
    if (removeBuildingAt(state, x, y)) {
      updateHUD(state);
      updateInspector(state, x, y);
    }
    return;
  }

  const res = placeBuilding(state, selectedTool, x, y, currentDir);
  if (!res.placed) {
    if (res.reason === "insufficient_gold" && !isDrag) {
      showToast(`资金不足，需要 ${res.requiredGold}G`, "rose");
    }
    return;
  }

  updateHUD(state);
  updateInspector(state, x, y);
}

function openClearModal(): void {
  modal.openModal("清空工厂画布", "确定要拆除网格上所有建筑并 100% 返还造价吗？", () => {
    clearAllBuildings(state);
    updateHUD(state);
    if (hoverCell) {
      updateInspector(state, hoverCell.x, hoverCell.y);
    }
  });
}

function openResetModal(): void {
  modal.openModal("重置 v0.3 游戏", "确定要清空当前进度并重新开始吗？", () => {
    state = createStarterGameState();
    isPaused = false;
    updatePauseButton(isPaused);
    updateHUD(state);
    renderCategoryTabs(activeCat);
    renderToolList(activeCat, selectedTool);
    refreshActiveTab();
    updateStatusBadge(isPaused, activeTab);
    social.resetDialogue();
  });
}

// 绑定全局 HUD、侧边栏、画布与子页面交互事件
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
  onOpenClearModal: openClearModal,
});

bindCanvasAndKeyboardInput(canvas, {
  onPlace: handlePlace,
  onRightClickDemolish: (x, y) => {
    if (removeBuildingAt(state, x, y)) {
      updateHUD(state);
      updateInspector(state, x, y);
    }
  },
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

bindMarketEvents({
  onSellItem: (itemId, count) => {
    if (sellItem(state, itemId, count) > 0) {
      updateHUD(state);
      renderMarket(state);
    }
  },
  onSellAll: () => {
    const { earn } = sellAllItems(state);
    if (earn > 0) {
      showToast(`💰 一键清仓成功！获得 ${earn}G，仓库空间已释放`, "amber");
      updateHUD(state);
      renderMarket(state);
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
  if (uiTick % HUD_TICK_MODULO === 0) updateHUD(state);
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
