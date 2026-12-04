import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
const line = prefix => source.split('\n').find(x => x.startsWith(prefix));

test('swipe classifier accepts horizontal and vertical motion and rejects diagonals', () => {
  const fn = line('function classifySwipe(');
  assert.ok(fn, 'Missing classifySwipe');
  const classify = new Function(`${fn}; return classifySwipe`)();
  assert.equal(classify(-80, 15), 'horizontal');
  assert.equal(classify(8, 90, { threshold: 75, ratio: 1.3 }), 'vertical');
  assert.equal(classify(60, 40), null);
  assert.equal(classify(20, 20), null);
});

test('product list no longer treats horizontal swipes as page navigation', () => {
  assert.doesNotMatch(source, /products\.addEventListener\(['"]touchend['"]/);
});

test('photo touchcancel clears the pending gesture', () => {
  assert.match(source, /photo\.addEventListener\('touchcancel',\(\)=>\{start=null\}/);
});

test('photo swipe only changes a model or gallery after a horizontal gesture', () => {
  const at = source.indexOf("products.querySelectorAll('.photo').forEach");
  const end = source.indexOf('\n', at);
  const handler = source.slice(at, end);
  assert.match(handler, /classifySwipe\(dx,dy/);
  assert.match(handler, /!==\s*'horizontal'/);
  assert.match(handler, /stepCardNavigation\(/);
});

test('full gallery gesture clears cancellation and routes horizontal/vertical swipes separately', () => {
  assert.match(source, /const galleryArea=box\.querySelector\('\.detailGallery'\)/);
  assert.match(source, /galleryArea\.addEventListener\('touchcancel',\(\)=>\{start=null\}/);
  assert.match(source, /classifySwipe\(dx,dy,\{threshold:48,ratio:1\.35\}\)==='horizontal'/);
  assert.match(source, /classifySwipe\(dx,dy,\{threshold:75,ratio:1\.3\}\)==='vertical'/);
  assert.match(source, /gestureBlocked=target=>!!target\?\.closest\?\.\('\.detailThumbnails,a,summary,details,input,button:not\(\.detailZoom\)'\)/);
});

test('detail photo zone preserves browser pinch zoom and vertical page movement', () => {
  assert.match(css, /\.detailZoom\{[^}]*touch-action:pan-y pinch-zoom/);
  assert.doesNotMatch(css, /touch-action:none/);
});