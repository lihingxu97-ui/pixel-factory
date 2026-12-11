# pixel-factory

A simple game

## Development Environment

This project uses a zero-dependency TypeScript setup powered by preinstalled offline tooling (`bun`, `node`, `eslint`, and `prettier`), configured via `.agents/environment.json`.

### Available Scripts

- `bun run dev` — Start the local Bun development server (default port `5173`, override with `PORT`) and bundle `src/main.ts` on demand.
- `bun run build` — Build the production browser bundle and copy static assets into `dist/`.
- `bun test` — Run unit tests with Bun's built-in test runner.
- `bun run lint` — Lint JavaScript configuration files with ESLint.
- `bun run format` / `bun run format:check` — Format files or verify formatting with Prettier.
- `bun run check` — Run `format:check`, `lint`, `test`, and `build` in sequence.

### Cloud Environment Setup

[`.agents/environment.json`](.agents/environment.json) verifies required preinstalled tools (`bun`, `node`, `eslint`, `prettier`), runs `bun run build` during environment initialization, and registers the `dev` background terminal running `bun run dev`.
