import type { ItemId } from "./items";

/**
 * 角色唯一标识（林溪 / 陆怀安 / 沈知微）
 */
export type NpcId = "linxi" | "lu" | "shen";

/**
 * NPC 立绘表情类型（常规 / 开心 / 思考）
 */
export type NpcExpression = "normal" | "happy" | "thinking";

/**
 * 接入立绘与场景背景的功能区标识
 */
export type SceneZoneId = "social" | "market" | "research";

/**
 * 统一角色与功能区视觉配置定义
 */
export interface NpcProfile {
  readonly id: NpcId;
  readonly zone: SceneZoneId;
  readonly name: string;
  readonly englishName: string;
  readonly title: string;
  readonly background: string;
  readonly portraits: Record<NpcExpression, string>;
  readonly defaultLine: string;
  readonly happyLines: readonly string[];
  readonly thinkingLines: readonly string[];
}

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
 * 三大功能区场景背景相对路径映射表（严禁以 / 开头，适配 GitHub Pages 子路径部署）
 */
export const SCENE_BACKGROUNDS: Record<SceneZoneId, string> = {
  social: "./assets/backgrounds/guild_hall.png",
  market: "./assets/backgrounds/trading_market.png",
  research: "./assets/backgrounds/research_lab.png",
};

/**
 * 三位功能区代表 NPC 全量配置表（路径与台词均由此集中管理）
 */
export const NPC_PROFILES: Record<NpcId, NpcProfile> = {
  linxi: {
    id: "linxi",
    zone: "social",
    name: "林溪",
    englishName: "Lin Xi",
    title: "商会特派代表",
    background: SCENE_BACKGROUNDS.social,
    portraits: {
      normal: "./assets/portraits/linxi_normal.png",
      happy: "./assets/portraits/linxi_happy.png",
      thinking: "./assets/portraits/linxi_thinking.png",
    },
    defaultLine:
      "欢迎来到商会客厅！工坊起步阶段可以先用手动土炉冶炼铁锭攒启动资金，再前往研究所逐步解锁自动化科技树。",
    happyLines: [
      "工坊的运转节奏越来越稳了！解锁【简易物流】后，用十字交叉带可以让两条不同方向的传送带互不干扰地立体穿行哦。",
      "看到你亲手把供应链一点点自动化起来真的很棒！如果担心原料投放过量占满仓库，试试原料进口的【定量投放】模式吧。",
      "按一下 R 键就能旋转 2×1 和 2×2 建筑的进出口方向，青色 IN 是入口，琥珀色 OUT 是出口，配合空格暂停规划超顺手！",
    ],
    thinkingLines: [
      "📊 行情分析：铁矿 10G + 煤炭 15G 冶炼出铁锭可卖 40G（净赚 15G）；进一步加工成铁齿轮可卖 90G，利润率翻倍！",
      "⚡ 电网建议：风力发电机零耗材但单座仅 +15kW；若要同时驱动组装机与精密工坊，尽早点亮【火力发电】与【电网储能】会更稳。",
      "📦 仓储与合约：解锁【仓储扩容】后，可在工坊设施里花 80G 把基础仓库原地升级成 +50 库容的中转仓库，随后就能冲刺大宗合约了。",
      "💎 终极盈利：点亮经营分支终极节点【精益管理】后，全厂加工速度 +20%，所有成品售价再涨 15%（精密机械单价直达 299G）！",
    ],
  },
  lu: {
    id: "lu",
    zone: "market",
    name: "陆怀安",
    englishName: "Lu Huai'an",
    title: "交易所掌柜",
    background: SCENE_BACKGROUNDS.market,
    portraits: {
      normal: "./assets/portraits/lu_normal.png",
      happy: "./assets/portraits/lu_happy.png",
      thinking: "./assets/portraits/lu_thinking.png",
    },
    defaultLine: "欢迎光临像素大宗交易所！铁矿煤炭现货充足，随时按市场牌价买卖交割。",
    happyLines: [
      "银货两讫，账目清清爽爽！多建几条自动化产线，利润还能再翻一倍。",
      "这批货成色不错，价码公道！欢迎随时回来清仓或补货。",
      "买卖顺畅，仓库流转也活起来了，祝您财源广进！",
    ],
    thinkingLines: [
      "这笔账有点棘手……资金、库存或仓库余量暂不满足交易条件，请先核对一下。",
      "巧妇难为无米之炊啊，先确认钱包、库存件数和【工坊设施】的库容上限再成交吧。",
      "账房天平两边没法配平，当前无法交割——点击【一键清仓】或扩容仓库都能解燃眉之急。",
    ],
  },
  shen: {
    id: "shen",
    zone: "research",
    name: "沈知微",
    englishName: "Shen Zhiwei",
    title: "研究所首席学者",
    background: SCENE_BACKGROUNDS.research,
    portraits: {
      normal: "./assets/portraits/shen_normal.png",
      happy: "./assets/portraits/shen_happy.png",
      thinking: "./assets/portraits/shen_thinking.png",
    },
    defaultLine: "工业科技树共三条分支、十二个课题节点。物资就绪后随时可以立项推演！",
    happyLines: [
      "实验验证一次通过！新的工业图纸与产线权限已写入工坊档案。",
      "太棒了，热力学与机械传动参数完美契合，科研进度又向前迈了一大步！",
      "构想清晰、指标达标！快去产线与交易区看看解锁后的新能力吧。",
    ],
    thinkingLines: [
      "正在对照蓝图推演工艺参数与能耗曲线，请稍候片刻……",
      "科研线全速运转中！把工坊的自动化和发电架构升级上去，后面还能解锁更尖端的技术。",
      "单线研发需要精密验算；若开启全局暂停，当前倒计时也会安全冻结。",
    ],
  },
};

/**
 * NPC 全量配置数组（便于遍历校验与预加载）
 */
export const NPC_PROFILE_LIST: readonly NpcProfile[] = [
  NPC_PROFILES.linxi,
  NPC_PROFILES.lu,
  NPC_PROFILES.shen,
];

/**
 * 林溪立绘映射快捷导出（兼容已有测试与模块引用）
 */
export const NPC_PORTRAITS: Record<NpcExpression, string> = NPC_PROFILES.linxi.portraits;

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
  text: NPC_PROFILES.linxi.defaultLine,
};

/**
 * 商会代表林溪闲聊台词池（提升好感时切换为开心态）
 */
export const NPC_LINES: readonly NpcLine[] = NPC_PROFILES.linxi.happyLines.map((text) => ({
  expr: "happy",
  text,
}));

/**
 * 行情与经营策略提示池（询问行情或冷却思考态展示）
 */
export const NPC_MARKET_TIPS: readonly string[] = NPC_PROFILES.linxi.thinkingLines;

/**
 * 可赠送礼品配置表
 */
export const NPC_GIFTS: Record<NpcGiftConfig["itemId"], NpcGiftConfig> = {
  gear: { itemId: "gear", need: 2, points: 15 },
  precision_mech: { itemId: "precision_mech", need: 1, points: 35 },
};
