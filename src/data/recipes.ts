import type { BuildingId } from "./buildings";
import type { ItemId } from "./items";

/**
 * 生产配方静态定义
 */
export interface RecipeDef {
  readonly id: string;
  readonly building: BuildingId;
  readonly inputs: Partial<Record<ItemId, number>>;
  readonly output: ItemId;
  readonly durationMs: number;
}

/**
 * v0.3 全生产建筑配方表（同建筑内按声明顺序匹配优先级）
 */
export const RECIPES: readonly RecipeDef[] = [
  {
    id: "smelt_iron",
    building: "electric_smelter",
    inputs: { iron_ore: 1 },
    output: "iron_ingot",
    durationMs: 2400,
  },
  {
    id: "smelt_copper",
    building: "electric_smelter",
    inputs: { copper_ore: 1 },
    output: "copper_ingot",
    durationMs: 2400,
  },
  {
    id: "assemble_gear",
    building: "assembler",
    inputs: { iron_ingot: 1 },
    output: "gear",
    durationMs: 3600,
  },
  {
    id: "assemble_wire",
    building: "assembler",
    inputs: { copper_ingot: 1 },
    output: "copper_wire",
    durationMs: 3600,
  },
  {
    id: "craft_precision_mech",
    building: "precision_workshop",
    inputs: { gear: 1, copper_wire: 1 },
    output: "precision_mech",
    durationMs: 4800,
  },
];

/**
 * 查询指定建筑支持的全部配方
 */
export function getRecipesForBuilding(building: BuildingId): readonly RecipeDef[] {
  return RECIPES.filter((recipe) => recipe.building === building);
}

/**
 * 判断指定物品是否为该建筑任意配方所需的合法原料
 */
export function isAcceptedMachineInput(building: BuildingId, itemId: ItemId): boolean {
  return RECIPES.some((recipe) => recipe.building === building && (recipe.inputs[itemId] ?? 0) > 0);
}

/**
 * 根据机器缓存区查找第一个满足原料数量的可执行配方
 */
export function findReadyRecipe(
  building: BuildingId,
  buf: Partial<Record<ItemId, number>>,
): RecipeDef | null {
  for (const recipe of RECIPES) {
    if (recipe.building !== building) continue;
    const entries = Object.entries(recipe.inputs) as [ItemId, number][];
    const ready = entries.every(([itemId, required]) => (buf[itemId] ?? 0) >= required);
    if (ready) return recipe;
  }
  return null;
}

/**
 * 获取指定生产建筑的单次加工耗时（用于渲染进度条归一化）
 */
export function getBuildingProcessDurationMs(building: BuildingId): number {
  const recipe = RECIPES.find((item) => item.building === building);
  return recipe ? recipe.durationMs : 0;
}
