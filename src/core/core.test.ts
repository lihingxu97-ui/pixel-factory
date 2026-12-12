import { describe, expect, it } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BASE_BELT_MS,
  BASE_WAREHOUSE_CAP,
  FAST_CONVEYOR_MS,
  INITIAL_GOLD,
  MANUAL_FURNACE_CONFIG,
  SECONDS_PER_MONTH,
} from "../data/config";
import { NPC_PORTRAITS, NPC_PROFILE_LIST, SCENE_BACKGROUNDS } from "../data/npc";
import { TECH_LIST, TECHS } from "../data/techs";
import { buildFacility, getFacilitySlotLimit, removeFacility, upgradeFacility } from "./facilities";
import {
  canPlace,
  clearAllBuildings,
  getFootprint,
  getMasterAt,
  getPorts,
  placeBuilding,
  placeBuildingRaw,
  removeBuildingAt,
} from "./grid";
import { getCoalGeneratorFuelIntervalMs, getCoalGeneratorPowerKw, stepPower } from "./power";
import {
  isBuildingUnlocked,
  isContractsUnlocked,
  isFacilityUnlocked,
  isMarketRawBuyUnlocked,
  isRealEstateUnlocked,
  startResearch,
  stepResearch,
} from "./research";
import {
  advanceGameTick,
  bindRawInputItem,
  collectManualFurnace,
  loadManualFurnace,
  onMonthEnd,
  setRawInputFeedConfig,
  stepSimulation,
} from "./simulation";
import { createInitialState, createStarterGameState } from "./state";
import {
  buyPlot,
  buyRawMaterial,
  getBeltMs,
  getItemPrice,
  getNpcLevelInfo,
  getWarehouseCap,
  getWarehouseCount,
  getWarehouseUsed,
  npcChatAction,
  npcGiftAction,
  sellAllItems,
  sellItem,
  toggleContract,
} from "./warehouse";

/**
 * 辅助函数：将指定科技直接标记为已研发完成（用于孤立测试下游功能）
 */
function unlockAllPrereqsForTest(state: ReturnType<typeof createInitialState>): void {
  for (const tech of TECH_LIST) {
    state.techs[tech.id] = true;
  }
}

describe("pixel-factory v0.5 core pure logic", () => {
  it("initializes v0.5 starter state with initial locks (only manual_furnace & basic_warehouse unlocked)", () => {
    const state = createStarterGameState();
    expect(state.gold).toBe(500);
    expect(state.warehouse.iron_ore).toBe(15);
    expect(state.warehouse.coal).toBe(10);
    expect(state.mainBuildingLevel).toBe(1);
    expect(state.activeResearch).toBeNull();
    expect(state.npc.chattedThisMonth).toBe(false);
    expect(SECONDS_PER_MONTH).toBe(60);
    expect(getFacilitySlotLimit(state, "storage")).toBe(4);
    expect(getFacilitySlotLimit(state, "energy")).toBe(4);
    expect(getMasterAt(state.grid, 3, 4)?.type).toBe("manual_furnace");

    // 初始仅解锁手动土炉与基础仓库
    expect(isBuildingUnlocked(state, "manual_furnace")).toBe(true);
    expect(isFacilityUnlocked(state, "basic_warehouse")).toBe(true);

    expect(placeBuilding(state, "conveyor", 0, 0, 1)).toEqual({
      placed: false,
      reason: "locked",
      requiredTech: "simple_logistics",
    });
    expect(placeBuilding(state, "electric_smelter", 5, 4, 1)).toEqual({
      placed: false,
      reason: "locked",
      requiredTech: "electric_smelting",
    });
    expect(buildFacility(state, "storage", 0, "transit_warehouse")).toEqual({
      ok: false,
      reason: "locked",
      requiredTech: "storage_expansion",
    });
    expect(buildFacility(state, "energy", 0, "wind_turbine")).toEqual({
      ok: false,
      reason: "locked",
      requiredTech: "wind_power",
    });
    expect(isMarketRawBuyUnlocked(state, "iron_ore")).toBe(true);
    expect(isMarketRawBuyUnlocked(state, "coal")).toBe(true);
    expect(isMarketRawBuyUnlocked(state, "copper_ore")).toBe(false);
    expect(buyRawMaterial(state, "copper_ore", 1)).toEqual({
      ok: false,
      reason: "locked",
      requiredTech: "mechanical_assembly",
    });
    expect(isContractsUnlocked(state)).toBe(false);
    expect(isRealEstateUnlocked(state)).toBe(false);
    expect(toggleContract(state, "c_iron", true)?.level).toBe("rose");
    expect(buyPlot(state, "iron_mine")?.level).toBe("rose");
  });

  it("enforces single-line research state machine, prereqs, resource deduction, and pause behavior", () => {
    const state = createInitialState();
    state.gold = 1000;
    state.warehouse.iron_ingot = 40;

    // 12 个科技节点配置齐全且每节点参数完整
    expect(TECH_LIST.length).toBe(12);

    // 未完成前置时拒绝研发电气熔炼
    expect(startResearch(state, "electric_smelting")).toEqual({
      ok: false,
      reason: "missing_prereq",
    });

    // 启动【简易物流】：立即扣除 30G + 5 铁锭，耗时 10 秒
    const startRes = startResearch(state, "simple_logistics");
    expect(startRes.ok).toBe(true);
    expect(state.gold).toBe(970);
    expect(state.warehouse.iron_ingot).toBe(35);
    expect(state.activeResearch?.techId).toBe("simple_logistics");

    // 同一时间仅限研发 1 项
    expect(startResearch(state, "wind_power")).toEqual({
      ok: false,
      reason: "already_researching",
    });

    // 推进 9 秒未完成，推进满 10 秒完成并解锁简易传送带等
    advanceGameTick(state, 9000, 1, 10_000);
    expect(state.techs.simple_logistics).toBeUndefined();
    const notes = advanceGameTick(state, 1000, 1, 11_000);
    expect(state.techs.simple_logistics).toBe(true);
    expect(state.activeResearch).toBeNull();
    expect(notes.some((n) => n.message.includes("简易物流"))).toBe(true);
    expect(isBuildingUnlocked(state, "conveyor")).toBe(true);
    expect(isBuildingUnlocked(state, "cross_conveyor")).toBe(true);
    expect(isBuildingUnlocked(state, "raw_input")).toBe(true);
    expect(isBuildingUnlocked(state, "output")).toBe(true);

    // 仅完成【简易物流】仍不可研发【电气熔炼】（跨分支前置还缺【风力发电】）
    expect(startResearch(state, "electric_smelting")).toEqual({
      ok: false,
      reason: "missing_prereq",
    });

    // 完成【风力发电】后即可研发【电气熔炼】
    expect(startResearch(state, "wind_power").ok).toBe(true);
    stepResearch(state, TECHS.wind_power.durationSec * 1000);
    expect(state.techs.wind_power).toBe(true);
    expect(startResearch(state, "electric_smelting").ok).toBe(true);
  });

  it("applies all 12 tech node effects (thermal_optimization, transit_warehouse, fast_conveyor, lean_management)", () => {
    const state = createInitialState();
    state.gold = 5000;
    state.warehouse.iron_ore = 0;
    state.warehouse.coal = 10;

    // 1. 仓储扩容：基础库容 +20 (30 -> 50)，解锁中转仓库 (+50) 与基础仓库升级 (80G)
    state.techs.storage_expansion = true;
    expect(getWarehouseCap(state)).toBe(50);
    expect(buildFacility(state, "storage", 0, "basic_warehouse").ok).toBe(true);
    expect(getWarehouseCap(state)).toBe(80);
    expect(upgradeFacility(state, "storage", 0)).toEqual({
      ok: true,
      facilityId: "transit_warehouse",
      cost: 80,
    });
    expect(getWarehouseCap(state)).toBe(100); // 50 + 50
    expect(removeFacility(state, "storage", 0)).toEqual({ removed: true, refund: 180 });
    expect(buildFacility(state, "storage", 1, "transit_warehouse").ok).toBe(true);
    expect(getWarehouseCap(state)).toBe(100);

    // 2. 热能优化：对已有和新建火电同时生效 (+65kW，10秒/煤)
    state.techs.wind_power = true;
    state.techs.thermal_power = true;
    expect(buildFacility(state, "energy", 0, "coal_generator").ok).toBe(true);
    stepPower(state, 100); // 点火消耗 1 煤
    expect(state.power.genKw).toBe(50);
    expect(getCoalGeneratorPowerKw(state)).toBe(50);
    expect(getCoalGeneratorFuelIntervalMs(state)).toBe(5000);

    state.techs.thermal_optimization = true;
    expect(getCoalGeneratorPowerKw(state)).toBe(65);
    expect(getCoalGeneratorFuelIntervalMs(state)).toBe(10000);
    // 再建造一座新火电并运行 6 秒：已有与新建火电均按 65kW 发电，且未到 10 秒不会提前耗第二块煤
    expect(buildFacility(state, "energy", 1, "coal_generator").ok).toBe(true);
    stepPower(state, 6000);
    expect(state.power.genKw).toBe(130);
    expect(state.warehouse.coal).toBe(8); // 两座各耗 1 煤点火，6 秒时均未到 10 秒周期

    // 3. 机械组装解锁铜矿购买（12G）与组装机/分流器
    state.techs.mechanical_assembly = true;
    expect(isMarketRawBuyUnlocked(state, "copper_ore")).toBe(true);
    expect(buyRawMaterial(state, "copper_ore", 2)).toEqual({ ok: true, qty: 2, cost: 24 });

    // 4. 精密制造解锁高速传送带（0.8s/格，2 倍速）
    state.techs.simple_logistics = true;
    state.techs.electric_smelting = true;
    state.techs.precision_manufacturing = true;
    expect(getBeltMs("conveyor")).toBe(BASE_BELT_MS);
    expect(getBeltMs("fast_conveyor")).toBe(FAST_CONVEYOR_MS);

    placeBuildingRaw(state.grid, "fast_conveyor", 1, 1, 1);
    placeBuildingRaw(state.grid, "conveyor", 2, 1, 1);
    getMasterAt(state.grid, 1, 1)!.item = "iron_ingot";
    stepSimulation(state, FAST_CONVEYOR_MS, 1000);
    expect(getMasterAt(state.grid, 1, 1)?.item).toBeNull();
    expect(getMasterAt(state.grid, 2, 1)?.item).toBe("iron_ingot");

    // 5. 精益管理：全厂加工速度 +20% (2400ms / 1.2 = 2000ms)，成品售价 +15% (原料不变)
    expect(getItemPrice(state, "iron_ore")).toBe(5);
    expect(getItemPrice(state, "iron_ingot")).toBe(40);
    state.techs.lean_management = true;
    expect(getItemPrice(state, "iron_ore")).toBe(5); // 原料不变
    expect(getItemPrice(state, "iron_ingot")).toBe(46); // 40 * 1.15 = 46
    expect(getItemPrice(state, "precision_mech")).toBe(299); // 260 * 1.15 = 299

    placeBuildingRaw(state.grid, "electric_smelter", 4, 2, 1);
    placeBuildingRaw(state.grid, "output", 6, 2, 1);
    const smelter = getMasterAt(state.grid, 4, 2)!;
    smelter.buf.iron_ore = 1;
    stepSimulation(state, 2000, 3000);
    expect(state.warehouse.iron_ingot).toBe(1);
  });

  it("supports raw_input quantitative feeding mode, exact quota exhaustion, and congestion safety", () => {
    const state = createInitialState();
    unlockAllPrereqsForTest(state);
    state.warehouse.iron_ore = 10;
    state.warehouse.coal = 0;

    placeBuildingRaw(state.grid, "raw_input", 1, 4, 1);
    placeBuildingRaw(state.grid, "conveyor", 2, 4, 1);
    const input = getMasterAt(state.grid, 1, 4)!;
    const belt = getMasterAt(state.grid, 2, 4)!;

    expect(bindRawInputItem(state, 1, 4, "iron_ore")).toBe(true);
    expect(setRawInputFeedConfig(state, 1, 4, "limited", 2)).toBe(true);
    expect(input.feedMode).toBe("limited");
    expect(input.feedRemaining).toBe(2);

    // 第 1 个吐出
    stepSimulation(state, 2400, 1000);
    expect(belt.item).toBe("iron_ore");
    expect(state.warehouse.iron_ore).toBe(9);
    expect(input.feedRemaining).toBe(1);

    // 下游堵塞时不扣除配额与库存
    stepSimulation(state, 2400, 3400);
    expect(state.warehouse.iron_ore).toBe(9);
    expect(input.feedRemaining).toBe(1);

    // 释放下游后吐出第 2 个，剩余配额归零后停止输出且不标为缺料
    belt.item = null;
    stepSimulation(state, 100, 3500);
    expect(belt.item).toBe("iron_ore");
    expect(state.warehouse.iron_ore).toBe(8);
    expect(input.feedRemaining).toBe(0);
    expect(input.shortage).toBe(false);

    // 继续模拟不再输出第 3 个
    belt.item = null;
    stepSimulation(state, 5000, 8500);
    expect(belt.item).toBeNull();
    expect(state.warehouse.iron_ore).toBe(8);
  });

  it("enforces monthly social chat cooldown (1 per month) and refreshes across month rollover", () => {
    const state = createInitialState();
    const firstChat = npcChatAction(state);
    expect(firstChat.ok).toBe(true);
    expect(state.npc.affection).toBe(8);
    expect(state.npc.chattedThisMonth).toBe(true);

    // 同月第二次闲聊被冷却拦截
    expect(npcChatAction(state)).toEqual({ ok: false, reason: "monthly_cooldown" });
    expect(state.npc.affection).toBe(8);

    // 推进 60 秒跨月后自动刷新
    advanceGameTick(state, SECONDS_PER_MONTH * 1000, 1, 60_000);
    expect(state.month).toBe(2);
    expect(state.npc.chattedThisMonth).toBe(false);
    expect(npcChatAction(state).ok).toBe(true);
    expect(state.npc.affection).toBe(16);
  });

  it("computes multi-tile building footprints and rotating port coordinates", () => {
    expect(getFootprint("electric_smelter", 1)).toEqual({ w: 2, h: 1 });
    expect(getFootprint("electric_smelter", 2)).toEqual({ w: 1, h: 2 });
    expect(getFootprint("electric_smelter", 3)).toEqual({ w: 2, h: 1 });
    expect(getFootprint("electric_smelter", 0)).toEqual({ w: 1, h: 2 });
    expect(getFootprint("precision_workshop", 0)).toEqual({ w: 2, h: 2 });
    expect(getFootprint("precision_workshop", 1)).toEqual({ w: 2, h: 2 });

    const smelterRight = getPorts("electric_smelter", 1, 3, 4);
    expect(smelterRight.inputs).toEqual([{ x: 3, y: 4, side: 3 }]);
    expect(smelterRight.outputs).toEqual([{ x: 4, y: 4, dir: 1, tx: 5, ty: 4 }]);

    const workshopDown = getPorts("precision_workshop", 2, 6, 2);
    expect(workshopDown.inputs).toEqual([
      { x: 6, y: 2, side: 0 },
      { x: 7, y: 2, side: 0 },
    ]);
    expect(workshopDown.outputs).toEqual([{ x: 7, y: 3, dir: 2, tx: 7, ty: 4 }]);
  });

  it("places master/slave cells, rejects overlaps, and refunds 100% when demolishing from any slave cell", () => {
    const state = createInitialState();
    unlockAllPrereqsForTest(state);

    const first = placeBuilding(state, "electric_smelter", 3, 4, 1);
    expect(first.placed).toBe(true);
    expect(state.gold).toBe(INITIAL_GOLD - 60);

    expect(getMasterAt(state.grid, 3, 4)?.type).toBe("electric_smelter");
    expect(getMasterAt(state.grid, 4, 4)?.mx).toBe(3);
    expect(canPlace(state.grid, "conveyor", 4, 4, 1)).toBe(false);
    expect(placeBuilding(state, "conveyor", 4, 4, 1)).toEqual({
      placed: false,
      reason: "occupied_or_out_of_bounds",
    });

    expect(removeBuildingAt(state, 4, 4)).toBe(true);
    expect(state.gold).toBe(INITIAL_GOLD);
    expect(getMasterAt(state.grid, 3, 4)).toBeNull();
    expect(getMasterAt(state.grid, 4, 4)).toBeNull();
  });

  it("routes cross_conveyor horizontal and vertical lanes independently without collisions", () => {
    const state = createInitialState();
    placeBuildingRaw(state.grid, "conveyor", 1, 3, 1);
    placeBuildingRaw(state.grid, "conveyor", 2, 2, 2);
    placeBuildingRaw(state.grid, "cross_conveyor", 2, 3, 1);
    placeBuildingRaw(state.grid, "conveyor", 3, 3, 1);
    placeBuildingRaw(state.grid, "conveyor", 2, 4, 2);

    getMasterAt(state.grid, 1, 3)!.item = "iron_ore";
    getMasterAt(state.grid, 2, 2)!.item = "coal";

    stepSimulation(state, BASE_BELT_MS, 1000);
    const cross = getMasterAt(state.grid, 2, 3)!;
    expect(cross.cross?.horizontal.item).toBe("iron_ore");
    expect(cross.cross?.horizontal.dir).toBe(1);
    expect(cross.cross?.vertical.item).toBe("coal");
    expect(cross.cross?.vertical.dir).toBe(2);

    getMasterAt(state.grid, 3, 3)!.item = "gear";
    stepSimulation(state, BASE_BELT_MS, 2600);
    expect(cross.cross?.horizontal.item).toBe("iron_ore");
    expect(cross.cross?.vertical.item).toBeNull();
    expect(getMasterAt(state.grid, 2, 4)?.item).toBe("coal");

    getMasterAt(state.grid, 3, 3)!.item = null;
    stepSimulation(state, 100, 2700);
    expect(cross.cross?.horizontal.item).toBeNull();
    expect(getMasterAt(state.grid, 3, 3)?.item).toBe("iron_ore");
  });

  it("operates 0kW manual_furnace independently of power and handles unified market buy caps", () => {
    const state = createStarterGameState();
    expect(getWarehouseUsed(state)).toBe(25);
    expect(getWarehouseCap(state)).toBe(BASE_WAREHOUSE_CAP);

    const buyIron = buyRawMaterial(state, "iron_ore", 10);
    expect(buyIron).toEqual({ ok: true, qty: 5, cost: 50 });
    expect(state.warehouse.iron_ore).toBe(20);
    expect(buyRawMaterial(state, "coal", 1)).toEqual({ ok: false, reason: "warehouse_full" });

    // 未供电电动炉导致欠电，验证 0kW 手动土炉不受影响
    placeBuildingRaw(state.grid, "electric_smelter", 6, 4, 1);
    expect(loadManualFurnace(state, 3, 4)).toEqual({ ok: true });
    stepSimulation(state, MANUAL_FURNACE_CONFIG.durationMs, 3000);
    expect(state.power.isLowPower).toBe(true);
    expect(getMasterAt(state.grid, 3, 4)?.furnace?.status).toBe("done");
    expect(collectManualFurnace(state, 3, 4, 3100)).toEqual({
      ok: true,
      itemId: "iron_ingot",
      qty: 1,
    });
  });

  it("supports splitter round-robin, warehouse cap blocking, contracts, plots, and NPC gifts", () => {
    const state = createInitialState();
    unlockAllPrereqsForTest(state);
    state.gold = 2000;
    state.warehouse.iron_ore = 0;
    state.warehouse.coal = 0;

    placeBuildingRaw(state.grid, "splitter", 2, 2, 1);
    placeBuildingRaw(state.grid, "conveyor", 3, 2, 1);
    placeBuildingRaw(state.grid, "conveyor", 2, 1, 0);
    placeBuildingRaw(state.grid, "conveyor", 2, 3, 2);

    const splitter = getMasterAt(state.grid, 2, 2)!;
    splitter.item = "gear";
    stepSimulation(state, BASE_BELT_MS, 1000);
    expect(getMasterAt(state.grid, 3, 2)?.item).toBe("gear");

    splitter.item = "gear";
    stepSimulation(state, BASE_BELT_MS, 2000);
    expect(getMasterAt(state.grid, 2, 1)?.item).toBe("gear");

    splitter.item = "gear";
    stepSimulation(state, BASE_BELT_MS, 3000);
    expect(getMasterAt(state.grid, 2, 3)?.item).toBe("gear");

    clearAllBuildings(state);
    placeBuildingRaw(state.grid, "conveyor", 5, 4, 1);
    placeBuildingRaw(state.grid, "output", 6, 4, 1);
    state.warehouse.iron_ingot = 50; // storage_expansion 后基础库容 50
    const beltBeforeOutput = getMasterAt(state.grid, 5, 4)!;
    beltBeforeOutput.item = "iron_ingot";

    stepSimulation(state, BASE_BELT_MS, 5000);
    const output = getMasterAt(state.grid, 6, 4)!;
    expect(output.blocked).toBe(true);
    expect(beltBeforeOutput.item).toBe("iron_ingot");

    sellItem(state, "iron_ingot", 5);
    expect(state.stats.soldIngot).toBe(true);
    stepSimulation(state, 100, 5100);
    expect(output.blocked).toBe(false);
    expect(beltBeforeOutput.item).toBeNull();

    expect(buildFacility(state, "storage", 0, "basic_warehouse").ok).toBe(true);
    expect(getWarehouseCount(state)).toBe(1);

    expect(buyPlot(state, "iron_mine")?.level).toBe("amber");
    toggleContract(state, "c_iron", true);
    state.warehouse.iron_ore = 69;
    state.warehouse.iron_ingot = 6;
    state.month = 12;
    state.monthProg = SECONDS_PER_MONTH - 0.1;

    const notes = advanceGameTick(state, 100, 1, 10000);
    expect(state.year).toBe(2);
    expect(state.month).toBe(1);
    expect(notes.some((n) => n.message.includes("送矿被截断"))).toBe(true);
    expect(notes.some((n) => n.message.includes("月结成功"))).toBe(true);

    state.warehouse.iron_ingot = 12;
    onMonthEnd(state);
    const finalNotes = onMonthEnd(state);
    expect(state.contracts.c_iron?.active).toBe(false);
    expect(finalNotes.some((n) => n.message.includes("全部履约"))).toBe(true);

    state.warehouse.gear = 2;
    const { earn } = sellAllItems(state);
    expect(earn).toBeGreaterThan(0);

    state.warehouse.gear = 2;
    expect(npcGiftAction(state, "gear").gifted).toBe(true);
    expect(getNpcLevelInfo(state.npc.affection)).toEqual({
      lv: 1,
      goal: 30,
      pct: (15 / 30) * 100,
    });
  });

  it("externalizes all 3 NPC profiles and 3 scene backgrounds with relative GitHub Pages paths existing on disk", () => {
    const repoRoot = join(import.meta.dir, "..", "..");
    expect(NPC_PROFILE_LIST.map((p) => p.id).sort()).toEqual(["linxi", "lu", "shen"]);
    expect(Object.keys(SCENE_BACKGROUNDS).sort()).toEqual(["market", "research", "social"]);
    expect(Object.keys(NPC_PORTRAITS).sort()).toEqual(["happy", "normal", "thinking"]);

    for (const bgPath of Object.values(SCENE_BACKGROUNDS)) {
      expect(bgPath.startsWith("./assets/backgrounds/")).toBe(true);
      expect(bgPath.startsWith("/")).toBe(false);
      expect(existsSync(join(repoRoot, bgPath))).toBe(true);
    }

    for (const profile of NPC_PROFILE_LIST) {
      expect(profile.name.length).toBeGreaterThan(0);
      expect(profile.title.length).toBeGreaterThan(0);
      expect(profile.defaultLine.length).toBeGreaterThan(0);
      expect(profile.happyLines.length).toBeGreaterThan(0);
      expect(profile.thinkingLines.length).toBeGreaterThan(0);
      expect(profile.background).toBe(SCENE_BACKGROUNDS[profile.zone]);
      expect(Object.keys(profile.portraits).sort()).toEqual(["happy", "normal", "thinking"]);

      for (const relPath of Object.values(profile.portraits)) {
        expect(relPath.startsWith("./assets/portraits/")).toBe(true);
        expect(relPath.startsWith("/")).toBe(false);
        expect(existsSync(join(repoRoot, relPath))).toBe(true);
      }
    }
  });

  it("enforces architectural boundary: src/core contains zero DOM/Canvas or render/ui imports", () => {
    const coreDir = import.meta.dir;
    const files = readdirSync(coreDir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
    const forbiddenPatterns = [
      /\bdocument\b/,
      /\bwindow\b/,
      /\bCanvasRenderingContext2D\b/,
      /\bHTMLCanvasElement\b/,
      /from\s+["']\.\.\/(render|ui)/,
    ];

    for (const file of files) {
      const content = readFileSync(join(coreDir, file), "utf8");
      for (const pattern of forbiddenPatterns) {
        expect(pattern.test(content)).toBe(false);
      }
    }
  });
});
