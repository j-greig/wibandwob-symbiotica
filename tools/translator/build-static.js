import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(rootDir, "../../website-symbiotica/translator");

const sourceHtml = path.join(rootDir, "index.html");
const sourceCss = path.join(rootDir, "style.css");
const targetHtml = path.join(distDir, "index.html");
const targetCss = path.join(distDir, "style.css");

const run = async () => {
  const html = await fs.readFile(sourceHtml, "utf8");
  const adjustedHtml = html.replace("./dist/main.js", "./main.js");
  await fs.mkdir(distDir, { recursive: true });
  await fs.writeFile(targetHtml, adjustedHtml, "utf8");
  await fs.copyFile(sourceCss, targetCss);
};

run().catch((err) => {
  process.stderr.write(`build-static failed: ${err.message}\n`);
  process.exit(1);
});
