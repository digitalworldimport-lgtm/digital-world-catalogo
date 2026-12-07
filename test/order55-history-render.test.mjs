import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../admin/panel.js", import.meta.url), "utf8");
const start = source.indexOf("function renderHistory(entries){");
const end = source.indexOf("async function loadHistory()", start);
assert.ok(start >= 0 && end > start, "renderHistory must exist");
const renderSource = source.slice(start, end);
function makeNode(tag) {
  return {
    tag, children: [], _text: "",
    append(...nodes) { this.children.push(...nodes); },
    appendChild(node) { this.children.push(node); },
    replaceChildren() { this.children = []; this._text = ""; },
    set textContent(value) { this._text = String(value); },
    get textContent() { return this._text + this.children.map(node => node.textContent ?? "").join(""); }
  };
}
function harness() {
  const box = makeNode("div");
  const context = { document: { createElement: makeNode }, $: () => box,
    names: new Map([["DW-SON-045", "DANOM DA-L265CMP Kit"]]) };
  vm.runInNewContext(renderSource + "\nglobalThis.renderHistory=renderHistory;", context);
  return { box, render: context.renderHistory };
}
function rows(box) { return box.children[0]?.children[1]?.children ?? []; }
function cells(row) { return row.children.map(cell => cell.textContent); }

test("retains and renders an old history row whose before_json is SQL NULL", () => {
  const { box, render } = harness();
  render([{ changed_at: "2026-12-06 00:00:11", product_id: "DW-SON-045",
    changed_by: "Administrador", change_reason: "Alta inicial",
    before_json: null, after_json: JSON.stringify({ regular_cents: 6500, promo_cents: 6000 }) }]);
  assert.equal(rows(box).length, 1);
  assert.equal(cells(rows(box)[0])[4], "Sin datos");
  assert.match(cells(rows(box)[0])[5], /Regular: \$65\.00/);
});

test("renders recent null field values and keeps before/after columns intact", () => {
  const { box, render } = harness();
  render([{ changed_at: "2026-12-07 04:14:42", product_id: "DW-SON-045",
    before_json: JSON.stringify({ regular_cents: 6500, promo_cents: null }),
    after_json: JSON.stringify({ regular_cents: 6500, promo_cents: 6000, active: 0 }) }]);
  const row = cells(rows(box)[0]);
  assert.equal(rows(box).length, 1);
  assert.match(row[4], /Promoción: —/);
  assert.match(row[5], /Promoción: \$60\.00/);
  assert.match(row[5], /Disponible: 0/);
});

test("keeps malformed, literal-null, scalar and array records visible without throwing", () => {
  const { box, render } = harness();
  render(["bad-json", "null", "17", "[]"].map((before_json, i) => ({
    changed_at: String(i), product_id: "DW-SON-045", before_json, after_json: null
  })));
  assert.equal(rows(box).length, 4);
  assert.ok(rows(box).every(row => cells(row)[4] === "Sin datos" && cells(row)[5] === "Sin datos"));
});

test("handles a null or non-array endpoint result as an empty state", () => {
  const { box, render } = harness();
  assert.doesNotThrow(() => render(null));
  assert.equal(box.textContent, "Todavía no hay cambios registrados.");
});
