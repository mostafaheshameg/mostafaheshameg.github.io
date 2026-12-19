#!/usr/bin/env node
/* Does the same tree give the same sections twice?

 * Main 12:53 19/12: the section numbers alternate between two states every build while the total
 * stands still — fashion 183,989 in one round, 184,585 in the next, ~596 rows moving with no data
 * change. The acceptance for the fix is not «close»: two builds in a row, no data change, the same
 * numbers to the row.
 *
 * This runs tools/build_search.js twice on the tree as it stands and compares the section counts
 * the shards report after each run. It changes rows.bin (build_search does), so run it on a tree
 * that is about to be published anyway.
 *
 * usage: node tools/cat_determinism.mjs
 */
import { spawnSync } from 'child_process';
import fs from 'fs';

const env = { ...process.env, LAQTA_UP: 'apps/laqta/chunks', LAQTA_DSC: 'apps/laqta/dsc' };
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { env, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) {
    console.log('FAIL ' + cmd + ' ' + args.join(' ') + ' exited ' + r.status);
    console.log((r.stdout || '').split('\n').slice(-6).join('\n'));
    console.log((r.stderr || '').split('\n').slice(-6).join('\n'));
    process.exit(1);
  }
  return r.stdout || '';
};
const counts = () => {
  const out = run('python3', ['tools/recount_cats.py']);
  const m = /\{.*\}/.exec(out);
  return m ? JSON.parse(m[0]) : null;
};

run('node', ['tools/build_search.js', '--write']);
const a = counts();
run('node', ['tools/build_search.js', '--write']);
const b = counts();

const keys = [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].sort();
const diff = keys.filter(k => (a || {})[k] !== (b || {})[k]);
if (!diff.length) {
  console.log('cat_determinism OK — two builds, same sections: ' + JSON.stringify(a));
  process.exit(0);
}
console.log('cat_determinism FAIL — ' + diff.length + ' section(s) moved between two builds of the same tree:');
for (const k of diff) console.log('  ' + k + ': ' + a[k] + ' → ' + b[k]);
console.log('  a: ' + JSON.stringify(a));
console.log('  b: ' + JSON.stringify(b));
process.exit(1);
