import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

const result = await Bun.build({
  entrypoints: ["src/main.ts"],
  outdir: "dist",
  target: "browser",
  publicPath: "./",
  naming: "[name]-[hash].[ext]",
  minify: true,
  sourcemap: "linked",
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

const entryOutput = result.outputs.find((output) => output.kind === "entry-point");
if (!entryOutput) {
  console.error("Missing entry-point bundle output from Bun.build");
  process.exit(1);
}
const jsFileName = basename(entryOutput.path);

// 为样式与脚本生成内容哈希文件名，彻底避免 GitHub Pages 静态资源缓存错配
const cssBytes = readFileSync("src/style.css");
const cssHash = new Bun.CryptoHasher("sha256").update(cssBytes).digest("hex").slice(0, 8);
const cssFileName = `style-${cssHash}.css`;
writeFileSync(`dist/${cssFileName}`, cssBytes);

const rawHtml = readFileSync("index.html", "utf8");
if (!rawHtml.includes('href="./style.css"') || !rawHtml.includes('src="./main.js"')) {
  console.error("Failed to rewrite ./style.css or ./main.js references in index.html");
  process.exit(1);
}
const builtHtml = rawHtml
  .replace('href="./style.css"', `href="./${cssFileName}"`)
  .replace('src="./main.js"', `src="./${jsFileName}"`);
writeFileSync("dist/index.html", builtHtml, "utf8");

const outputs = [
  ...result.outputs.map((output) => output.path),
  "dist/index.html",
  `dist/${cssFileName}`,
];

if (existsSync("assets")) {
  cpSync("assets", "dist/assets", { recursive: true });
  outputs.push("dist/assets/");
}

console.log("Built Pixel Factory:");
for (const outputPath of outputs) {
  console.log(`  - ${outputPath}`);
}
