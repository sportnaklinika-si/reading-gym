// "Everyone is friends with everyone" (Jan, 3. 12. 2026), against the local stack from up.sh. Run by auto.sh, which flips the
// server switch with psql between the two phases: node auto.test.mjs before | after
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
const URL_ = process.env.BM_URL || 'http://bm-api:3000', FILE = 'test/server/auto-state.tmp.json';
async function rpc(fn, args) {
  const r = await fetch(URL_ + '/rpc/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) });
  const t = await r.text(), d = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error((d && d.message) || r.status);
  return d;
}
const rnd = n => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const who = name => ({ p_id: rnd(16), p_key: rnd(32), name }), id = m => ({ p_id: m.p_id, p_key: m.p_key });
const names = async m => (await rpc('bm_board', id(m))).members.map(x => x.name).sort();

if (process.argv[2] === 'before') {
  // switch off (the default): joining makes no friends
  const P = who('Pia'), Q = who('Quentin');
  for (const m of [P, Q]) assert.equal((await rpc('bm_register', { ...id(m), p_name: m.name })).friends, 0);
  assert.deepEqual(await names(P), ['Pia']);
  writeFileSync(FILE, JSON.stringify({ P, Q }));
  console.log('auto, before: nobody is friends yet');
} else {
  const { P, Q } = JSON.parse(readFileSync(FILE, 'utf8')); unlinkSync(FILE);
  // the one-time script made the existing members friends, both ways
  assert.deepEqual(await names(P), ['Pia', 'Quentin']);
  assert.deepEqual(await names(Q), ['Pia', 'Quentin']);
  // the switch is on: a newcomer is friends with everyone at once, and everyone sees the newcomer
  const R = who('Rok');
  const r = await rpc('bm_register', { ...id(R), p_name: R.name });
  assert.equal(r.friends, 2);
  assert.deepEqual(await names(R), ['Pia', 'Quentin', 'Rok']);
  assert.deepEqual(await names(P), ['Pia', 'Quentin', 'Rok']);
  // a post by the newcomer reaches the others
  await rpc('bm_post', { ...id(R), p_body: 'Pozdrav vsem!' });
  assert.ok((await rpc('bm_feed', id(Q))).some(x => x.body === 'Pozdrav vsem!'));
  // removing a friend sticks: a new name (bm_register again) does not add them back
  await rpc('bm_unfriend', { ...id(P), p_friend: R.p_id });
  await rpc('bm_register', { ...id(R), p_name: 'Rok V.' });
  assert.deepEqual(await names(P), ['Pia', 'Quentin']);
  assert.deepEqual(await names(R), ['Quentin', 'Rok V.']);
  // a friend code still works as before
  const pc = (await rpc('bm_sync', { ...id(P), p_stats: null })).code;
  assert.equal((await rpc('bm_add', { ...id(R), p_code: pc })).ok, true);
  assert.deepEqual(await names(P), ['Pia', 'Quentin', 'Rok V.']);
  // the switch can't be read or changed from outside
  for (const path of ['/bm_settings', '/rpc/bm__everyone']) {
    const res = await fetch(URL_ + path, { method: path.includes('rpc') ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: path.includes('rpc') ? JSON.stringify({ p_member: R.p_id }) : undefined });
    assert.ok(res.status >= 400, path + ' must be closed, got ' + res.status);
  }
  for (const m of [P, Q, R]) await rpc('bm_forget', id(m));
  console.log('auto, after: all checks passed');
}
