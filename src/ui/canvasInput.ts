import type { GridPos } from "../core/types";
import { GRID_H, GRID_W } from "../data/config";

function getCellFromEvent(canvas: HTMLCanvasElement, e: MouseEvent): GridPos | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const relX = e.clientX - rect.left;
  const relY = e.clientY - rect.top;
  if (relX < 0 || relY < 0 || relX >= rect.width || relY >= rect.height) return null;
  const x = Math.floor((relX / rect.width) * GRID_W);
  const y = Math.floor((relY / rect.height) * GRID_H);
  if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return null;
  return { x, y };
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

/**
 * 绑定画布鼠标建造/拖拽/右键拆除，以及 Space/R/Esc 全局快捷键（输入框聚焦时自动忽略）
 */
export function bindCanvasAndKeyboardInput(
  canvas: HTMLCanvasElement,
  handlers: {
    onPlace: (x: number, y: number, isDrag: boolean) => void;
    onRightClickDemolish: (x: number, y: number) => void;
    onHoverChange: (pos: GridPos | null) => void;
    isDraggableTool: () => boolean;
    onTogglePause: () => void;
    onRotate: () => void;
    onCancel: () => void;
  },
): void {
  let isDragging = false;

  canvas.addEventListener("mousedown", (e) => {
    const pos = getCellFromEvent(canvas, e);
    if (!pos) return;
    if (e.button === 2) {
      handlers.onRightClickDemolish(pos.x, pos.y);
      return;
    }
    if (e.button !== 0) return;
    isDragging = true;
    handlers.onPlace(pos.x, pos.y, false);
  });

  canvas.addEventListener("mousemove", (e) => {
    const pos = getCellFromEvent(canvas, e);
    handlers.onHoverChange(pos);
    if (pos && isDragging && handlers.isDraggableTool()) {
      handlers.onPlace(pos.x, pos.y, true);
    }
  });

  window.addEventListener("mouseup", () => {
    isDragging = false;
  });

  canvas.addEventListener("mouseleave", () => {
    handlers.onHoverChange(null);
  });

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });

  window.addEventListener("keydown", (e) => {
    if (isEditableTarget(e.target)) return;
    if (e.code === "Space") {
      e.preventDefault();
      handlers.onTogglePause();
    } else if (e.key === "r" || e.key === "R") {
      handlers.onRotate();
    } else if (e.key === "Escape") {
      e.preventDefault();
      handlers.onCancel();
    }
  });
}
