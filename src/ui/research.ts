import { areTechPrereqsMet, canAffordTech, getTechStatus } from "../core/research";
import type { GameState } from "../core/types";
import { ITEMS, type ItemId } from "../data/items";
import { NPC_PROFILES, type NpcExpression } from "../data/npc";
import { TECH_BRANCHES, TECH_LIST, TECHS, type TechDef, type TechId } from "../data/techs";
import { getEl } from "./dom";

const SHEN_PROFILE = NPC_PROFILES.shen;

interface TechNodeRefs {
  readonly def: TechDef;
  readonly card: HTMLDivElement;
  readonly badgeEl: HTMLSpanElement;
  readonly goldPill: HTMLSpanElement;
  readonly itemPills: readonly {
    readonly itemId: ItemId;
    readonly qty: number;
    readonly el: HTMLSpanElement;
  }[];
  readonly progWrap: HTMLDivElement;
  readonly progFill: HTMLDivElement;
  readonly btn: HTMLButtonElement;
}

const SVG_NS = "http://www.w3.org/2000/svg";

let cachedGrid: HTMLElement | null = null;
let cachedNodes = new Map<TechId, TechNodeRefs>();
let lastEdgeSig = "";

let researchNpcInitialized = false;
let researchPreloaded = false;
let researchNpcExpr: NpcExpression = "normal";
let shenHappyIdx = 0;
let shenThinkingIdx = 0;
let happyHoldUntil = 0;
let celebratedTechName: string | null = null;
let lastThinkingTechId: TechId | null = null;
const preloadedResearchAssets: HTMLImageElement[] = [];

function preloadResearchAssetsOnce(): void {
  if (researchPreloaded) return;
  researchPreloaded = true;
  for (const url of [SHEN_PROFILE.background, ...Object.values(SHEN_PROFILE.portraits)]) {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    preloadedResearchAssets.push(img);
  }
}

function setResearchNpcState(expr: NpcExpression, moodLabel: string, line: string): void {
  const img = getEl<HTMLImageElement>("research-npc-portrait");
  const nextSrc = SHEN_PROFILE.portraits[expr];
  if (researchNpcExpr !== expr || !img.getAttribute("src")) {
    researchNpcExpr = expr;
    img.src = nextSrc;
  }

  const moodEl = getEl("research-npc-mood");
  moodEl.className = `slot-badge mono npc-mood-${expr}`;
  moodEl.textContent = moodLabel;

  getEl("research-npc-line").textContent = line;
}

function syncResearchNpc(state: GameState, isPaused: boolean): void {
  initResearchScene();
  if (state.activeResearch) {
    const activeDef = TECHS[state.activeResearch.techId];
    const remSec = Math.max(
      0,
      Math.ceil((state.activeResearch.durationMs - state.activeResearch.elapsedMs) / 1000),
    );
    if (lastThinkingTechId !== state.activeResearch.techId) {
      lastThinkingTechId = state.activeResearch.techId;
      shenThinkingIdx += 1;
    }
    if (Date.now() < happyHoldUntil) {
      return;
    }
    const tips = SHEN_PROFILE.thinkingLines;
    const tip = tips[(shenThinkingIdx - 1 + tips.length) % tips.length];
    const statusText = isPaused
      ? `课题【${activeDef.name}】研发已暂停（剩余 ${remSec}s）。`
      : `正在推演【${activeDef.name}】（剩余 ${remSec}s）——`;
    setResearchNpcState("thinking", isPaused ? "已暂停" : "推演中", `${statusText}${tip}`);
    return;
  }

  lastThinkingTechId = null;
  if (celebratedTechName) {
    return;
  }
  setResearchNpcState("normal", "待命中", SHEN_PROFILE.defaultLine);
}

/**
 * 初始化【研究所】背景图与学者沈知微档案，严禁在 HTML 硬编码路径
 */
export function initResearchScene(): void {
  if (researchNpcInitialized) return;
  researchNpcInitialized = true;
  getEl("view-research").style.setProperty("--scene-bg", `url("${SHEN_PROFILE.background}")`);
  getEl("research-npc-title").textContent = SHEN_PROFILE.title;
  getEl("research-npc-name").textContent = SHEN_PROFILE.name;
  getEl("research-npc-en").textContent = SHEN_PROFILE.englishName;
  setResearchNpcState("normal", "待命中", SHEN_PROFILE.defaultLine);
}

/**
 * 切入【研究所】时触发资源预加载并按当前研发状态同步表情
 */
export function onEnterResearch(state: GameState, isPaused: boolean): void {
  initResearchScene();
  preloadResearchAssetsOnce();
  syncResearchNpc(state, isPaused);
}

/**
 * 新启动研发回调：切换沈知微为开心立绘保持短时展示，随后进入倒计时思考态
 */
export function onResearchStarted(techName: string): void {
  initResearchScene();
  celebratedTechName = null;
  happyHoldUntil = Date.now() + 2500;
  const line = SHEN_PROFILE.happyLines[shenHappyIdx % SHEN_PROFILE.happyLines.length];
  shenHappyIdx += 1;
  setResearchNpcState("happy", "课题立项", `已启动【${techName}】研发！${line}`);
}

/**
 * 研发完成回调：切换沈知微为开心立绘并播报研究成果
 */
export function onResearchCompleted(techName: string): void {
  initResearchScene();
  happyHoldUntil = 0;
  celebratedTechName = techName;
  const line = SHEN_PROFILE.happyLines[shenHappyIdx % SHEN_PROFILE.happyLines.length];
  shenHappyIdx += 1;
  setResearchNpcState("happy", "研发完成", `【${techName}】研发完成！${line}`);
}

/**
 * 重置游戏时恢复沈知微初始状态
 */
export function resetResearchNpc(): void {
  shenHappyIdx = 0;
  shenThinkingIdx = 0;
  happyHoldUntil = 0;
  celebratedTechName = null;
  lastThinkingTechId = null;
  initResearchScene();
  setResearchNpcState("normal", "待命中", SHEN_PROFILE.defaultLine);
}

function ensureTechTreeMounted(grid: HTMLElement): Map<TechId, TechNodeRefs> {
  if (cachedGrid === grid && cachedNodes.size === TECH_LIST.length) {
    return cachedNodes;
  }

  grid.innerHTML = "";
  cachedGrid = grid;
  cachedNodes = new Map<TechId, TechNodeRefs>();
  lastEdgeSig = "";

  for (const branch of TECH_BRANCHES) {
    const branchRow = document.createElement("div");
    branchRow.className = "tech-branch-row";

    const header = document.createElement("div");
    header.className = "tech-branch-header";
    header.style.color = branch.color;
    header.textContent = branch.label;

    const nodesRow = document.createElement("div");
    nodesRow.className = "tech-nodes-row";

    const branchTechs = TECH_LIST.filter((t) => t.branch === branch.id).sort(
      (a, b) => a.tier - b.tier,
    );

    for (const t of branchTechs) {
      const card = document.createElement("div");
      card.className = "tech-node";
      card.dataset.techNode = t.id;

      const top = document.createElement("div");

      const head = document.createElement("div");
      head.style.display = "flex";
      head.style.justifyContent = "space-between";
      head.style.alignItems = "center";
      head.style.gap = "6px";

      const title = document.createElement("span");
      title.style.fontWeight = "800";
      title.style.fontSize = "13px";
      title.textContent = `${t.icon} ${t.name}`;

      const badgeEl = document.createElement("span");
      badgeEl.className = "slot-badge mono";
      head.append(title, badgeEl);

      const unlockEl = document.createElement("div");
      unlockEl.style.fontSize = "11px";
      unlockEl.style.color = "var(--text)";
      unlockEl.style.marginTop = "5px";
      unlockEl.style.lineHeight = "1.45";
      unlockEl.textContent = t.unlockSummary;

      const prereqEl = document.createElement("div");
      prereqEl.style.fontSize = "10px";
      prereqEl.style.color = "var(--text-dim)";
      prereqEl.style.marginTop = "4px";
      prereqEl.textContent =
        t.prereqs.length > 0
          ? `前置：${t.prereqs.map((id) => TECHS[id].name).join(" + ")}`
          : "前置：无（初始可研）";

      const costRow = document.createElement("div");
      costRow.className = "tech-cost-row";

      const goldPill = document.createElement("span");
      goldPill.className = "tech-cost-pill mono";
      goldPill.textContent = `💰${t.costGold}G`;
      costRow.appendChild(goldPill);

      const itemPills: { itemId: ItemId; qty: number; el: HTMLSpanElement }[] = [];
      for (const [itemId, qty] of Object.entries(t.costItems) as [ItemId, number][]) {
        const pill = document.createElement("span");
        pill.className = "tech-cost-pill mono";
        pill.textContent = `${ITEMS[itemId].icon}${qty}${ITEMS[itemId].name}`;
        costRow.appendChild(pill);
        itemPills.push({ itemId, qty, el: pill });
      }

      const timePill = document.createElement("span");
      timePill.className = "tech-cost-pill mono";
      timePill.style.color = "var(--teal-light)";
      timePill.textContent = `⏱${t.durationSec}s`;
      costRow.appendChild(timePill);

      top.append(head, unlockEl, prereqEl, costRow);

      const bottom = document.createElement("div");

      const progWrap = document.createElement("div");
      progWrap.className = "bar-track hidden";
      progWrap.style.width = "100%";
      progWrap.style.height = "6px";
      progWrap.style.marginBottom = "6px";
      const progFill = document.createElement("div");
      progFill.className = "bar-fill";
      progFill.style.background = "var(--amber)";
      progWrap.appendChild(progFill);

      const btn = document.createElement("button");
      btn.dataset.techId = t.id;
      btn.className = "btn btn-sm";
      btn.style.width = "100%";

      bottom.append(progWrap, btn);
      card.append(top, bottom);
      nodesRow.appendChild(card);

      cachedNodes.set(t.id, {
        def: t,
        card,
        badgeEl,
        goldPill,
        itemPills,
        progWrap,
        progFill,
        btn,
      });
    }

    branchRow.append(header, nodesRow);
    grid.appendChild(branchRow);
  }

  return cachedNodes;
}

function getEdgeStyle(
  state: GameState,
  fromId: TechId,
  toId: TechId,
): { stroke: string; marker: string; dashed: boolean } {
  const fromDone = !!state.techs[fromId];
  const toDone = !!state.techs[toId];
  const toResearching = state.activeResearch?.techId === toId;

  if (fromDone && toDone) {
    return { stroke: "#3B7A57", marker: "url(#tech-arrow-teal)", dashed: false };
  }
  if (toResearching) {
    return { stroke: "#C89B54", marker: "url(#tech-arrow-amber)", dashed: false };
  }
  if (fromDone) {
    return { stroke: "#2E7D87", marker: "url(#tech-arrow-sky)", dashed: false };
  }
  return { stroke: "#9C8773", marker: "url(#tech-arrow-dim)", dashed: true };
}

function createArrowDefs(): SVGDefsElement {
  const defs = document.createElementNS(SVG_NS, "defs");
  const markers: readonly { id: string; color: string }[] = [
    { id: "tech-arrow-teal", color: "#3B7A57" },
    { id: "tech-arrow-amber", color: "#C89B54" },
    { id: "tech-arrow-sky", color: "#2E7D87" },
    { id: "tech-arrow-dim", color: "#9C8773" },
  ];
  for (const m of markers) {
    const marker = document.createElementNS(SVG_NS, "marker");
    marker.setAttribute("id", m.id);
    marker.setAttribute("viewBox", "0 0 10 10");
    marker.setAttribute("refX", "8");
    marker.setAttribute("refY", "5");
    marker.setAttribute("markerWidth", "6");
    marker.setAttribute("markerHeight", "6");
    marker.setAttribute("orient", "auto");

    const poly = document.createElementNS(SVG_NS, "polygon");
    poly.setAttribute("points", "0,1 9,5 0,9");
    poly.setAttribute("fill", m.color);
    marker.appendChild(poly);
    defs.appendChild(marker);
  }
  return defs;
}

/**
 * 重新计算并绘制科技树 SVG 前置连线（跨分支与跳列自动绕行不遮挡卡片）
 */
export function redrawTechTreeLines(state: GameState): void {
  const stage = getEl("tech-tree-stage");
  const svg = getEl("tech-tree-svg");
  if (stage.offsetWidth <= 0 || stage.offsetHeight <= 0 || cachedNodes.size === 0) return;

  const w = stage.offsetWidth;
  const h = stage.offsetHeight;
  const sig = `${w}x${h}:${TECH_LIST.map((t) => getTechStatus(state, t.id)).join(",")}`;
  if (sig === lastEdgeSig) return;
  lastEdgeSig = sig;

  const stageRect = stage.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("width", String(w));
  svg.setAttribute("height", String(h));

  const frag = document.createDocumentFragment();
  frag.appendChild(createArrowDefs());

  for (const toDef of TECH_LIST) {
    const toRef = cachedNodes.get(toDef.id);
    if (!toRef) continue;
    const toRect = toRef.card.getBoundingClientRect();

    for (const fromId of toDef.prereqs) {
      const fromDef = TECHS[fromId];
      const fromRef = cachedNodes.get(fromId);
      if (!fromRef) continue;
      const fromRect = fromRef.card.getBoundingClientRect();
      const style = getEdgeStyle(state, fromId, toDef.id);

      let dAttr = "";
      if (fromDef.branch === toDef.branch && toDef.tier - fromDef.tier === 1) {
        // 同分支相邻列：直线连接左右中心
        const x1 = fromRect.right - stageRect.left;
        const y1 = fromRect.top + fromRect.height / 2 - stageRect.top;
        const x2 = toRect.left - stageRect.left - 2;
        const y2 = toRect.top + toRect.height / 2 - stageRect.top;
        const cx = (x1 + x2) / 2;
        dAttr = `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`;
      } else if (fromDef.branch !== toDef.branch) {
        // 跨分支前置（如 风力发电 -> 电气熔炼）：S 形平滑对角曲线
        const x1 = fromRect.right - stageRect.left;
        const y1 = fromRect.top + fromRect.height * 0.34 - stageRect.top;
        const x2 = toRect.left - stageRect.left - 2;
        const y2 = toRect.top + toRect.height * 0.68 - stageRect.top;
        const dx = Math.max(24, (x2 - x1) * 0.55);
        dAttr = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
      } else {
        // 同分支跨列跳过中间节点（火力发电 -> 电网储能）：从下方行间隙绕行避免穿过热能优化卡片
        const x1 = fromRect.left + fromRect.width * 0.72 - stageRect.left;
        const y1 = fromRect.bottom - stageRect.top;
        const x2 = toRect.left + toRect.width * 0.28 - stageRect.left;
        const y2 = toRect.bottom - stageRect.top + 2;
        const archY = Math.max(y1, y2) + 18;
        dAttr = `M ${x1} ${y1} C ${x1} ${archY}, ${x2} ${archY}, ${x2} ${y2}`;
      }

      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", dAttr);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", style.stroke);
      path.setAttribute("stroke-width", "2.2");
      path.setAttribute("marker-end", style.marker);
      if (style.dashed) {
        path.setAttribute("stroke-dasharray", "5 4");
      }
      frag.appendChild(path);
    }
  }

  svg.replaceChildren(frag);
}

/**
 * 渲染【研究所】3×4 可视化科技树界面与倒计时进度条（就地更新不销毁按钮）
 */
export function renderResearch(state: GameState, isPaused: boolean = false): void {
  syncResearchNpc(state, isPaused);
  const nodes = ensureTechTreeMounted(getEl("tech-tree-grid"));

  // 1. 顶部当前研发任务横幅
  const bannerText = getEl("research-active-text");
  const bannerSec = getEl("research-active-sec");
  const bannerBar = getEl("research-active-bar");

  if (state.activeResearch) {
    const activeDef = TECHS[state.activeResearch.techId];
    const remSec = Math.max(
      0,
      Math.ceil((state.activeResearch.durationMs - state.activeResearch.elapsedMs) / 1000),
    );
    const pct = Math.min(
      100,
      (state.activeResearch.elapsedMs / state.activeResearch.durationMs) * 100,
    );
    bannerText.textContent = isPaused
      ? `⏸️ 研发暂停中：${activeDef.icon} ${activeDef.name}`
      : `🔬 正在研发：${activeDef.icon} ${activeDef.name}（${activeDef.unlockSummary}）`;
    bannerText.style.color = isPaused ? "var(--accent-red)" : "var(--accent-amber)";
    bannerSec.textContent = isPaused ? `剩余 ${remSec}s (已暂停)` : `剩余 ${remSec}s`;
    bannerSec.style.color = isPaused ? "var(--accent-red)" : "var(--accent-amber)";
    bannerBar.style.width = `${pct}%`;
    bannerBar.style.background = isPaused ? "var(--accent-red)" : "var(--accent-teal)";
  } else {
    bannerText.textContent = "当前无进行中的研发任务，请选择任意【可研发】节点启动研究";
    bannerText.style.color = "var(--ink-sub)";
    bannerSec.textContent = "空闲";
    bannerSec.style.color = "var(--accent-teal)";
    bannerBar.style.width = "0%";
  }

  // 2. 就地更新 12 个科技树节点状态
  const hasActive = state.activeResearch !== null;
  for (const node of nodes.values()) {
    const t = node.def;
    const status = getTechStatus(state, t.id);
    const prereqsMet = areTechPrereqsMet(state, t.id);
    const affordable = canAffordTech(state, t.id);

    node.card.className = `tech-node tech-${status}`;
    node.goldPill.classList.toggle(
      "tech-cost-short",
      status !== "completed" && state.gold < t.costGold,
    );
    for (const pill of node.itemPills) {
      const lack = status !== "completed" && (state.warehouse[pill.itemId] || 0) < pill.qty;
      pill.el.classList.toggle("tech-cost-short", lack);
    }

    if (status === "completed") {
      node.badgeEl.className = "slot-badge slot-badge-teal mono";
      node.badgeEl.style.color = "";
      node.badgeEl.textContent = "✅ 已研发";
      node.progWrap.classList.add("hidden");
      node.btn.className = "btn btn-sm";
      node.btn.disabled = true;
      node.btn.textContent = "已解锁生效";
    } else if (status === "researching" && state.activeResearch) {
      const pct = Math.min(
        100,
        (state.activeResearch.elapsedMs / state.activeResearch.durationMs) * 100,
      );
      const remSec = Math.max(
        0,
        Math.ceil((state.activeResearch.durationMs - state.activeResearch.elapsedMs) / 1000),
      );
      node.badgeEl.className = "slot-badge slot-badge-amber mono";
      node.badgeEl.style.color = isPaused ? "var(--accent-red)" : "";
      node.badgeEl.textContent = isPaused ? `⏸ ${remSec}s` : `⏳ ${remSec}s`;
      node.progWrap.classList.remove("hidden");
      node.progFill.style.width = `${pct}%`;
      node.progFill.style.background = isPaused ? "var(--accent-red)" : "var(--accent-teal)";
      node.btn.className = "btn btn-sm btn-amber";
      node.btn.disabled = true;
      node.btn.textContent = isPaused ? "已暂停" : `研发中 (${remSec}s)`;
    } else if (status === "available") {
      node.badgeEl.className = "slot-badge mono";
      node.badgeEl.style.color = "var(--accent-teal)";
      node.badgeEl.textContent = "可研发";
      node.progWrap.classList.add("hidden");
      node.btn.className = "btn btn-sm btn-teal";
      node.btn.disabled = hasActive || !affordable;
      node.btn.textContent = hasActive ? "研究线忙碌中" : affordable ? "开始研发" : "资源不足";
    } else {
      node.badgeEl.className = "slot-badge mono";
      node.badgeEl.style.color = "var(--ink-sub)";
      node.badgeEl.textContent = prereqsMet ? "可研发" : "🔒 未解锁";
      node.progWrap.classList.add("hidden");
      node.btn.className = "btn btn-sm";
      node.btn.disabled = true;
      node.btn.textContent = "需先完成前置";
    }
  }

  redrawTechTreeLines(state);
}

/**
 * 绑定研究所科技节点点击启动事件
 */
export function bindResearchEvents(handlers: { onStartResearch: (id: TechId) => void }): void {
  getEl("tech-tree-grid").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-tech-id]");
    if (!btn || btn.disabled) return;
    const id = btn.dataset.techId as TechId | undefined;
    if (id) handlers.onStartResearch(id);
  });
}
