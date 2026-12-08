/* test/trading-plan.test.js
 * VM harness for the editable trading plan helpers in js/store.js
 * (getTradingPlan / setTradingPlan / saveTradingPlan). The plan is a list of
 * free-text lines (no enforced logic) that the "Plan" tab renders as editable
 * text.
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

function sameArr(name, a, b) {
  const ok = Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
    a.every(function (v, i) { return v === b[i]; });
  check(name, ok);
}

/* ------------------------------------------------------------------ */
/* [1] Defaults                                                        */
/* ------------------------------------------------------------------ */

console.log('\n[1] Default plan');

const plan = Store.getTradingPlan();
eq('default plan has 4 lines', plan.length, 4);

check('default plan is a list of strings',
  Array.isArray(plan) && plan.every(function (line) { return typeof line === 'string'; }));

const DEFAULT_LINES = [
  'Dos pérdidas seguidas y hay que parar.',
  'Solo duplico los contratos cuando doble el capital.',
  'Opero solo en MES con 3 y 4 contratos. A veces con dos targets 1.2 y 1.3.',
  'Uso Break Even solo si el primer target está al 70%.'
];
check('default lines match the 4 default texts',
  DEFAULT_LINES.every(function (text) { return plan.indexOf(text) !== -1; }));

/* ------------------------------------------------------------------ */
/* [2] Round-trip via setTradingPlan / getTradingPlan                   */
/* ------------------------------------------------------------------ */

console.log('\n[2] setTradingPlan / getTradingPlan round-trip');

Store.setTradingPlan(['uno', '  dos  ', '', 'tres']);

const edited = Store.getTradingPlan();
sameArr('strings round-trip trimmed and empties dropped', edited, ['uno', 'dos', 'tres']);

Store.setTradingPlan(['uno', 'dos']);
sameArr('exactly the two saved lines return', Store.getTradingPlan(), ['uno', 'dos']);

/* ------------------------------------------------------------------ */
/* [3] Legacy object format migrates to strings                         */
/* ------------------------------------------------------------------ */

console.log('\n[3] Legacy { id, text } objects migrate');

Store.setTradingPlan([{ id: 'x', text: 'Viejo' }, { id: 'y', text: '' }]);
sameArr('old objects -> strings, empty dropped', Store.getTradingPlan(), ['Viejo']);

/* ------------------------------------------------------------------ */
/* [4] Persists into the settings doc (no separate Firestore doc)       */
/* ------------------------------------------------------------------ */

console.log('\n[4] Persisted inside settings.tradingPlan');

Store.setTradingPlan(['Persistido']);
const settings = Store.getSettings();
check('settings carries tradingPlan array', Array.isArray(settings.tradingPlan));
eq('stored array length', settings.tradingPlan.length, 1);
eq('stored item is a string', typeof settings.tradingPlan[0], 'string');
eq('stored text', settings.tradingPlan[0], 'Persistido');

/* Empty input falls back to the 4 defaults. */
Store.setTradingPlan([]);
eq('empty input falls back to 4 defaults', Store.getTradingPlan().length, 4);
Store.setTradingPlan([null, undefined, 42, {}, { text: '  ' }]);
eq('non-string / blank input falls back to 4 defaults', Store.getTradingPlan().length, 4);

/* ------------------------------------------------------------------ */
/* [5] saveTradingPlan writes purpose + lines in one atomic update      */
/* ------------------------------------------------------------------ */

console.log('\n[5] saveTradingPlan atomic write');

check('saveTradingPlan is exposed', typeof Store.saveTradingPlan === 'function');

const result = Store.saveTradingPlan('Propósito atómico', ['Regla atómica', 'Otra regla']);
check('saveTradingPlan returns a Promise', result && typeof result.then === 'function');

const saved = Store.getSettings();
eq('purpose saved in one call', saved.tradingPurpose, 'Propósito atómico');
eq('plan saved in one call', saved.tradingPlan.length, 2);
eq('plan line 1 saved', saved.tradingPlan[0], 'Regla atómica');
eq('plan line 2 saved', saved.tradingPlan[1], 'Otra regla');

/* ------------------------------------------------------------------ */
/* Result                                                              */
/* ------------------------------------------------------------------ */

console.log('');
console.log('Trading plan result: ' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) {
  console.log('Failed: ' + failures.join(', '));
  process.exitCode = 1;
}
