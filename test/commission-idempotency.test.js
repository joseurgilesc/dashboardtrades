/* test/commission-idempotency.test.js
 * Regression harness for the double-computation commission bug.
 *
 * The dashboard calls computeAll TWICE per render (renderKpis pre-computes and
 * getKpis re-computes the same list). `computeTrade` stores the TOTAL
 * commission in `trade.commission`, so the second pass used to read that total
 * as a per-contract fee and over-subtract commission (× contracts again),
 * making the dashboard "Neto total" LOWER than the balance's correct net.
 *
 * Proves:
 *   [1] computeTrade is idempotent: running it twice yields the SAME net;
 *   [2] the net is the CORRECT value (gross − per-contract×contracts);
 *   [3] getKpis over a pre-computed list reports the correct netTotal (this is
 *       the exact dashboard path that used to over-subtract);
 *   [4] contracts=1 is unaffected (contracts−1 = 0 extra), contracts=3 reveals
 *       the extra factor.
 *
 * Loads the REAL js/instruments.js + js/store.js. No browser, no Firebase.
 * Run: node test/commission-idempotency.test.js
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
  instrumentsSrc + '\n' + storeSrc +
  '\n;globalThis.Store = Store; globalThis.INSTRUMENTS = INSTRUMENTS;',
  context,
  { filename: 'store-bundle.js' }
);
const Store = context.Store;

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

function close(name, actual, expected, tol) {
  const ok = Number.isFinite(actual) && Math.abs(actual - expected) <= (tol || 1e-6);
  check(name, ok, 'expected ~' + expected + ', got ' + actual);
}

/* ------------------------------------------------------------------ */
/* ES: pointValue 50, commission 4.18/contract.                        */
/* Long 5000 -> 5010, 3 contracts: gross 1500, commission 12.54,       */
/* net 1487.46.                                                        */
/* ------------------------------------------------------------------ */

function rawTrade(contracts) {
  return {
    id: 't1', account: 'Sim', instrument: 'ES', direction: 'Largo',
    entryDate: '2026-12-11', entryTime: '09:30', exitDate: '2026-12-11', exitTime: '10:30',
    entryPrice: 5000, exitPrice: 5010, contracts: contracts, commission: 0,
    stop: 4990, target: 5020, plannedRisk: 0, exitType: 'Profit', emotion: 'Confianza', notes: ''
  };
}

/* [1] computeTrade idempotency                                          */

console.log('\n[1] computeTrade is idempotent (contracts=3)');

const once = Store.computeTrade(rawTrade(3));
const twice = Store.computeTrade(once);

check('second pass keeps the same net', twice.net === once.net,
  'first ' + once.net + ', second ' + twice.net);
check('second pass keeps the same commission', twice.commission === once.commission,
  'first ' + once.commission + ', second ' + twice.commission);
check('second pass keeps the same gross', twice.gross === once.gross);

/* [2] the net is the correct value                                     */

console.log('\n[2] net is gross − (per-contract × contracts)');

close('gross = 10 pts × 3 × 50', once.gross, 1500);
close('commission = 4.18 × 3', once.commission, 12.54);
close('net = 1500 − 12.54', once.net, 1487.46);

/* [3] the exact dashboard path (double computeAll)                     */

console.log('\n[3] getKpis over a pre-computed list (the dashboard path)');

const listOnce = Store.computeAll([rawTrade(3)]);
const kpiOnce = Store.getKpis(listOnce); // getKpis re-runs computeAll internally

close('netTotal matches the correct net', kpiOnce.netTotal, 1487.46);

/* [4] contracts=1 is unaffected, contracts=3 reveals the old bug       */

console.log('\n[4] contracts factor');

const one1 = Store.computeTrade(rawTrade(1));
const one2 = Store.computeTrade(one1);
check('contracts=1 is idempotent', one2.net === one1.net);
close('contracts=1 net = 500 − 4.18', one1.net, 495.82);

/* The old bug would have made the second pass net = 1500 − 37.62 = 1462.38. */
check('contracts=3 second pass is NOT the over-subtracted value',
  Math.abs(twice.net - 1462.38) > 1e-6, 'got ' + twice.net);

/* ------------------------------------------------------------------ */
/* Result                                                              */
/* ------------------------------------------------------------------ */

console.log('');
console.log('Commission idempotency result: ' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) {
  console.log('Failed: ' + failures.join(', '));
  process.exitCode = 1;
}
