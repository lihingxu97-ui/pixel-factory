import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

const result = await Bun.build({
  entrypoints: ["src/main.ts"],
  outdir: "dist",
  target: "browser",
  publicPath: "./",
  minify: true,
  sourcemap: "linked",
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

copyFileSync("index.html", "dist/index.html");
copyFileSync("src/style.css", "dist/style.css");

const outputs = [
  ...result.outputs.map((output) => output.path),
  "dist/index.html",
  "dist/style.css",
];

if (existsSync("assets")) {
  cpSync("assets", "dist/assets", { recursive: true });
  outputs.push("dist/assets/");
}

console.log("Built Pixel Factory:");
for (const outputPath of outputs) {
  console.log(`  - ${outputPath}`);
}
