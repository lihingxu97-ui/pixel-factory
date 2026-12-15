import type { Direction, GameState, GridPos } from "../core/types";
import type { ToolId } from "../data/buildings";

/**
 * 渲染器所需的只读视图状态快照
 */
export interface RenderViewState {
  readonly state: GameState;
  readonly isPaused: boolean;
  readonly selectedTool: ToolId | null;
  readonly currentDir: Direction;
  readonly hoverCell: GridPos | null;
}
