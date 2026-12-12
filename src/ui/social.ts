import type { GameState } from "../core/types";
import { getNpcLevelInfo } from "../core/warehouse";
import { NPC_TYPEWRITER_MS, SECONDS_PER_MONTH } from "../data/config";
import {
  NPC_GIFTS,
  NPC_GREETING,
  NPC_MARKET_TIPS,
  NPC_PORTRAITS,
  type NpcExpression,
  type NpcGiftConfig,
} from "../data/npc";
import { getEl } from "./dom";

/**
 * 商会客厅 NPC 对话与立绘表情控制器
 */
export interface SocialController {
  say(text: string, expr?: NpcExpression): void;
  showMarketTip(): void;
  onEnterSocial(state: GameState): void;
  renderSocial(state: GameState): void;
  resetDialogue(): void;
  bindEvents(handlers: {
    onChat: () => void;
    onMarketTip: () => void;
    onGift: (itemId: NpcGiftConfig["itemId"]) => void;
  }): void;
}

/**
 * 创建商会代表林溪 UI 控制器（外置立绘路径注入、表情切换与按月冷却闲聊按钮）
 */
export function createSocialController(): SocialController {
  let typeTimer: ReturnType<typeof setInterval> | null = null;
  let hasStartedDialogue = false;
  let currentExpr: NpcExpression = "normal";
  let tipIdx = 0;
  let wasOnCooldown = false;

  const preloadedPortraits: HTMLImageElement[] = [];
  let hasPreloaded = false;

  // 延迟预加载三种立绘并保留引用，避免启动时并发拉取且确保切换表情无闪烁
  const preloadPortraitsOnce = (): void => {
    if (hasPreloaded) return;
    hasPreloaded = true;
    for (const url of Object.values(NPC_PORTRAITS)) {
      const preloader = new Image();
      preloader.decoding = "async";
      preloader.src = url;
      preloadedPortraits.push(preloader);
    }
  };

  const setExpr = (expr: NpcExpression): void => {
    const img = getEl<HTMLImageElement>("npc-portrait");
    const nextSrc = NPC_PORTRAITS[expr];
    if (currentExpr !== expr || !img.getAttribute("src")) {
      currentExpr = expr;
      img.src = nextSrc;
    }
  };

  const say = (text: string, expr: NpcExpression = "normal"): void => {
    hasStartedDialogue = true;
    setExpr(expr);
    const el = getEl("npc-dialogue");
    if (typeTimer !== null) {
      clearInterval(typeTimer);
      typeTimer = null;
    }
    el.textContent = "";
    let i = 0;
    typeTimer = setInterval(() => {
      el.textContent += text[i++];
      if (i >= text.length && typeTimer !== null) {
        clearInterval(typeTimer);
        typeTimer = null;
      }
    }, NPC_TYPEWRITER_MS);
  };

  setExpr("normal");

  return {
    say,
    showMarketTip(): void {
      const tip = NPC_MARKET_TIPS[tipIdx % NPC_MARKET_TIPS.length];
      tipIdx += 1;
      say(tip, "thinking");
    },
    onEnterSocial(state: GameState): void {
      preloadPortraitsOnce();
      if (state.npc.chattedThisMonth) {
        setExpr("thinking");
      } else if (currentExpr === "thinking") {
        setExpr("normal");
      }
    },
    renderSocial(state: GameState): void {
      preloadPortraitsOnce();
      const { lv, goal, pct } = getNpcLevelInfo(state.npc.affection);
      getEl("npc-lv").textContent = `好感度 Lv.${lv}`;
      getEl("npc-bar").style.width = `${pct}%`;
      getEl("npc-pts").textContent = `${state.npc.affection} / ${goal}`;

      const chatBtn = getEl<HTMLButtonElement>("btn-npc-chat");
      if (state.npc.chattedThisMonth) {
        const remSec = Math.max(1, Math.ceil(SECONDS_PER_MONTH - state.monthProg));
        chatBtn.disabled = true;
        chatBtn.textContent = `☕ 本月已闲聊 (${remSec}s 后刷新)`;
      } else {
        chatBtn.disabled = false;
        chatBtn.textContent = "☕ 日常闲聊 (+8 好感)";
      }

      getEl<HTMLButtonElement>("btn-gift-gear").disabled =
        (state.warehouse.gear || 0) < NPC_GIFTS.gear.need;
      getEl<HTMLButtonElement>("btn-gift-mech").disabled =
        (state.warehouse.precision_mech || 0) < NPC_GIFTS.precision_mech.need;

      if (!hasStartedDialogue) {
        say(NPC_GREETING.text, state.npc.chattedThisMonth ? "thinking" : NPC_GREETING.expr);
      } else if (wasOnCooldown && !state.npc.chattedThisMonth) {
        setExpr("normal");
      }
      wasOnCooldown = state.npc.chattedThisMonth;
    },
    resetDialogue(): void {
      hasStartedDialogue = false;
      tipIdx = 0;
      wasOnCooldown = false;
      if (typeTimer !== null) {
        clearInterval(typeTimer);
        typeTimer = null;
      }
      setExpr("normal");
      getEl("npc-dialogue").textContent = "";
    },
    bindEvents(handlers): void {
      getEl("btn-npc-chat").addEventListener("click", handlers.onChat);
      getEl("btn-npc-tip").addEventListener("click", handlers.onMarketTip);
      getEl("btn-gift-gear").addEventListener("click", () => handlers.onGift("gear"));
      getEl("btn-gift-mech").addEventListener("click", () => handlers.onGift("precision_mech"));
    },
  };
}
