/* test/trade-comment-lightbox.test.js
 * Structural harness for the trade-comment + inline-image-lightbox feature:
 *   - the per-trade detail row surfaces `notes` (Comentario) + `planDeviation`;
 *   - the screenshot thumbnail is a lightbox trigger, not a new-tab link;
 *   - the lightbox functions, delegation, and overlay markup exist.
 *
 * Reads js/app.js + index.html directly (no browser, no Firebase, no build).
 * Run: node test/trade-comment-lightbox.test.js
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

/* ------------------------------------------------------------------ */
/* Tiny assertion harness                                              */
/* ------------------------------------------------------------------ */

let passed = 0;
const failures = [];

function check(name, condition, detail) {
  if (condition) {
    passed += 1;
    console.log('  PASS  ' + name);
  } else {
    failures.push(name);
    console.log('  FAIL  ' + name + (detail ? '  -> ' + detail : ''));
  }
}

/* ------------------------------------------------------------------ */
/* Brace-matched function extraction (same helper as calculator-tab)   */
/* ------------------------------------------------------------------ */

function extractFunction(src, signature) {
  const start = src.indexOf(signature);
  if (start === -1) throw new Error('signature not found: ' + signature);
  let i = src.indexOf('{', start);
  let depth = 0;
  for (; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) { i += 1; break; }
    }
  }
  return src.slice(start, i);
}

/* ------------------------------------------------------------------ */
/* [1] Lightbox functions are defined                                  */
/* ------------------------------------------------------------------ */

console.log('\n[1] Lightbox functions');

check('defines openImageLightbox(id)', appSrc.indexOf('function openImageLightbox(id)') !== -1);
check('defines closeImageLightbox()', appSrc.indexOf('function closeImageLightbox()') !== -1);
check('defines navigateImageLightbox(delta)', appSrc.indexOf('function navigateImageLightbox(delta)') !== -1);

/* ------------------------------------------------------------------ */
/* [2] Detail row renders notes + planDeviation                        */
/* ------------------------------------------------------------------ */

console.log('\n[2] Detail row surfaces notes (Comentario) + planDeviation (Cambios)');

const detailRowSrc = extractFunction(appSrc, 'function tradePlanDetailRowHtml(t)');
check('detail row uses the trade-comment-label class', detailRowSrc.indexOf('trade-comment-label') !== -1);
check('detail row renders the Comentario label', detailRowSrc.indexOf('Comentario') !== -1);
check('detail row references t.notes', detailRowSrc.indexOf('t.notes') !== -1);
check('detail row renders the Cambios label', detailRowSrc.indexOf('Cambios') !== -1);
check('detail row references t.planDeviation', detailRowSrc.indexOf('t.planDeviation') !== -1);

/* ------------------------------------------------------------------ */
/* [3] Thumbnail is a lightbox trigger, not a new-tab link             */
/* ------------------------------------------------------------------ */

console.log('\n[3] Thumbnail opens the lightbox, not a new tab');

const thumbSrc = extractFunction(appSrc, 'function tradeImageThumb(t)');
check('tradeImageThumb no longer opens a new tab (no target="_blank")',
  thumbSrc.indexOf('target="_blank"') === -1);
check('tradeImageThumb emits a view-image action button',
  thumbSrc.indexOf('data-action="view-image"') !== -1);

/* ------------------------------------------------------------------ */
/* [4] Delegation routes view-image to the lightbox                    */
/* ------------------------------------------------------------------ */

console.log('\n[4] Delegation handles view-image');

check('app.js references the view-image action',
  appSrc.indexOf("'view-image'") !== -1);
/* The delegation branch is a single line: `else if (action === 'view-image') openImageLightbox(id);` */
check('view-image routes to openImageLightbox(id)',
  appSrc.indexOf("'view-image') openImageLightbox(id)") !== -1);

/* ------------------------------------------------------------------ */
/* [5] Overlay markup exists in index.html                             */
/* ------------------------------------------------------------------ */

console.log('\n[5] Lightbox overlay markup');

check('index.html contains id="imageLightbox"', htmlSrc.indexOf('id="imageLightbox"') !== -1);
check('index.html contains the close button', htmlSrc.indexOf('id="btnCloseLightbox"') !== -1);
check('index.html contains the prev/next buttons',
  htmlSrc.indexOf('id="btnLightboxPrev"') !== -1 && htmlSrc.indexOf('id="btnLightboxNext"') !== -1);

/* ------------------------------------------------------------------ */
/* Result                                                              */
/* ------------------------------------------------------------------ */

console.log('');
console.log('Trade comment + lightbox result: ' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) {
  console.log('Failed: ' + failures.join(', '));
  process.exitCode = 1;
}
