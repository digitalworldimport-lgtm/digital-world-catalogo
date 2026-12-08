
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
const css=await readFile(new URL('../styles.css',import.meta.url),'utf8');
const sw=await readFile(new URL('../service-worker.js',import.meta.url),'utf8');
test('O30 búsqueda por nombre, marca, modelo y códigos',()=>assert.ok(app.includes('p.name,p.brand,p.model,p.manufacturer,p.category,p.code,p.sku,p.productCode,p.barcode')));
test('O30 exclusividad entre filtros promo y favoritos',()=>{assert.ok(app.includes('syncNavigationFilters=changed=>'));assert.ok(app.includes('changed==="promoOnly"?"favoritesOnly":"promoOnly"'))});
test('O30 seleccionar categoría limpia búsqueda y filtros temporales',()=>{assert.ok(app.includes('$("#search").value="";$("#searchClear").hidden=true;$("#promoOnly").checked=false;$("#favoritesOnly").checked=false'))});
test('O30 compartir usa icono avión delineado',()=>assert.ok(app.includes('<path d="m22 2-7 20-4-9-9-4 20-7Z"/>')));
test('O30 conserva colores exactos y barra plana',()=>{for(const c of ['#FF3040','#0095F6','#1C2025'])assert.ok(css.includes(c),c);assert.ok(css.includes('box-shadow:none!important'))});
test('O35 crea caché versionada sin borrar cachés anteriores',()=>{assert.ok(sw.includes('dw-catalog-shell-order44-admin-content-r1'));assert.ok(sw.includes('caches.delete(CACHE)'));assert.ok(!sw.includes('caches.keys'))});
test('O30 la lupa fuerza la apertura y foco de búsqueda',()=>{const html=readFile(new URL('../index.html',import.meta.url),'utf8');return html.then(s=>{assert.ok(s.includes('searchPanel.hidden=false'));assert.ok(s.includes('search.focus({preventScroll:true})'))})});

test('O30 el script de navegación no contiene la línea residual que lo rompía',async()=>{const h=await readFile(new URL('../index.html',import.meta.url),'utf8');assert.ok(!h.includes('p.focus()}sync()});'))});

test('O30 Comprar ocupa una fila completa en tarjetas y ficha ampliada',()=>assert.ok(css.includes('#products .cardActions .buyButton,.detailActions .detailBuy{grid-column:1/-1!important;width:100%!important;justify-self:stretch!important}')));

test('O30 la botonera de tarjetas crece para no recortar Comprar',()=>assert.ok(css.includes('#products .cardActions{flex:0 0 auto!important;height:auto!important}')));

test('O30 delivery móvil conserva la frase completa sin ellipsis',()=>assert.ok(css.includes('#products .delivery{white-space:normal!important;overflow:visible!important;text-overflow:clip!important;line-height:1.2!important}')));

test('O30 delivery móvil no limita la altura de varias líneas',()=>assert.ok(css.includes('#products .delivery{height:auto!important;max-height:none!important}')));

test('O30 delivery no conserva una base flex de una sola línea en móvil',()=>assert.ok(css.includes('#products .delivery{flex:0 0 auto!important;min-height:0!important}')));

test('O31 conserva las acciones de Orden 30 y separa el SVG del icono de categoría',()=>{assert.ok(app.includes('class="categoryRings"'));assert.ok(app.includes('class="categoryGlyph"'));for(const c of ['#2B3036','#25292E','#FE6901','#0073F9'])assert.ok(app.includes(c),c);assert.ok(css.includes('#products .cardActions .buyButton,.detailActions .detailBuy{grid-column:1/-1!important;width:100%!important;justify-self:stretch!important}'))});