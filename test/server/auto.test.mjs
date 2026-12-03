// "Everyone is friends with everyone" (Jan, 3. 12. 2026), against the local stack from up.sh. Run by auto.sh, which runs the
// one-time server script with psql between the two phases: node auto.test.mjs before | after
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
const join = async m => { m.code = (await rpc('bm_register', { ...id(m), p_name: m.name })).code; return m; };
const add = (m, friend) => rpc('bm_add', { ...id(m), p_code: friend.code });

if (process.argv[2] === 'before') {
  // switch off (the default): friends only by code, as before; Zala only typed a name
  const Z = await join(who('Zala')), P = await join(who('Pia')), Q = await join(who('Quentin'));
  await add(P, Q);
  assert.deepEqual(await names(P), ['Pia', 'Quentin']);
  assert.equal((await rpc('bm_peek', { p_code: P.code })).circle, false);
  writeFileSync(FILE, JSON.stringify({ P, Q, Z }));
  console.log('auto, before: Pia and Quentin are friends, Zala alone');
} else {
  const { P, Q, Z } = JSON.parse(readFileSync(FILE, 'utf8')); unlinkSync(FILE);
  const all = [P, Q, Z];
  // the one-time script put the members connected by friendship in the circle; Zala (no friend) stays out
  assert.deepEqual(await names(P), ['Pia', 'Quentin']);
  assert.deepEqual(await names(Z), ['Zala']);
  // the invite screen learns that accepting means the whole circle
  assert.equal((await rpc('bm_peek', { p_code: P.code })).circle, true);
  assert.equal((await rpc('bm_peek', { p_code: Z.code })).circle, false);
  // a stranger who only types a name on the bare address sees nobody, and nobody sees them
  const S = await join(who('Stranger')); all.push(S);
  assert.equal((await rpc('bm_sync', { ...id(S), p_stats: null })).friends, 0);
  assert.deepEqual(await names(S), ['Stranger']);
  assert.deepEqual(await names(P), ['Pia', 'Quentin']);
  // a newcomer who accepts Pia's invite is friends with everyone in the circle at once
  const R = await join(who('Rok')); all.push(R);
  const r = await add(R, P);
  assert.equal(r.ok, true); assert.equal(r.me.friends, 2);
  assert.deepEqual(await names(R), ['Pia', 'Quentin', 'Rok']);
  assert.deepEqual(await names(Q), ['Pia', 'Quentin', 'Rok']);
  await rpc('bm_post', { ...id(R), p_body: 'Pozdrav vsem!' });
  assert.ok((await rpc('bm_feed', id(Q))).some(x => x.body === 'Pozdrav vsem!'));
  // the other way round: a member adds a newcomer's code, the newcomer joins the circle
  const V = await join(who('Vesna')); all.push(V);
  await add(Q, V);
  assert.deepEqual(await names(V), ['Pia', 'Quentin', 'Rok', 'Vesna']);
  // two strangers who add each other stay a pair outside the circle
  const T = await join(who('Tina')), U = await join(who('Urban')); all.push(T, U);
  await add(T, U);
  assert.deepEqual(await names(T), ['Tina', 'Urban']);
  assert.ok(!(await names(P)).includes('Tina'));
  // removing a friend sticks: a new name or adding someone else in the circle does not bring them back
  await rpc('bm_unfriend', { ...id(P), p_friend: R.p_id });
  await rpc('bm_register', { ...id(R), p_name: 'Rok V.' });
  await add(R, Q);
  assert.deepEqual(await names(P), ['Pia', 'Quentin', 'Vesna']);
  // ... and a code still works as before
  assert.equal((await add(R, P)).ok, true);
  assert.deepEqual(await names(P), ['Pia', 'Quentin', 'Rok V.', 'Vesna']);
  // two newcomers accepting an invite at the same moment become friends with each other too
  const W1 = await join(who('Wanda')), W2 = await join(who('Walter')); all.push(W1, W2);
  await Promise.all([add(W1, P), add(W2, P)]);
  assert.ok((await names(W1)).includes('Walter'), 'simultaneous newcomers see each other');
  assert.deepEqual(await names(W2), ['Pia', 'Quentin', 'Rok V.', 'Vesna', 'Walter', 'Wanda']);
  // a newcomer accepts Pia's invite while Quentin types the newcomer's code: both succeed (no deadlock), one circle
  for (let i = 0; i < 5; i++) {
    const X = await join(who('Xenia' + i)); all.push(X);
    const [a, b] = await Promise.all([add(X, P), add(Q, X)]);
    assert.equal(a.ok, true); assert.equal(b.ok, true);
    assert.ok((await names(X)).includes('Vesna'), 'the newcomer is in the circle');
  }
  // the switch and the helpers can't be read or called from outside
  for (const path of ['/bm_settings', '/rpc/bm__everyone', '/rpc/bm__join']) {
    const post = path.includes('rpc');
    const res = await fetch(URL_ + path, { method: post ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: post ? JSON.stringify({ p_member: S.p_id }) : undefined });
    assert.ok(res.status >= 400, path + ' must be closed, got ' + res.status);
  }
  assert.deepEqual(await names(S), ['Stranger'], 'the stranger is still alone');
  for (const m of all) await rpc('bm_forget', id(m));
  console.log('auto, after: all checks passed');
}
