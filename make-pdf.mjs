// Membuat devito-lalaland.pdf dari index.html (stylesheet @media print).
// Pakai: npm run pdf   (sekali saja: npm i && npx playwright install chromium)
// PDF hanya untuk arsip pribadi; sudah masuk .gitignore.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT = join(ROOT, "devito-lalaland.pdf");
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".mjs": "text/javascript", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".json": "application/json" };

// server statis sederhana untuk folder proyek
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = normalize(join(ROOT, path === "/" ? "index.html" : path));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[extname(file).toLowerCase()] || "application/octet-stream" }).end(body);
  } catch { res.writeHead(404).end("not found"); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.emulateMedia({ media: "print" });
  // tunggu font & semua thumbnail termuat
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(img => img.complete ? null :
      new Promise(r => { img.addEventListener("load", r, { once: true }); img.addEventListener("error", r, { once: true }); })));
  });
  const broken = await page.evaluate(() =>
    [...document.querySelectorAll(".pclip img")].filter(i => !i.naturalWidth).map(i => i.src));
  if (broken.length) console.warn("Thumbnail gagal dimuat:", broken);
  // Margin 14 mm dibuat oleh @media print (padding per halaman), bukan oleh margin
  // PDF: Chrome tidak mewarnai area margin, sehingga latar gelap akan berbingkai putih.
  await page.pdf({ path: OUT, format: "A4", printBackground: true, preferCSSPageSize: true,
    margin: { top: "0", right: "0", bottom: "0", left: "0" } });
  console.log("PDF tersimpan:", OUT);
} finally {
  await browser.close();
  server.close();
}
