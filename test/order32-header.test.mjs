
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const css=await readFile(new URL('../styles.css',import.meta.url),'utf8');
const sw=await readFile(new URL('../service-worker.js',import.meta.url),'utf8');

test('O32 fija el logotipo de escritorio y escala su marco móvil',()=>{
 assert.ok(css.includes('width:clamp(135px,9.85vw,182px)'));
 assert.ok(css.includes('brandLogoFrame{width:129px;height:129px;flex-basis:129px}'));
 assert.ok(css.includes('brandHeader .brandLogoFrame{width:129px;height:129px;flex-basis:129px;padding:1px}'));
 assert.ok(css.includes('brandLogoFrame .brandLogo{width:86%!important;height:86%!important}'));
});
test('O32 iguala círculos, separación y centro inicial en escritorio',()=>{
 assert.ok(css.includes('#categories .visualChip .categoryIcon{width:84px;height:84px}'));
 assert.ok(css.includes('margin-left:clamp(0px,8.25vw,152px);gap:21px'));
 assert.ok(css.includes('margin-left:clamp(0px,8.25vw,152px);gap:21px;padding-top:8px!important'));
 assert.ok(css.includes('width:88px!important;flex:0 0 88px!important'));
});
test('O32 conserva escala móvil y desplazamiento horizontal sin desbordar el documento',()=>{
 assert.ok(css.includes('width:56px!important;height:56px!important'));
 assert.ok(css.includes('width:73px!important;flex:0 0 73px!important'));
 assert.ok(css.includes('padding-left:27px!important'));
 assert.ok(css.includes('padding:8px 7px 8px 27px!important'));
 assert.ok(css.includes('inset:-6px;width:calc(100% + 12px)'));
 assert.match(css,/@media\(max-width:700px\)\{#categories \.categoryRail\{box-sizing:border-box;width:100%;margin-left:0;padding-left:27px!important/);
});
test('O32 aumenta los pictogramas con trazo plano y acentos semánticos',()=>{
 assert.ok(css.includes('width:58px;height:58px;stroke:#FFFFFF!important;fill:none;stroke-width:1.7'));
 assert.ok(css.includes('.categoryRail .visualChip[data-c="Todos"] .categoryGlyph rect:last-child{stroke:#FE6901!important}'));
 assert.ok(css.includes('.categoryRail .visualChip[data-c="Muñecas"] .categoryGlyph circle{stroke:#FE6901!important}'));
 assert.ok(css.includes('.categoryRail .visualChip[data-c="Amplificadores de casa"] .categoryGlyph circle:last-of-type{stroke:#FE6901!important}'));
});
test('O35 versiona el shell y conserva sin borrar las cachés históricas',()=>{
 assert.ok(sw.includes('dw-catalog-shell-order44-admin-content-r1'));
 assert.ok(sw.includes('caches.delete(CACHE)'));assert.ok(!sw.includes('caches.keys'));
});