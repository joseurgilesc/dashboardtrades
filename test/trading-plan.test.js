/* test/trading-plan.test.js
 * VM harness for the editable trading plan helpers in js/store.js
 * (getTradingPlan / setTradingPlan). The plan is a set of plain statements
 * (no enforced logic) that the "Plan" tab renders as editable text.
 *
 * Loads the REAL js/instruments.js + js/store.js into one vm context.
 * Run: node test/trading-plan.test.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const instrumentsSrc = fs.readFileSync(path.join(ROOT, 'js', 'instruments.js'), 'utf8');
const storeSrc = fs.readFileSync(path.join(ROOT, 'js', 'store.js'), 'utf8');

const context = vm.createContext({ console: console });
vm.runInContext(
  instrumentsSrc + '\n' + storeSrc + '\n;globalThis.Store = Store;',
  context,
  { filename: 'store-bundle.js' }
);
const Store = context.Store;

/* ------------------------------------------------------------------ */
/* Tiny assertion harness                                              */
/* ------------------------------------------------------------------ */

let passed = 0;
const failures = [];

function eq(name, a, b) {
  if (a === b) {
    passed += 1;
    console.log('  PASS  ' + name);
  } else {
    failures.push(name);
    console.log('  FAIL  ' + name + ' -> expected "' + b + '", got "' + a + '"');
  }
}

function check(name, condition) {
  if (condition) {
    passed += 1;
    console.log('  PASS  ' + name);
  } else {
    failures.push(name);
    console.log('  FAIL  ' + name);
  }
}

/* ------------------------------------------------------------------ */
/* [1] Defaults                                                        */
/* ------------------------------------------------------------------ */

console.log('\n[1] Default plan');

const plan = Store.getTradingPlan();
eq('default plan has 4 rules', plan.length, 4);

const ids = plan.map(function (r) { return r.id; });
check('rule ids are the stable keys',
  ids.indexOf('max-losses') !== -1 &&
  ids.indexOf('scale-contracts') !== -1 &&
  ids.indexOf('instrument-size') !== -1 &&
  ids.indexOf('break-even') !== -1);

const maxLosses = plan[ids.indexOf('max-losses')];
eq('max-losses default text', maxLosses.text, 'Dos pérdidas seguidas y hay que parar.');
check('every default rule has a label', plan.every(function (r) { return typeof r.label === 'string' && r.label.length > 0; }));
check('every default rule has text', plan.every(function (r) { return typeof r.text === 'string' && r.text.length > 0; }));

/* ------------------------------------------------------------------ */
/* [2] Round-trip via setTradingPlan / getTradingPlan                   */
/* ------------------------------------------------------------------ */

console.log('\n[2] setTradingPlan / getTradingPlan round-trip');

Store.setTradingPlan([
  { id: 'max-losses', text: 'Tres pérdidas seguidas y paro.' },
  { id: 'scale-contracts', text: 'Duplico contratos al triplicar capital.' }
]);

const edited = Store.getTradingPlan();
const editedIds = edited.map(function (r) { return r.id; });
eq('edited max-losses text round-trips',
  edited[editedIds.indexOf('max-losses')].text, 'Tres pérdidas seguidas y paro.');
eq('edited scale-contracts text round-trips',
  edited[editedIds.indexOf('scale-contracts')].text, 'Duplico contratos al triplicar capital.');

/* Rules omitted from the patch fall back to their default text. */
eq('omitted rule keeps default text',
  edited[editedIds.indexOf('break-even')].text, 'Uso Break Even solo si el primer target está al 70%.');
eq('still 4 rules after partial set', edited.length, 4);

/* ------------------------------------------------------------------ */
/* [3] Labels stay stable (labels are headings, not user-editable)      */
/* ------------------------------------------------------------------ */

console.log('\n[3] Labels are stable regardless of stored data');

Store.setTradingPlan([{ id: 'break-even', text: 'Cambiado' }]);
const after = Store.getTradingPlan();
const afterIds = after.map(function (r) { return r.id; });
eq('label survives a text-only save',
  after[afterIds.indexOf('break-even')].label, 'Break Even');
eq('text-only save round-trips',
  after[afterIds.indexOf('break-even')].text, 'Cambiado');

/* ------------------------------------------------------------------ */
/* [4] Persists into the settings doc (no separate Firestore doc)       */
/* ------------------------------------------------------------------ */

console.log('\n[4] Persisted inside settings.tradingPlan');

Store.setTradingPlan([{ id: 'max-losses', text: 'Persistido' }]);
const settings = Store.getSettings();
check('settings carries tradingPlan array', Array.isArray(settings.tradingPlan));
eq('stored array length', settings.tradingPlan.length, 1);
eq('stored id', settings.tradingPlan[0].id, 'max-losses');
eq('stored text', settings.tradingPlan[0].text, 'Persistido');

/* ------------------------------------------------------------------ */
/* [5] saveTradingPlan writes purpose + rules in one atomic update      */
/* ------------------------------------------------------------------ */

console.log('\n[5] saveTradingPlan atomic write');

check('saveTradingPlan is exposed', typeof Store.saveTradingPlan === 'function');

const result = Store.saveTradingPlan('Propósito atómico', [
  { id: 'max-losses', text: 'Regla atómica' }
]);
check('saveTradingPlan returns a Promise', result && typeof result.then === 'function');

const saved = Store.getSettings();
eq('purpose saved in one call', saved.tradingPurpose, 'Propósito atómico');
eq('plan saved in one call', saved.tradingPlan.length, 1);
eq('plan rule text saved', saved.tradingPlan[0].text, 'Regla atómica');

/* ------------------------------------------------------------------ */
/* Result                                                              */
/* ------------------------------------------------------------------ */

console.log('');
console.log('Trading plan result: ' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) {
  console.log('Failed: ' + failures.join(', '));
  process.exitCode = 1;
}
