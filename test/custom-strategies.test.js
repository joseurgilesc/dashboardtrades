/* test/custom-strategies.test.js
 * VM harness for the custom trading-strategy helpers in js/store.js
 * (getCustomStrategies / addCustomStrategy / removeCustomStrategy). Custom
 * strategies are user-defined { id, name, group } entries persisted inside
 * `state.settings.customStrategies` (per account, like the trading plan).
 *
 * Loads the REAL js/instruments.js + js/store.js into one vm context.
 * Run: node test/custom-strategies.test.js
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
/* [1] Initial state                                                   */
/* ------------------------------------------------------------------ */

console.log('\n[1] Initial state');

check('getCustomStrategies is exposed', typeof Store.getCustomStrategies === 'function');
check('addCustomStrategy is exposed', typeof Store.addCustomStrategy === 'function');
check('removeCustomStrategy is exposed', typeof Store.removeCustomStrategy === 'function');
eq('getCustomStrategies initially []', Store.getCustomStrategies().length, 0);
check('getCustomStrategies returns an array', Array.isArray(Store.getCustomStrategies()));

/* ------------------------------------------------------------------ */
/* [2] Async add/remove round-trip (promise chain)                     */
/* ------------------------------------------------------------------ */

console.log('\n[2] addCustomStrategy validation + persistence');

(async function () {
  /* Empty name. */
  const empty = await Store.addCustomStrategy('   ', 'swing');
  eq('empty name -> null', empty, null);

  /* Invalid group. */
  const bogus = await Store.addCustomStrategy('X', 'bogus');
  eq('invalid group -> null', bogus, null);

  /* Valid add. */
  const added = await Store.addCustomStrategy('Mi Estrategia', 'swing');
  check('valid add resolves to an object', added && typeof added === 'object');
  check('id is a string starting with custom-',
    added && typeof added.id === 'string' && added.id.indexOf('custom-') === 0);
  eq('name equals trimmed input', added.name, 'Mi Estrategia');
  eq('group equals input', added.group, 'swing');

  const customId = added.id;

  /* Duplicate, case-insensitive. */
  const dup = await Store.addCustomStrategy('mi estrategia', 'scalping');
  eq('duplicate (case-insensitive) -> null', dup, null);

  /* Catalog + custom merged. */
  eq('getStrategies length is 13 + 1', Store.getStrategies().length, 14);
  const found = Store.getStrategies().filter(function (s) { return s.id === customId; });
  eq('custom strategy present in getStrategies', found.length, 1);
  eq('strategyLabel resolves custom name', Store.strategyLabel(customId), 'Mi Estrategia');
  eq('strategyGroup resolves custom group', Store.strategyGroup(customId), 'swing');

  /* Remove. */
  const removed = await Store.removeCustomStrategy(customId);
  eq('removeCustomStrategy resolves true', removed, true);
  eq('getStrategies back to 13', Store.getStrategies().length, 13);
  eq('strategyLabel falls back to raw id', Store.strategyLabel(customId), customId);

  /* Remove unknown id. */
  const nope = await Store.removeCustomStrategy('nope');
  eq('removeCustomStrategy unknown id -> false', nope, false);

  /* ------------------------------------------------------------------ */
  /* Result                                                              */
  /* ------------------------------------------------------------------ */

  console.log('');
  console.log('Custom strategies result: ' + passed + ' passed, ' + failures.length + ' failed');
  if (failures.length) {
    console.log('Failed: ' + failures.join(', '));
    process.exitCode = 1;
  }
})();
