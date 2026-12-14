import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const repo = process.env.GITHUB_REPOSITORY;
const sha = process.env.GITHUB_SHA;
const token = process.env.GITHUB_TOKEN;
const browserPath = process.env.CHROME_BIN;
assert.ok(repo && sha && token && browserPath, "missing exact-SHA browser-certification environment");

let previewUrl;
for (let attempt = 0; attempt < 60; attempt += 1) {
  const response = await fetch(`https://api.github.com/repos/${repo}/commits/${sha}/check-runs?per_page=100`, {
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28" },
  });
  assert.equal(response.status, 200, `GitHub checks HTTP ${response.status}`);
  const payload = await response.json();
  const check = (payload.check_runs || []).find((run) => run.name === "Cloudflare Pages: digital-world-catalogo-v2-lab");
  if (check?.status === "completed") {
    assert.equal(check.head_sha, sha, "Cloudflare deployed a different SHA");
    assert.equal(check.conclusion, "success", `Cloudflare deployment: ${check.conclusion}`);
    previewUrl = String(check.output?.summary || "").match(/https:\/\/[-a-z0-9]+\.digital-world-catalogo-v2-lab\.pages\.dev/i)?.[0];
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 10_000));
}
assert.ok(previewUrl, "no successful Cloudflare Preview for this exact SHA");

const browser = await chromium.launch({ headless: true, executablePath: browserPath, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(String(error)));
await mkdir("o58-evidence", { recursive: true });
try {
  const catalogResponse = await page.request.get(previewUrl);
  assert.equal(catalogResponse.status(), 200, "catalog Preview page");
  const catalogHtml = await catalogResponse.text();
  const faviconLink = 'rel="icon" type="image/svg+xml" href="/assets/dw-monogram.svg?v=dw-icon-20261214"';
  assert.ok(catalogHtml.includes(faviconLink), "catalog favicon points to compact DW monogram");
  const iconResponse = await page.request.get(previewUrl + "/assets/dw-monogram.svg?v=dw-icon-20261214");
  assert.equal(iconResponse.status(), 200, "DW favicon asset is served");
  const iconType = iconResponse.headers()["content-type"] || "";
  assert.ok(iconType.toLowerCase().includes("image/svg+xml"), "DW favicon is served as SVG");
  const iconSvg = await iconResponse.text();
  assert.ok(iconSvg.includes('tspan fill="#FE6901">D</tspan><tspan fill="#FFFFFF">W</tspan>'), "DW initials render in the favicon");
  assert.ok(iconSvg.includes('<rect width="64" height="64" fill="#080808"/>'), "DW icon uses a plain black background");
  assert.ok(!/stroke=|#0073F9/i.test(iconSvg), "DW icon has no added ring or accent");
  const manifestResponse = await page.request.get(previewUrl + "/manifest.webmanifest");
  assert.equal(manifestResponse.status(), 200, "PWA manifest is served");
  const webManifest = await manifestResponse.json();
  assert.equal(webManifest.icons?.[0]?.src, "/assets/dw-monogram.svg?v=dw-icon-20261214", "PWA manifest uses the same DW icon");
  const uploadHtml = await readFile("admin/carga/index.html", "utf8");
  assert.ok(uploadHtml.includes(faviconLink), "upload panel uses the same DW favicon");
  const workspaceSource = await readFile("admin/o58-workspace.js", "utf8");
  assert.ok(workspaceSource.includes("/api/admin/o58-load?media="), "admin thumbnails use authenticated media retrieval");

  const api = await page.request.get(`${previewUrl}/api/catalog-content`);
  assert.equal(api.status(), 200, "catalog-content Preview API");
  const payload = await api.json();
  assert.equal(payload.categories.length, 14, "14 approved category nodes arrive from D1");
  assert.ok(Array.isArray(payload.products), "catalog products arrive as an array");
  const publicIds = payload.products.map((product) => product.id);
  assert.equal(new Set(publicIds).size, publicIds.length, "public product IDs are unique");
  assert.ok(payload.products.every((product) => product.managed_o58 === true), "public records belong to the isolated O58 catalog");
  assert.ok(Array.isArray(payload.variants) && payload.variants.every((variant) => publicIds.includes(variant.product_id)), "variants refer to visible products");

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto(previewUrl, { waitUntil: "domcontentloaded", timeout: 20_000 });
    await page.locator("#categories .visualChip").first().waitFor({ state: "visible", timeout: 15_000 });
    const metrics = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth }));
    assert.equal(metrics.width, viewport.width, "browser applied requested viewport");
    assert.ok(metrics.scrollWidth <= metrics.width, `horizontal overflow at ${viewport.width}px: ${metrics.scrollWidth}px`);
    assert.equal(await page.locator("#categories .visualChip").count(), 5, "category controls render");
    const cardCount = await page.locator("#products .card").count();
    if (payload.products.length === 0) {
      assert.equal(cardCount, 0, "empty D1 does not fabricate product cards");
      assert.match(await page.locator("body").innerText(), /Aún no hay productos disponibles/);
    } else {
      assert.ok(cardCount > 0, "visible D1 products render in the catalog");
    }
    await page.screenshot({ path: `o58-evidence/preview-${viewport.width}x${viewport.height}-${sha.slice(0, 12)}.png`, fullPage: true });
  }
  assert.deepEqual(pageErrors, [], "no browser runtime errors");
  console.log(JSON.stringify({ status: "PASS", sha, previewUrl, d1: "f2fd03a2-6965-49cb-9e8f-a7f2d49000f2", categories: 14, products: payload.products.length, viewports: ["1440x900", "390x844"], horizontalOverflow: false, pageErrors: 0 }));
} finally {
  await browser.close();
}
