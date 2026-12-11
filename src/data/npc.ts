import type { ItemId } from "./items";

/**
 * NPC 立绘表情类型
 */
export type NpcExpression = "smile" | "happy" | "surprised";

/**
 * NPC 对话条目
 */
export interface NpcLine {
  readonly expr: NpcExpression;
  readonly text: string;
}

/**
 * NPC 赠礼参数配置
 */
export interface NpcGiftConfig {
  readonly itemId: Extract<ItemId, "gear" | "precision_mech">;
  readonly need: number;
  readonly points: number;
}

/**
 * 每次闲聊增加的好感度
 */
export const NPC_CHAT_AFFECTION = 8;

/**
 * NPC 好感度升级阈值
 */
export const NPC_LEVEL_THRESHOLDS = {
  lv2: 30,
  lv3: 100,
} as const;

/**
 * 商会代表林溪闲聊台词池
 */
export const NPC_LINES: readonly NpcLine[] = [
  {
    expr: "smile",
    text: "欢迎来到商会客厅！v0.3 的 2×1 熔炼炉和 2×2 精密工坊是不是让工厂布局瞬间有“解谜”的味道了？",
  },
  {
    expr: "surprised",
    text: "注意看顶部的仓库容量条哦！一旦爆仓，成品出口会亮红灯拒收，整条传送带都会堵成一排，但放心——货物绝不会被销毁！",
  },
  {
    expr: "happy",
    text: "按一下 R 键就能旋转 2×1 和 2×2 建筑的进出口方向，青色 IN 是入口，琥珀色 OUT 是出口，配合空格暂停规划超顺手！",
  },
];

/**
 * 可赠送礼品配置表
 */
export const NPC_GIFTS: Record<NpcGiftConfig["itemId"], NpcGiftConfig> = {
  gear: { itemId: "gear", need: 2, points: 15 },
  precision_mech: { itemId: "precision_mech", need: 1, points: 35 },
};
