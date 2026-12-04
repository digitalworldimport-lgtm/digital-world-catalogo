import { normalizeCompareIds, toggleCompareId, MAX_COMPARE } from "./compare-core.js";

(() => {
  "use strict";
  const productsRoot = document.getElementById("products");
  const dock = document.getElementById("compareDock");
  const countLabel = document.getElementById("compareCount");
  const openButton = document.getElementById("compareOpen");
  const clearButton = document.getElementById("compareClearDock");
  const panel = document.getElementById("comparePanel");
  const closeButton = document.getElementById("compareClosePanel");
  const clearPanelButton = document.getElementById("compareClearPanel");
  const hint = document.getElementById("compareHint");
  const content = document.getElementById("compareContent");
  const storageKey = "dw-compare-v1";
  if (!productsRoot || !dock || !panel || !content) return;

  let ids = [];
  try { ids = normalizeCompareIds(localStorage.getItem(storageKey)); } catch {}
  const catalog = () => window.DW_CATALOG_METADATA?.products || [];
  const productFor = id => catalog().find(product => product.id === id && product.active !== false && !product.collection);
  const selectedProducts = () => ids.map(productFor).filter(Boolean);

  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify(ids)); } catch {}
  }

  function setCompareButton(card) {
    const favorite = card.querySelector("[data-favorite]");
    if (!favorite) return;
    const id = favorite.getAttribute("data-favorite");
    let button = card.querySelector("[data-compare]");
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "actionButton compactIcon compareToggle";
      button.setAttribute("data-compare", "");
      button.textContent = "⇄";
      favorite.insertAdjacentElement("afterend", button);
    }
    button.setAttribute("data-compare", id || "");
    const active = ids.includes(id);
    button.setAttribute("aria-pressed", String(active));
    button.setAttribute("aria-label", active ? "Quitar de comparación" : "Comparar producto");
    button.title = active ? "Quitar de comparación" : "Comparar producto";
    button.disabled = !productFor(id);
  }

  function syncButtons() {
    productsRoot.querySelectorAll(".card").forEach(setCompareButton);
  }

  function syncDock() {
    dock.hidden = ids.length === 0;
    countLabel.textContent = String(ids.length);
    openButton.disabled = selectedProducts().length < 2;
    clearButton.disabled = ids.length === 0;
    productsRoot.querySelectorAll("[data-compare]").forEach(button => {
      const active = ids.includes(button.getAttribute("data-compare"));
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute("aria-label", active ? "Quitar de comparación" : "Comparar producto");
    });
  }

  function cell(tag, value) {
    const element = document.createElement(tag);
    if (value instanceof Node) element.append(value);
    else element.textContent = String(value ?? "No especificado");
    return element;
  }

  function priceText(product, key) {
    const value = product[key];
    return Number.isFinite(value) ? "$" + value.toFixed(2) : "Precio por consultar";
  }

  function makeImage(product) {
    const image = document.createElement("img");
    image.loading = "lazy";
    image.alt = product.name || "Fotografía del producto";
    image.src = product.image || product.images?.[0] || "";
    return image;
  }

  function renderTable() {
    const items = selectedProducts();
    content.replaceChildren();
    if (hint) hint.textContent = items.length < 2
      ? "Selecciona al menos dos productos para ver sus diferencias."
      : "Comparación local de productos seleccionados. Los datos comerciales se leen del catálogo.";
    if (items.length < 2) return;

    const table = document.createElement("table");
    table.className = "compareTable";
    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    headRow.append(cell("th", "Característica"));
    for (const product of items) {
      const heading = document.createElement("th");
      heading.append(cell("strong", product.name || product.id));
      const remove = cell("button", "Quitar");
      remove.type = "button";
      remove.className = "compareRemove";
      remove.setAttribute("data-compare-remove", product.id);
      heading.append(remove);
      headRow.append(heading);
    }
    head.append(headRow);
    table.append(head);

    const rows = [
      ["Fotografía", product => makeImage(product)],
      ["Código", product => product.id],
      ["Categoría", product => product.category],
      ["Precio regular", product => priceText(product, "price")],
      ["Precio promocional", product => product.promoActive ? priceText(product, "promoPrice") : "Sin promoción"],
      ["Descripción", product => product.description || product.specifications || product.shortDescription || "No especificado"]
    ];
    const body = document.createElement("tbody");
    for (const [label, valueFor] of rows) {
      const row = document.createElement("tr");
      row.append(cell("th", label));
      for (const product of items) {
        const td = document.createElement("td");
        const value = valueFor(product);
        if (value instanceof Node) td.append(value);
        else td.textContent = String(value ?? "No especificado");
        row.append(td);
      }
      body.append(row);
    }
    table.append(body);
    content.append(table);
  }

  function showMessage(message) {
    const toast = document.getElementById("toast");
    if (toast) { toast.textContent = message; toast.hidden = false; setTimeout(() => { toast.hidden = true; }, 2400); }
    else if (hint) hint.textContent = message;
  }

  function update(nextIds) {
    ids = normalizeCompareIds(nextIds);
    persist();
    syncButtons();
    syncDock();
    if (!panel.hidden) renderTable();
  }

  productsRoot.addEventListener("click", event => {
    const button = event.target?.closest?.("[data-compare]");
    if (!button || !productsRoot.contains(button)) return;
    event.preventDefault();
    const result = toggleCompareId(ids, button.getAttribute("data-compare"));
    if (!result.changed && result.reason === "limit") {
      showMessage("Puedes comparar hasta " + MAX_COMPARE + " productos a la vez.");
      return;
    }
    update(result.ids);
  });

  panel.addEventListener("click", event => {
    const button = event.target?.closest?.("[data-compare-remove]");
    if (button && panel.contains(button)) update(ids.filter(id => id !== button.getAttribute("data-compare-remove")));
  });

  openButton.addEventListener("click", () => {
    if (selectedProducts().length < 2) return;
    panel.hidden = false;
    renderTable();
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  closeButton?.addEventListener("click", () => { panel.hidden = true; });
  clearButton.addEventListener("click", () => update([]));
  clearPanelButton?.addEventListener("click", () => update([]));

  const observer = new MutationObserver(() => { syncButtons(); syncDock(); });
  observer.observe(productsRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-favorite"] });
  syncButtons();
  syncDock();
})();