import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../app.js", import.meta.url), "utf8");
const line = prefix => source.split("\n").find(x => x.startsWith(prefix));

test("ficha sequence follows the visible filtered order and selected collection model", () => {
  const fn = line("function fichaSequence()");
  assert.ok(fn);
  const first = { id: "A", active: true };
  const group = { id: "G", collection: true, active: true };
  const model1 = { id: "G1", active: true };
  const model2 = { id: "G2", active: true };
  const last = { id: "B", active: true };
  const sequence = new Function("visible", "CATALOG", "selectedVariants", "models",
    `${fn};return fichaSequence`)(
      () => [first, group, last],
      { products: [first, group, model1, model2, last] },
      { G: "G2" },
      () => [model1, model2]
    );
  assert.deepEqual(sequence().map(p => p.id), ["A", "G2", "B"]);
});

test("WhatsApp consult and cart include public product links, but never a private LAN URL", () => {
  const required = ["function productLink(", "function whatsappProductLink(", "function ticketMessage(", "function orderUrl(", "function consult("];
  for (const prefix of required) assert.ok(line(prefix), `Missing ${prefix}`);
  const build = origin => new Function(
    "location", "window", "PHONE", "hasPrice", "currentPrice", "money", "shortCode",
    `${line("function productLink(")}
${line("function whatsappProductLink(")}
${line("function ticketMessage(")}
${line("function orderUrl(")}
${line("function consult(")}
return {ticketMessage, orderUrl, consult}`
  )(
    new URL(origin),
    { isSecureContext: origin.startsWith("https:") },
    "584146501818",
    p => typeof p.price === "number",
    p => p.promoActive ? p.promoPrice : p.price,
    n => "$" + Number(n).toFixed(2),
    p => p.id.replace(/^DW-SON-/, "S")
  );
  const p1 = { id: "DW-SON-044", name: "STAR AUDIO MS-DR1250 + MS-DFS2", price: 120, promoPrice: 95, promoActive: true, qty: 1 };
  const p2 = { id: "DW-SON-043", name: "STAR AUDIO S043", price: 80, qty: 2 };

  const local = build("http://192.168.1.74:4173");
  const localConsult = new URL(local.consult(p1)).searchParams.get("text");
  assert.match(localConsult, /S044/);
  assert.doesNotMatch(localConsult, /192\.168\.1\.74/);

  const publicOrigin = "https://catalogo.example";
  const publicApi = build(publicOrigin);
  const consult = new URL(publicApi.consult(p1)).searchParams.get("text");
  assert.match(consult, /https:\/\/catalogo\.example\/p\/DW-SON-044/);
  assert.match(consult, /\$95\.00/);

  const order = publicApi.ticketMessage([p1, p2]);
  assert.match(order, /https:\/\/catalogo\.example\/p\/DW-SON-044/);
  assert.match(order, /https:\/\/catalogo\.example\/p\/DW-SON-043/);
  assert.match(new URL(publicApi.orderUrl([p1, p2])).searchParams.get("text"), /S044/);
});

test("zoom gestures suppress page scroll and map horizontal to photos and vertical to products", () => {
  const touchStyle = line('const zoomImg=$("#zoomImage")');
  const handler = line('zoomImg.addEventListener("touchend"');
  assert.match(touchStyle, /touchAction="pan-y pinch-zoom"/);
  assert.match(handler, /classifySwipe\(dx,dy,\{threshold:48,ratio:1\.35\}\)==="horizontal"/);
  assert.match(handler, /stepZoom\(dx<0\?1:-1\)/);
  assert.match(handler, /classifySwipe\(dx,dy,\{threshold:75,ratio:1\.3\}\)==="vertical"/);
  assert.match(handler, /detailStep\(dy<0\?1:-1\)/);
  assert.match(handler, /zoomPhotos=gallery\(detailCurrent\);zoomIndex=0;updateZoom\(\)/);
  assert.match(handler, /\{passive:false\}/);
});