import { createInitialState, renderGame, stepGame } from "./game";

const STEP_INTERVAL_MS = 120;

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas");
if (!canvas) {
  throw new Error("Missing #game-canvas element");
}

const context = canvas.getContext("2d");
if (!context) {
  throw new Error("2D canvas context is unavailable");
}

let state = createInitialState();
canvas.width = state.width * state.cellSize;
canvas.height = state.height * state.cellSize;

let lastStepTime = performance.now();

function frame(now: number): void {
  if (now - lastStepTime >= STEP_INTERVAL_MS) {
    state = stepGame(state);
    lastStepTime = now;
  }

  renderGame(context, state);
  requestAnimationFrame(frame);
}

renderGame(context, state);
requestAnimationFrame(frame);
