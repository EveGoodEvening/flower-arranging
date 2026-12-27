import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { build } from "vite";

// Keep the hosted build untouched. A local file cannot reliably load
// sibling ES modules, WebGL textures or notices via fetch on file://.
const images = {};
for (const group of ["catalog", "materials", "studio"]) {
  for (const file of await readdir("public/" + group)) {
    if (!file.endsWith(".webp")) continue;
    const path = group + "/" + file;
    images[path] = "data:image/webp;base64," + (await readFile("public/" + path, "base64"));
  }
}
const result = await build({
  define: { "import.meta.env.OFFLINE_IMAGES": JSON.stringify(images) },
  build: {
    lib: { entry: "src/main.ts", name: "FlowerArranging", formats: ["iife"] },
    write: false,
    copyPublicDir: false,
  },
});
const output = [result].flat().flatMap((bundle) => bundle.output);
const script = output.find((item) => item.type === "chunk")?.code;
const css = output.find((item) => item.fileName.endsWith(".css"))?.source;
if (!script || !css || output.length !== 2) throw new Error("Expected one script and one stylesheet");

const notices = await readFile("public/THIRD_PARTY_NOTICES.txt", "base64");
const template = await readFile("index.html", "utf8");
const html = template
  .replace(/<link\b[^>]*https:\/\/fonts\.[^>]*>/g, "")
  .replace('href="%BASE_URL%"', 'href="#"')
  .replace("</head>", () => `<style>${css}</style></head>`)
  .replace(
    'href="%BASE_URL%THIRD_PARTY_NOTICES.txt"',
    `download="THIRD_PARTY_NOTICES.txt" href="data:text/plain;charset=utf-8;base64,${notices}"`,
  )
  .replace("查看原文（新窗口）", "下载原文")
  .replace(
    '<script type="module" src="/src/main.ts"></script>',
    () => `<script>${script.replace(/<\/script/gi, "<\\/script")}</script>`,
  );
if (html.includes("%BASE_URL%") || !html.includes(notices) || !html.includes("data:image/webp;"))
  throw new Error("Could not inline the studio or its assets");

await mkdir("output", { recursive: true });
await writeFile("output/插花游戏.html", html);
console.log(
  `output/插花游戏.html · ${Object.keys(images).length} images · ${Buffer.byteLength(html)} bytes`,
);
