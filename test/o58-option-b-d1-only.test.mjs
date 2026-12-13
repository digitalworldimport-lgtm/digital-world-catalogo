import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { onRequestGet as catalogContent } from "../functions/api/catalog-content.js";
import { onRequestGet as catalogPrices } from "../functions/api/catalog-prices.js";
import { onRequestGet as metaFeed } from "../functions/api/meta-feed.js";
import { onRequestGet as publicPrices } from "../functions/api/public-prices.js";
import { onRequestGet as productInteractions, onRequestPost as recordInteraction } from "../functions/api/product-interactions.js";
import { onRequestGet as legacyProduct } from "../functions/p/[id].js";

const schema = readFileSync(new URL("../../relevo_v8/O58-opcion-B-local/schema.sql", import.meta.url), "utf8");

function localD1(db) {
  return {
    prepare(sql) {
      let values = [];
      const statement = {
        bind(...args) { values = args; return statement; },
        async all() { return { results: db.prepare(sql).all(...values) }; },
        async first() { return db.prepare(sql).get(...values) ?? null; },
        async run() { return { success: true, ...db.prepare(sql).run(...values) }; },
      };
      return statement;
    },
  };
}

test("O58 Option B serves only catalog records from the isolated D1 schema", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  const env = { CATALOG_DB: localD1(db), O58_LAB_ONLY: "1" };
  const request = new Request("https://catalog.example/", { headers: { Origin: "https://catalog.example" } });

  let response = await catalogContent({ env });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).products, [], "fresh approved schema has no seeded/sample products");

  response = await catalogPrices({ env });
  assert.deepEqual((await response.json()).products, []);

  response = await metaFeed({ request, env });
  assert.equal(response.status, 200);
  assert.equal((await response.text()).trim().split("\r\n").length, 1, "feed contains only its header when D1 is empty");

  response = await publicPrices({ request, env });
  assert.equal(response.status, 404, "public download remains disabled by the clean schema default");

  response = await productInteractions({ env });
  assert.deepEqual(await response.json(), { likes: {}, views: {}, publicViews: false }, "interactions start empty without static products");

  response = await legacyProduct({ request, params: { id: "DW-SON-999" }, env });
  assert.equal(response.status, 302, "unknown legacy product links return to the independent catalog root");
  assert.equal(response.headers.get("Location"), "https://catalog.example/");

  db.prepare("INSERT INTO catalog_products(product_id,record_type,name,category_id,subcategory_id,description,image_path,gallery_json) VALUES(?,?,?,?,?,?,?,?)")
    .run("DW-SON-101", "product", "D1 activo", "cat-sonido-para-carros", "sub-cornetas", "", "assets/101.webp", '["assets/101.webp"]');
  db.prepare("INSERT INTO catalog_prices(product_id,regular_cents,active) VALUES(?,?,1)").run("DW-SON-101", 12500);
  db.prepare("INSERT INTO catalog_products(product_id,record_type,name,category_id,image_path,gallery_json) VALUES(?,?,?,?,?,?)")
    .run("DW-SON-102", "product", "D1 inactivo", "cat-sonido-para-carros", "assets/102.webp", '["assets/102.webp"]');
  db.prepare("INSERT INTO catalog_prices(product_id,regular_cents,active) VALUES(?,?,0)").run("DW-SON-102", 9900);

  db.prepare("INSERT INTO catalog_products(product_id,record_type,name,category_id,subcategory_id,image_path,gallery_json) VALUES(?,?,?,?,?,?,?)")
    .run("DW-REB-901", "collection", "Colección D1 QA", "cat-munecas", "sub-munecas-reborn-interactivas", "assets/101.webp", '["assets/101.webp"]');
  db.prepare("INSERT INTO catalog_products(product_id,record_type,name,category_id,subcategory_id,image_path,gallery_json,variant_group_id,variant_order) VALUES(?,?,?,?,?,?,?,?,?)")
    .run("DW-REB-902", "product", "Variante D1 QA", "cat-munecas", "sub-munecas-reborn-interactivas", "assets/101.webp", '["assets/101.webp"]', "DW-REB-901", 1);
  db.prepare("INSERT INTO catalog_prices(product_id,regular_cents,active) VALUES(?,?,1)").run("DW-REB-902", 2500);
  db.prepare("INSERT INTO catalog_products(product_id,record_type,name,category_id,image_path,gallery_json,variant_group_id,variant_order) VALUES(?,?,?,?,?,?,?,?)")
    .run("DW-REB-903", "product", "Variante sin colección", "cat-munecas", "assets/101.webp", '["assets/101.webp"]', "PORT-UNRESOLVED", 2);
  db.prepare("INSERT INTO catalog_prices(product_id,regular_cents,active) VALUES(?,?,1)").run("DW-REB-903", 3000);

  response = await catalogContent({ env });
  const content = await response.json();
  assert.deepEqual(content.products.map(p => p.id).sort(), ["DW-REB-901", "DW-REB-902", "DW-REB-903", "DW-SON-101", "DW-SON-102"]);
  assert.equal(content.products.find(p => p.id === "DW-REB-901").record_type, "collection");
  assert.deepEqual(content.variants, [{ product_id: "DW-REB-902", group_id: "DW-REB-901", sort_order: 1 }]);
  assert.equal(content.products.find(p => p.id === "DW-REB-903").variant_group_id, null, "a missing collection parent is not emitted as a broken variant edge");

  const activeDetail = await legacyProduct({ request, params: { id: "DW-SON-101" }, env });
  assert.equal(activeDetail.status, 200, "active D1 content resolves to a shareable product detail");
  const inactiveDetail = await legacyProduct({ request, params: { id: "DW-SON-102" }, env });
  assert.equal(inactiveDetail.status, 404, "inactive D1 content cannot be shared as available");

  const interactionRequest = (product_id) => new Request("https://catalog.example/api/product-interactions", {
    method: "POST", headers: { "Content-Type": "application/json", Origin: "https://catalog.example", "Sec-Fetch-Site": "same-origin" },
    body: JSON.stringify({ product_id, visitor_id: "123e4567-e89b-42d3-a456-426614174000", action: "like" }),
  });
  const liked = await recordInteraction({ request: interactionRequest("DW-SON-101"), env });
  assert.equal(liked.status, 200, "active D1 product accepts a like");
  const rejectedLike = await recordInteraction({ request: interactionRequest("DW-SON-102"), env });
  assert.equal(rejectedLike.status, 404, "inactive D1 product rejects interactions");
  response = await productInteractions({ env });
  assert.deepEqual(await response.json(), { likes: { "DW-SON-101": 1 }, views: {}, publicViews: false });

  response = await metaFeed({ request, env });
  const feed = await response.text();
  assert.match(feed, /DW-SON-101/);
  assert.doesNotMatch(feed, /DW-SON-102/);

  db.prepare("UPDATE catalog_settings SET setting_value='1' WHERE setting_key='public_price_downloads'").run();
  response = await publicPrices({ request, env });
  const csv = await response.text();
  assert.equal(response.status, 200);
  assert.match(csv, /D1 activo/);
  assert.doesNotMatch(csv, /D1 inactivo/);

  db.close();
});
