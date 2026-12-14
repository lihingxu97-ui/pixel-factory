import { areTechPrereqsMet, canAffordTech, getTechStatus } from "../core/research";
import type { GameState } from "../core/types";
import { ITEMS, type ItemId } from "../data/items";
import { NPC_PROFILES, type NpcExpression } from "../data/npc";
import { TECH_BRANCHES, TECH_LIST, TECHS, type TechDef, type TechId } from "../data/techs";
import { getEl, playPortraitFade } from "./dom";

const SHEN_PROFILE = NPC_PROFILES.shen;
const SVG_NS = "http://www.w3.org/2000/svg";
const RING_RADIUS = 30;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface TechNodeRefs {
  readonly def: TechDef;
  readonly card: HTMLButtonElement;
  readonly medallion: HTMLSpanElement;
  readonly sealEl: HTMLSpanElement;
  readonly ringFg: SVGCircleElement;
  readonly countdownChip: HTMLSpanElement;
}

let cachedGrid: HTMLElement | null = null;
let cachedNodes = new Map<TechId, TechNodeRefs>();
let lastEdgeSig = "";
let stageResizeObserver: ResizeObserver | null = null;

let selectedTechId: TechId | null = null;
let lastRenderedState: GameState | null = null;
let lastRenderedPaused = false;
let lastDetailCostSig = "";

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

function setResearchNpcState(
  expr: NpcExpression,
  moodLabel: string,
  line: string,
  forceFade: boolean = false,
): void {
  const img = getEl<HTMLImageElement>("research-npc-portrait");
  const nextSrc = SHEN_PROFILE.portraits[expr];
  const changed = researchNpcExpr !== expr || !img.getAttribute("src");
  if (changed) {
    researchNpcExpr = expr;
    img.src = nextSrc;
  }
  if (changed || forceFade) {
    playPortraitFade(img);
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
 * 切入【研究所】时触发资源预加载、0.2s 立绘淡入并按当前研发状态同步表情
 */
export function onEnterResearch(state: GameState, isPaused: boolean): void {
  initResearchScene();
  preloadResearchAssetsOnce();
  syncResearchNpc(state, isPaused);
  playPortraitFade(getEl<HTMLImageElement>("research-npc-portrait"));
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
 * 重置游戏时恢复沈知微初始状态与默认选中课题
 */
export function resetResearchNpc(): void {
  shenHappyIdx = 0;
  shenThinkingIdx = 0;
  happyHoldUntil = 0;
  celebratedTechName = null;
  lastThinkingTechId = null;
  selectedTechId = null;
  lastDetailCostSig = "";
  initResearchScene();
  setResearchNpcState("normal", "待命中", SHEN_PROFILE.defaultLine);
}

function resolveSelectedTechId(state: GameState): TechId {
  if (selectedTechId && TECHS[selectedTechId]) {
    return selectedTechId;
  }
  if (state.activeResearch) {
    selectedTechId = state.activeResearch.techId;
    return selectedTechId;
  }
  const firstAvailable = TECH_LIST.find((t) => getTechStatus(state, t.id) === "available");
  selectedTechId = firstAvailable ? firstAvailable.id : TECH_LIST[0].id;
  return selectedTechId;
}

function createMedallionProgressRing(): {
  readonly svg: SVGSVGElement;
  readonly fg: SVGCircleElement;
} {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "tech-prog-ring");
  svg.setAttribute("viewBox", "0 0 68 68");
  svg.setAttribute("aria-hidden", "true");

  const bg = document.createElementNS(SVG_NS, "circle");
  bg.setAttribute("class", "tech-prog-ring-bg");
  bg.setAttribute("cx", "34");
  bg.setAttribute("cy", "34");
  bg.setAttribute("r", String(RING_RADIUS));

  const fg = document.createElementNS(SVG_NS, "circle");
  fg.setAttribute("class", "tech-prog-ring-fg");
  fg.setAttribute("cx", "34");
  fg.setAttribute("cy", "34");
  fg.setAttribute("r", String(RING_RADIUS));
  fg.setAttribute("stroke-dasharray", RING_CIRCUMFERENCE.toFixed(2));
  fg.setAttribute("stroke-dashoffset", RING_CIRCUMFERENCE.toFixed(2));

  svg.append(bg, fg);
  return { svg, fg };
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
    header.className = "tech-branch-tag";
    header.style.setProperty("--branch-color", branch.color);
    header.textContent = branch.label;

    const nodesRow = document.createElement("div");
    nodesRow.className = "tech-nodes-row";

    const branchTechs = TECH_LIST.filter((t) => t.branch === branch.id).sort(
      (a, b) => a.tier - b.tier,
    );

    for (const t of branchTechs) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "tech-badge-node";
      card.dataset.techNode = t.id;
      card.title = `${t.name}：${t.unlockSummary}`;

      const medallion = document.createElement("span");
      medallion.className = "tech-medallion";

      const { svg: progSvg, fg: ringFg } = createMedallionProgressRing();

      const iconEl = document.createElement("span");
      iconEl.className = "tech-medallion-icon";
      iconEl.setAttribute("aria-hidden", "true");
      iconEl.textContent = t.icon;

      const sealEl = document.createElement("span");
      sealEl.className = "tech-state-seal";
      sealEl.setAttribute("aria-hidden", "true");

      const countdownChip = document.createElement("span");
      countdownChip.className = "tech-countdown-chip mono hidden";

      medallion.append(progSvg, iconEl, sealEl, countdownChip);

      const nameEl = document.createElement("span");
      nameEl.className = "tech-node-name";
      nameEl.textContent = t.name;

      card.append(medallion, nameEl);
      nodesRow.appendChild(card);

      cachedNodes.set(t.id, {
        def: t,
        card,
        medallion,
        sealEl,
        ringFg,
        countdownChip,
      });
    }

    branchRow.append(header, nodesRow);
    grid.appendChild(branchRow);
  }

  if (!stageResizeObserver && typeof ResizeObserver !== "undefined") {
    const stage = getEl("tech-tree-stage");
    stageResizeObserver = new ResizeObserver(() => {
      if (lastRenderedState && stage.offsetWidth > 0 && stage.offsetHeight > 0) {
        redrawTechTreeLines(lastRenderedState);
      }
    });
    stageResizeObserver.observe(stage);
  }

  return cachedNodes;
}

interface EdgeStyle {
  readonly stroke: string;
  readonly strokeWidth: string;
  readonly marker: string;
  readonly dashed: boolean;
  readonly filter?: string;
  readonly cssClass: string;
}

function getEdgeStyle(state: GameState, fromId: TechId, toId: TechId): EdgeStyle {
  const fromDone = !!state.techs[fromId];
  const toStatus = getTechStatus(state, toId);

  if (fromDone && toStatus === "completed") {
    return {
      stroke: "#F0C973",
      strokeWidth: "2.6",
      marker: "url(#tech-arrow-gold)",
      dashed: false,
      filter: "url(#bp-glow-gold)",
      cssClass: "bp-edge bp-edge-completed",
    };
  }
  if (toStatus === "researching") {
    return {
      stroke: "#4EE4F2",
      strokeWidth: "2.8",
      marker: "url(#tech-arrow-cyan)",
      dashed: false,
      filter: "url(#bp-glow-cyan)",
      cssClass: "bp-edge bp-edge-researching",
    };
  }
  if (toStatus === "available" || fromDone) {
    return {
      stroke: "#E3BE78",
      strokeWidth: "2.2",
      marker: "url(#tech-arrow-brass)",
      dashed: false,
      cssClass: toStatus === "available" ? "bp-edge bp-edge-available" : "bp-edge bp-edge-primed",
    };
  }
  return {
    stroke: "rgba(148, 172, 184, 0.45)",
    strokeWidth: "1.8",
    marker: "url(#tech-arrow-locked)",
    dashed: true,
    cssClass: "bp-edge bp-edge-locked",
  };
}

function createSvgDefs(): SVGDefsElement {
  const defs = document.createElementNS(SVG_NS, "defs");
  const markers: readonly { id: string; color: string }[] = [
    { id: "tech-arrow-gold", color: "#F0C973" },
    { id: "tech-arrow-cyan", color: "#4EE4F2" },
    { id: "tech-arrow-brass", color: "#E3BE78" },
    { id: "tech-arrow-locked", color: "rgba(148, 172, 184, 0.65)" },
  ];
  for (const m of markers) {
    const marker = document.createElementNS(SVG_NS, "marker");
    marker.setAttribute("id", m.id);
    marker.setAttribute("viewBox", "0 0 10 10");
    marker.setAttribute("refX", "7.5");
    marker.setAttribute("refY", "5");
    marker.setAttribute("markerWidth", "6");
    marker.setAttribute("markerHeight", "6");
    marker.setAttribute("orient", "auto");

    const poly = document.createElementNS(SVG_NS, "polygon");
    poly.setAttribute("points", "0,1.5 9,5 0,8.5");
    poly.setAttribute("fill", m.color);
    marker.appendChild(poly);
    defs.appendChild(marker);
  }

  const glows: readonly { id: string; stdDeviation: string }[] = [
    { id: "bp-glow-gold", stdDeviation: "2.2" },
    { id: "bp-glow-cyan", stdDeviation: "2.8" },
  ];
  for (const g of glows) {
    const filter = document.createElementNS(SVG_NS, "filter");
    filter.setAttribute("id", g.id);
    filter.setAttribute("x", "-25%");
    filter.setAttribute("y", "-25%");
    filter.setAttribute("width", "150%");
    filter.setAttribute("height", "150%");

    const blur = document.createElementNS(SVG_NS, "feGaussianBlur");
    blur.setAttribute("stdDeviation", g.stdDeviation);
    blur.setAttribute("result", "coloredBlur");

    const merge = document.createElementNS(SVG_NS, "feMerge");
    const m1 = document.createElementNS(SVG_NS, "feMergeNode");
    m1.setAttribute("in", "coloredBlur");
    const m2 = document.createElementNS(SVG_NS, "feMergeNode");
    m2.setAttribute("in", "SourceGraphic");
    merge.append(m1, m2);

    filter.append(blur, merge);
    defs.appendChild(filter);
  }

  return defs;
}

/**
 * 重新计算并绘制炼金蓝图 SVG 前置连线（基于圆形徽章中心定位，跨分支与跳列自动绕行不穿节点）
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
  frag.appendChild(createSvgDefs());

  for (const toDef of TECH_LIST) {
    const toRef = cachedNodes.get(toDef.id);
    if (!toRef) continue;
    const toM = toRef.medallion.getBoundingClientRect();
    const toCardRect = toRef.card.getBoundingClientRect();

    for (const fromId of toDef.prereqs) {
      const fromDef = TECHS[fromId];
      const fromRef = cachedNodes.get(fromId);
      if (!fromRef) continue;
      const fromM = fromRef.medallion.getBoundingClientRect();
      const fromCardRect = fromRef.card.getBoundingClientRect();
      const style = getEdgeStyle(state, fromId, toDef.id);

      let dAttr = "";
      if (fromDef.branch === toDef.branch && toDef.tier - fromDef.tier === 1) {
        // 同分支相邻列：左右徽章中心直线连接
        const x1 = fromM.right - stageRect.left + 2;
        const y1 = fromM.top + fromM.height / 2 - stageRect.top;
        const x2 = toM.left - stageRect.left - 5;
        const y2 = toM.top + toM.height / 2 - stageRect.top;
        const cx = (x1 + x2) / 2;
        dAttr = `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`;
      } else if (fromDef.branch !== toDef.branch) {
        // 跨分支前置（如 风力发电 -> 电气熔炼）：列间隙平滑 S 形对角曲线
        const x1 = fromM.right - stageRect.left + 1;
        const y1 = fromM.top + fromM.height * 0.34 - stageRect.top;
        const x2 = toM.left - stageRect.left - 5;
        const y2 = toM.top + toM.height * 0.72 - stageRect.top;
        const dx = Math.max(24, (x2 - x1) * 0.55);
        dAttr = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
      } else {
        // 同分支跳列（火力发电 -> 电网储能）：在行间隙顺畅下绕，绝不穿过热能优化徽章与文字
        const x1 = fromM.right - stageRect.left + 1;
        const y1 = fromM.top + fromM.height * 0.74 - stageRect.top;
        const x2 = toM.left - stageRect.left - 5;
        const y2 = toM.top + toM.height * 0.74 - stageRect.top;
        const archY = Math.max(fromCardRect.bottom, toCardRect.bottom) - stageRect.top + 9;
        const cornerDx = Math.min(44, Math.max(22, (x2 - x1) * 0.16));
        dAttr = `M ${x1} ${y1} C ${x1 + cornerDx * 0.55} ${y1}, ${x1 + cornerDx * 0.45} ${archY}, ${x1 + cornerDx} ${archY} L ${x2 - cornerDx} ${archY} C ${x2 - cornerDx * 0.45} ${archY}, ${x2 - cornerDx * 0.55} ${y2}, ${x2} ${y2}`;
      }

      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", dAttr);
      path.setAttribute("fill", "none");
      path.setAttribute("class", style.cssClass);
      path.setAttribute("stroke", style.stroke);
      path.setAttribute("stroke-width", style.strokeWidth);
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("marker-end", style.marker);
      if (style.dashed) {
        path.setAttribute("stroke-dasharray", "5 5");
      }
      if (style.filter) {
        path.setAttribute("filter", style.filter);
      }
      frag.appendChild(path);
    }
  }

  svg.replaceChildren(frag);
}

function renderDetailCard(state: GameState, techId: TechId, isPaused: boolean): void {
  const def = TECHS[techId];
  const branch = TECH_BRANCHES.find((b) => b.id === def.branch);
  const status = getTechStatus(state, def.id);
  const prereqsMet = areTechPrereqsMet(state, def.id);
  const affordable = canAffordTech(state, def.id);
  const hasActive = state.activeResearch !== null;

  getEl("tech-detail-title").textContent = `${def.icon} ${def.name}`;
  const branchEl = getEl("tech-detail-branch");
  branchEl.textContent = branch ? branch.label : def.branch;
  if (branch) {
    branchEl.style.borderColor = branch.color;
    branchEl.style.color = branch.color;
  }

  const statusEl = getEl("tech-detail-status");
  if (status === "completed") {
    statusEl.className = "slot-badge slot-badge-teal mono";
    statusEl.textContent = "✅ 已完成";
  } else if (status === "researching") {
    statusEl.className = "slot-badge slot-badge-amber mono";
    statusEl.textContent = isPaused ? "⏸ 已暂停" : "⏳ 研发中";
  } else if (status === "available") {
    statusEl.className = "slot-badge slot-badge-amber mono";
    statusEl.textContent = "✦ 可研发";
  } else {
    statusEl.className = "slot-badge mono";
    statusEl.textContent = prereqsMet ? "✦ 可研发" : "🔒 未解锁";
  }

  getEl("tech-detail-time").textContent = `⏱ 耗时 ${def.durationSec}s`;
  getEl("tech-detail-unlock").textContent = `${def.unlockSummary} · ${def.desc}`;

  const prereqEl = getEl("tech-detail-prereqs");
  if (def.prereqs.length === 0) {
    prereqEl.textContent = "前置：无（初始可研）";
    prereqEl.style.color = "var(--accent-green)";
  } else {
    const names = def.prereqs
      .map((id) => `${state.techs[id] ? "✓" : "○"}${TECHS[id].name}`)
      .join(" + ");
    prereqEl.textContent = `前置：${names}`;
    prereqEl.style.color = prereqsMet ? "var(--accent-green)" : "var(--ink-sub)";
  }

  // 仅当选中课题、状态或库存发生变化时重建消耗胶囊
  const itemEntries = Object.entries(def.costItems) as [ItemId, number][];
  const costSig = `${def.id}:${status}:${Math.floor(state.gold)}:${itemEntries
    .map(([id, q]) => `${id}=${state.warehouse[id] || 0}/${q}`)
    .join(",")}`;
  if (costSig !== lastDetailCostSig) {
    lastDetailCostSig = costSig;
    const costsWrap = getEl("tech-detail-costs");
    const frag = document.createDocumentFragment();

    const goldPill = document.createElement("span");
    const shortGold = status !== "completed" && state.gold < def.costGold;
    goldPill.className = shortGold ? "tech-cost-pill tech-cost-short mono" : "tech-cost-pill mono";
    goldPill.textContent = `💰 ${def.costGold}G`;
    frag.appendChild(goldPill);

    for (const [itemId, qty] of itemEntries) {
      const owned = state.warehouse[itemId] || 0;
      const lack = status !== "completed" && owned < qty;
      const pill = document.createElement("span");
      pill.className = lack ? "tech-cost-pill tech-cost-short mono" : "tech-cost-pill mono";
      pill.textContent = `${ITEMS[itemId].icon} ${ITEMS[itemId].name}×${qty} (库:${owned})`;
      frag.appendChild(pill);
    }
    costsWrap.replaceChildren(frag);
  }

  const progWrap = getEl("tech-detail-prog-wrap");
  const progText = getEl("tech-detail-prog-text");
  const progFill = getEl("tech-detail-prog-fill");
  const actionBtn = getEl<HTMLButtonElement>("tech-detail-action-btn");
  actionBtn.dataset.techId = def.id;

  if (status === "completed") {
    progWrap.classList.add("hidden");
    actionBtn.className = "btn btn-sm tech-detail-btn";
    actionBtn.disabled = true;
    actionBtn.textContent = "✅ 已解锁生效";
  } else if (status === "researching" && state.activeResearch) {
    const pct = Math.min(
      100,
      (state.activeResearch.elapsedMs / state.activeResearch.durationMs) * 100,
    );
    const remSec = Math.max(
      0,
      Math.ceil((state.activeResearch.durationMs - state.activeResearch.elapsedMs) / 1000),
    );
    progWrap.classList.remove("hidden");
    progText.textContent = isPaused
      ? `⏸ 已暂停 · 剩余 ${remSec}s`
      : `推演 ${Math.round(pct)}% · 剩余 ${remSec}s`;
    progText.style.color = isPaused ? "var(--accent-red)" : "var(--accent-teal)";
    progFill.style.width = `${pct}%`;
    progFill.style.background = isPaused ? "var(--accent-red)" : "var(--accent-teal)";

    actionBtn.className = "btn btn-sm btn-amber tech-detail-btn";
    actionBtn.disabled = true;
    actionBtn.textContent = isPaused ? "⏸ 研发暂停中" : `⏳ 研发中 (${remSec}s)`;
  } else if (status === "available") {
    progWrap.classList.add("hidden");
    actionBtn.className = "btn btn-teal tech-detail-btn";
    actionBtn.disabled = hasActive || !affordable;
    actionBtn.textContent = hasActive ? "研究线忙碌中" : affordable ? "🔬 开始研发" : "资源不足";
  } else {
    progWrap.classList.add("hidden");
    actionBtn.className = "btn btn-sm tech-detail-btn";
    actionBtn.disabled = true;
    actionBtn.textContent = "🔒 需先完成前置";
  }
}

/**
 * 渲染【研究所】3×4 炼金工程蓝图科技树与下方课题详情卡（就地更新不销毁按钮）
 */
export function renderResearch(state: GameState, isPaused: boolean = false): void {
  lastRenderedState = state;
  lastRenderedPaused = isPaused;
  syncResearchNpc(state, isPaused);
  const nodes = ensureTechTreeMounted(getEl("tech-tree-grid"));
  const activeSelectedId = resolveSelectedTechId(state);

  // 1. 蓝图顶栏研发状态条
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
      ? `⏸ 暂停：${activeDef.icon} ${activeDef.name}`
      : `🔬 研发中：${activeDef.icon} ${activeDef.name}`;
    bannerText.style.color = isPaused ? "#f59e9e" : "#7aeaf5";
    bannerSec.textContent = isPaused ? `${remSec}s (暂停)` : `剩余 ${remSec}s`;
    bannerSec.style.color = isPaused ? "#f59e9e" : "#f0c973";
    bannerBar.style.width = `${pct}%`;
    bannerBar.style.background = isPaused ? "#d45d5d" : "#4ee4f2";
  } else {
    bannerText.textContent = "当前无进行中的研发任务，点击节点查看配方与启动研究";
    bannerText.style.color = "rgba(232, 241, 244, 0.85)";
    bannerSec.textContent = "空闲";
    bannerSec.style.color = "#8bdce4";
    bannerBar.style.width = "0%";
  }

  // 2. 就地更新 12 个蓝图圆形徽章节点状态
  for (const node of nodes.values()) {
    const t = node.def;
    const status = getTechStatus(state, t.id);
    const isSelected = t.id === activeSelectedId;

    node.card.className = `tech-badge-node tech-${status}${isSelected ? " tech-selected" : ""}`;
    node.card.setAttribute("aria-pressed", isSelected ? "true" : "false");

    if (status === "completed") {
      node.sealEl.textContent = "✓";
      node.ringFg.style.strokeDashoffset = "0";
      node.countdownChip.classList.add("hidden");
    } else if (status === "researching" && state.activeResearch) {
      const pct = Math.min(
        100,
        (state.activeResearch.elapsedMs / state.activeResearch.durationMs) * 100,
      );
      const remSec = Math.max(
        0,
        Math.ceil((state.activeResearch.durationMs - state.activeResearch.elapsedMs) / 1000),
      );
      const offset = RING_CIRCUMFERENCE * (1 - pct / 100);
      node.sealEl.textContent = isPaused ? "⏸" : "⏳";
      node.ringFg.style.strokeDashoffset = offset.toFixed(2);
      node.ringFg.style.stroke = isPaused ? "#e06c6c" : "#4ee4f2";
      node.countdownChip.textContent = isPaused ? `⏸ ${remSec}s` : `${remSec}s`;
      node.countdownChip.classList.remove("hidden");
    } else if (status === "available") {
      node.sealEl.textContent = "✦";
      node.ringFg.style.strokeDashoffset = RING_CIRCUMFERENCE.toFixed(2);
      node.countdownChip.classList.add("hidden");
    } else {
      node.sealEl.textContent = "🔒";
      node.ringFg.style.strokeDashoffset = RING_CIRCUMFERENCE.toFixed(2);
      node.countdownChip.classList.add("hidden");
    }
  }

  // 3. 刷新下方羊皮纸详情卡与 SVG 连线
  renderDetailCard(state, activeSelectedId, isPaused);
  redrawTechTreeLines(state);
}

/**
 * 绑定研究所蓝图节点选中与详情卡「开始研发」事件
 */
export function bindResearchEvents(handlers: { onStartResearch: (id: TechId) => void }): void {
  getEl("tech-tree-grid").addEventListener("click", (e) => {
    const nodeBtn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-tech-node]");
    if (!nodeBtn) return;
    const id = nodeBtn.dataset.techNode as TechId | undefined;
    if (!id || !TECHS[id]) return;

    selectedTechId = id;
    for (const [nodeId, refs] of cachedNodes.entries()) {
      const isSelected = nodeId === id;
      refs.card.classList.toggle("tech-selected", isSelected);
      refs.card.setAttribute("aria-pressed", isSelected ? "true" : "false");
    }
    if (lastRenderedState) {
      renderDetailCard(lastRenderedState, id, lastRenderedPaused);
    }
  });

  getEl("tech-detail-action-btn").addEventListener("click", () => {
    const btn = getEl<HTMLButtonElement>("tech-detail-action-btn");
    if (btn.disabled) return;
    const id = btn.dataset.techId as TechId | undefined;
    if (id && TECHS[id]) {
      handlers.onStartResearch(id);
    }
  });
}
