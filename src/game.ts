export const DEFAULT_GRID_WIDTH = 32;
export const DEFAULT_GRID_HEIGHT = 18;
export const DEFAULT_CELL_SIZE = 10;

export interface GameState {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
  readonly tick: number;
}

export interface InitialStateOptions {
  width?: number;
  height?: number;
  cellSize?: number;
  x?: number;
  y?: number;
  dx?: number;
  dy?: number;
}

export function createInitialState(options: InitialStateOptions = {}): GameState {
  return {
    width: options.width ?? DEFAULT_GRID_WIDTH,
    height: options.height ?? DEFAULT_GRID_HEIGHT,
    cellSize: options.cellSize ?? DEFAULT_CELL_SIZE,
    x: options.x ?? 0,
    y: options.y ?? Math.floor((options.height ?? DEFAULT_GRID_HEIGHT) / 2),
    dx: options.dx ?? 1,
    dy: options.dy ?? 0,
    tick: 0,
  };
}

function wrapCoord(value: number, limit: number): number {
  return ((value % limit) + limit) % limit;
}

export function stepGame(state: GameState): GameState {
  const nextX = wrapCoord(state.x + state.dx, state.width);
  const nextY = wrapCoord(state.y + state.dy, state.height);

  return {
    ...state,
    x: nextX,
    y: nextY,
    tick: state.tick + 1,
  };
}

export function renderGame(ctx: CanvasRenderingContext2D, state: GameState): void {
  const canvasWidth = state.width * state.cellSize;
  const canvasHeight = state.height * state.cellSize;

  ctx.fillStyle = "#161b22";
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  ctx.strokeStyle = "#21262d";
  ctx.lineWidth = 1;
  for (let col = 0; col <= state.width; col += 1) {
    const px = col * state.cellSize;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, canvasHeight);
    ctx.stroke();
  }
  for (let row = 0; row <= state.height; row += 1) {
    const py = row * state.cellSize;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(canvasWidth, py);
    ctx.stroke();
  }

  // Conveyor rail highlight
  const railY = state.y * state.cellSize;
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(0, railY, canvasWidth, state.cellSize);

  // Moving pixel block
  const blockX = state.x * state.cellSize;
  const blockY = state.y * state.cellSize;
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(blockX + 1, blockY + 1, state.cellSize - 2, state.cellSize - 2);

  ctx.fillStyle = "#bae6fd";
  ctx.fillRect(blockX + 2, blockY + 2, 2, 2);
}
