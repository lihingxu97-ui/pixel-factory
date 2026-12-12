import type { ItemId } from "./items";

/**
 * NPC 立绘表情类型（常规 / 开心 / 思考）
 */
export type NpcExpression = "normal" | "happy" | "thinking";

/**
 * NPC 立绘相对路径映射表（适配 GitHub Pages 子路径部署，严禁以 / 开头）
 */
export const NPC_PORTRAITS: Record<NpcExpression, string> = {
  normal: "./assets/portraits/linxi_normal.png",
  happy: "./assets/portraits/linxi_happy.png",
  thinking: "./assets/portraits/linxi_thinking.png",
};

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
 * 首次进入商会客厅的默认欢迎台词
 */
export const NPC_GREETING: NpcLine = {
  expr: "normal",
  text: "欢迎来到商会客厅！工坊起步阶段可以先用手动土炉冶炼铁锭攒启动资金，再前往研究所逐步解锁自动化科技树。",
};

/**
 * 商会代表林溪闲聊台词池（提升好感时切换为开心态）
 */
export const NPC_LINES: readonly NpcLine[] = [
  {
    expr: "happy",
    text: "工坊的运转节奏越来越稳了！解锁【简易物流】后，用十字交叉带可以让两条不同方向的传送带互不干扰地立体穿行哦。",
  },
  {
    expr: "happy",
    text: "看到你亲手把供应链一点点自动化起来真的很棒！如果担心原料投放过量占满仓库，试试原料进口的【定量投放】模式吧。",
  },
  {
    expr: "happy",
    text: "按一下 R 键就能旋转 2×1 和 2×2 建筑的进出口方向，青色 IN 是入口，琥珀色 OUT 是出口，配合空格暂停规划超顺手！",
  },
];

/**
 * 行情与经营策略提示池（询问行情或冷却思考态展示）
 */
export const NPC_MARKET_TIPS: readonly string[] = [
  "📊 行情分析：铁矿 10G + 煤炭 15G 冶炼出铁锭可卖 40G（净赚 15G）；进一步加工成铁齿轮可卖 90G，利润率翻倍！",
  "⚡ 电网建议：风力发电机零耗材但单座仅 +15kW；若要同时驱动组装机与精密工坊，尽早点亮【火力发电】与【电网储能】会更稳。",
  "📦 仓储与合约：解锁【仓储扩容】后，可在工坊设施里花 80G 把基础仓库原地升级成 +50 库容的中转仓库，随后就能冲刺大宗合约了。",
  "💎 终极盈利：点亮经营分支终极节点【精益管理】后，全厂加工速度 +20%，所有成品售价再涨 15%（精密机械单价直达 299G）！",
];

/**
 * 可赠送礼品配置表
 */
export const NPC_GIFTS: Record<NpcGiftConfig["itemId"], NpcGiftConfig> = {
  gear: { itemId: "gear", need: 2, points: 15 },
  precision_mech: { itemId: "precision_mech", need: 1, points: 35 },
};
