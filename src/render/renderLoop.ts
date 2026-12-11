import { drawFactory } from "./factoryRenderer";
import type { RenderViewState } from "./types";

/**
 * Canvas 渲染循环控制器（Render Gating：仅在生产区激活时运行）
 */
export interface CanvasRenderController {
  start(): void;
  stop(): void;
  isRunning(): boolean;
}

/**
 * 创建带页面可见门控的 Canvas 渲染循环控制器
 */
export function createCanvasRenderController(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  shouldRender: () => boolean,
  getViewState: () => RenderViewState,
): CanvasRenderController {
  let animId: number | null = null;

  const loop = (ts: number): void => {
    if (!shouldRender()) {
      animId = null;
      return;
    }
    drawFactory(ctx, canvas.width, canvas.height, ts, getViewState());
    animId = requestAnimationFrame(loop);
  };

  return {
    start(): void {
      if (animId !== null || !shouldRender()) return;
      animId = requestAnimationFrame(loop);
    },
    stop(): void {
      if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    },
    isRunning(): boolean {
      return animId !== null;
    },
  };
}
