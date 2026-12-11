import type { GameState } from "../core/types";
import { getNpcLevelInfo } from "../core/warehouse";
import { NPC_TYPEWRITER_MS } from "../data/config";
import { NPC_GIFTS, NPC_LINES, type NpcExpression, type NpcGiftConfig } from "../data/npc";
import { getEl } from "./dom";

const EXPRESSIONS: readonly NpcExpression[] = ["smile", "happy", "surprised"];

/**
 * 商会客厅 NPC 对话与表情控制器
 */
export interface SocialController {
  say(text: string, expr?: NpcExpression): void;
  renderSocial(state: GameState): void;
  resetDialogue(): void;
  bindEvents(handlers: {
    onChat: () => void;
    onGift: (itemId: NpcGiftConfig["itemId"]) => void;
  }): void;
}

/**
 * 创建商会代表林溪 UI 控制器（含打字机动画与三种表情切换）
 */
export function createSocialController(): SocialController {
  let typeTimer: ReturnType<typeof setInterval> | null = null;
  let hasStartedDialogue = false;

  const setExpr = (expr: NpcExpression): void => {
    for (const k of EXPRESSIONS) {
      getEl(`expr-${k}`).classList.toggle("hidden", k !== expr);
    }
  };

  const say = (text: string, expr: NpcExpression = "smile"): void => {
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

  return {
    say,
    renderSocial(state: GameState): void {
      const { lv, goal, pct } = getNpcLevelInfo(state.npc.affection);
      getEl("npc-lv").textContent = `好感度 Lv.${lv}`;
      getEl("npc-bar").style.width = `${pct}%`;
      getEl("npc-pts").textContent = `${state.npc.affection} / ${goal}`;
      getEl<HTMLButtonElement>("btn-gift-gear").disabled =
        (state.warehouse.gear || 0) < NPC_GIFTS.gear.need;
      getEl<HTMLButtonElement>("btn-gift-mech").disabled =
        (state.warehouse.precision_mech || 0) < NPC_GIFTS.precision_mech.need;

      if (!hasStartedDialogue) {
        say(NPC_LINES[0].text, "smile");
      }
    },
    resetDialogue(): void {
      hasStartedDialogue = false;
      if (typeTimer !== null) {
        clearInterval(typeTimer);
        typeTimer = null;
      }
      setExpr("smile");
      getEl("npc-dialogue").textContent = "";
    },
    bindEvents(handlers): void {
      getEl("btn-npc-chat").addEventListener("click", handlers.onChat);
      getEl("btn-gift-gear").addEventListener("click", () => handlers.onGift("gear"));
      getEl("btn-gift-mech").addEventListener("click", () => handlers.onGift("precision_mech"));
    },
  };
}
