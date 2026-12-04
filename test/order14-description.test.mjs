
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const app=await readFile(new URL("../app.js",import.meta.url),"utf8");
const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
const sw=await readFile(new URL("../service-worker.js",import.meta.url),"utf8");
const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
const productData=await readFile(new URL("../products.js",import.meta.url),"utf8");

test("la descripción completa queda en la ficha y no se recorta en tarjetas",()=>{
 assert.doesNotMatch(app,/moreDescription|descriptionPreview|data-more/);
 assert.match(app,/summary\.textContent=more\.open\?/);
 assert.match(app,/p\.description\?'<section><h3>/);
});

test("al abrir la descripción crea desplazamiento útil antes de la botonera",()=>{
 assert.match(app,/if\(!more\.open\|\|!matchMedia\("\(max-width:700px\)"\)\.matches\)return/);
 assert.match(app,/delta=tr\.top-\(ir\.top\+56\)/);
 assert.match(app,/info\.scrollBy\(\{top:delta,behavior:"smooth"\}\)/);
 assert.match(css,/\.detailActions\{order:2;position:sticky;bottom:0/);
 assert.match(css,/\.detailInfo\{[^}]*overflow-y:auto/);
 assert.match(css,/\.detailMore\[open\] \.detailMoreContent\{padding-bottom:calc\(140px \+ env\(safe-area-inset-bottom\)\)\}/);
});

test("los precios de las tarjetas quedan alineados a la derecha",()=>{
 assert.match(css,/#products \.cardBody>\.price\{[^}]*justify-content:flex-end[^}]*text-align:right/);
});

test("Compartir mantiene el menú nativo como primera acción y la copia como alternativa",()=>{
 assert.match(app,/box\.querySelector\('\[data-detail-share\]'\)\.onclick=\(\)=>shareProduct\(p\)/);
 assert.match(app,/if\(typeof navigator\.share==="function"\)\{try\{await navigator\.share\(data\)/);
 assert.match(app,/productLink\(p\),data=\{title:p\.name,text:p\.name\+" · "\+shortCode\(p\),url\}/);
 assert.match(app,/navigator\.clipboard\?\.writeText/);
 assert.match(app,/notify\("Enlace de "\+p\.name\+" copiado"\)/);
});


test("la caché del navegador usa la versión vigente sin borrar versiones anteriores",()=>{
 assert.match(sw,/const CACHE="dw-catalog-shell-order44-admin-content-r1"/);
 assert.match(sw,/caches\.delete\(CACHE\)/);assert.doesNotMatch(sw,/caches\.keys/);
});

test("el rótulo comercial Juguetes conserva la categoría interna y los filtros",()=>{
 assert.match(app,/function categoryLabel\(c\)\{return c==="Otros juguetes"\?"Juguetes":c\}/);
 assert.match(app,/data-c="\$\{esc\(c\)\}"/);
 assert.match(app,/categoryLabel\(c\)/);
 assert.match(app,/esc\(categoryLabel\(p\.category\)\)/);
 assert.match(productData,/"Otros juguetes"/);
});

test("la identidad visual O29 conserva el logo y diferencia estados de acciones",()=>{
 assert.match(html,/assets\/logo-oficial\.webp/);
 assert.match(html,/brandLogoFrame/);
 assert.match(css,/brandLogoFrame/);
 assert.match(css,/favoriteButton\[aria-pressed="true"\]/);
 assert.match(css,/\.consultButton/);
 assert.match(css,/\.buyButton/);
});

test("O31 conserva los aros de categorías y el logo usa doble aro muestreado",()=>{
 assert.match(html,/class="brandRingGraphic"/);
 const start=html.indexOf('<svg class="brandRingGraphic"');
 const stop=html.indexOf('</svg>',start);
 const logoSvg=start>=0&&stop>=0?html.slice(start,stop+6):"";
 assert.ok(logoSvg);
 assert.equal(logoSvg.split('class="outerInstagramRing"').length-1,72);
 assert.ok(logoSvg.includes('stroke="#FE6901" stroke-width="3"'));
 assert.ok(logoSvg.includes('M70 15.4A40 40 0 0 1 84.6 30'));
 assert.ok(logoSvg.includes('stroke="#0073F9"'));
 assert.ok(!logoSvg.includes('#2B3036')&&!logoSvg.includes('#25292E'));
 assert.ok(app.includes('class="categoryRings"'));
 assert.ok(app.includes('class="categoryGlyph"'));
 assert.ok(app.includes('M69.5 16.2A39 39 0 0 1 83.8 30.5'));
 assert.ok(css.includes('.categoryRings'));
 assert.ok(css.includes('.categoryGlyph'));
 assert.ok(!css.includes('conic-gradient')&&!css.includes('brandLogoFrame::before')&&!css.includes('categoryIcon::before')&&!css.includes('categoryIcon::after'));
 assert.ok(css.includes('background:#1C2025!important'));
});