// O58 Option B: public catalog content is loaded only from the bound catalog database.
// Keep this compatibility shell for legacy script imports; it intentionally contains no products.
const CATALOG = { categories: ["Todos"], subcategories: {}, products: [] };
if (typeof globalThis !== "undefined") {
  globalThis.DW_CATALOG_METADATA = Object.freeze({ products: [] });
}
