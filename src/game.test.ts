import { describe, expect, it } from "bun:test";
import {
  createInitialState,
  DEFAULT_CELL_SIZE,
  DEFAULT_GRID_HEIGHT,
  DEFAULT_GRID_WIDTH,
  stepGame,
} from "./game";

describe("pixel-factory game logic", () => {
  it("creates initial state with expected defaults", () => {
    const state = createInitialState();

    expect(state.width).toBe(DEFAULT_GRID_WIDTH);
    expect(state.height).toBe(DEFAULT_GRID_HEIGHT);
    expect(state.cellSize).toBe(DEFAULT_CELL_SIZE);
    expect(state.x).toBe(0);
    expect(state.y).toBe(Math.floor(DEFAULT_GRID_HEIGHT / 2));
    expect(state.dx).toBe(1);
    expect(state.dy).toBe(0);
    expect(state.tick).toBe(0);
  });

  it("advances position and tick on each step without mutating previous state", () => {
    const initial = createInitialState({ x: 2, y: 4, dx: 1, dy: 0 });
    const next = stepGame(initial);

    expect(initial.x).toBe(2);
    expect(initial.tick).toBe(0);

    expect(next.x).toBe(3);
    expect(next.y).toBe(4);
    expect(next.tick).toBe(1);
  });

  it("wraps coordinates around grid boundaries in both directions", () => {
    const rightEdge = createInitialState({ width: 8, height: 6, x: 7, y: 5, dx: 1, dy: 1 });
    const wrappedForward = stepGame(rightEdge);
    expect(wrappedForward.x).toBe(0);
    expect(wrappedForward.y).toBe(0);

    const leftEdge = createInitialState({ width: 8, height: 6, x: 0, y: 0, dx: -1, dy: -1 });
    const wrappedBackward = stepGame(leftEdge);
    expect(wrappedBackward.x).toBe(7);
    expect(wrappedBackward.y).toBe(5);
  });
});
