import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@aws-amplifygen3/backend-client-js';

const endpoint = process.env.FAMILY_LISTS_LOCAL_URL ?? 'http://localhost:3001';
assert.match(endpoint, /^http:\/\/localhost:\d+$/);
const local = (...args) => execFileSync('aws', ['amplifygen3', 'local', ...args], { encoding: 'utf8' });
const status = JSON.parse(local('status', '--output', 'json'));
assert.equal(status.data.local, 'running');
assert.equal(status.data.endpoint, endpoint);
const client = () => createClient(endpoint, 'hpk_v1.local');
const addresses = [];
const password = randomBytes(24).toString('base64url');
const suffix = randomUUID();
let household;
let activeError;

function success(result) {
  assert.equal(result.error, null, result.error?.message);
  return result.data;
}

async function account(role) {
  const email = `${role}-${suffix}@example.test`;
  execFileSync('aws', ['amplifygen3', 'local', 'backend', 'user', 'create', '--email', email, '--name', role, '--email-verified'], { input: password });
  addresses.push(email);
  const api = client();
  success(await api.auth.signIn.email({ email, password }));
  const { session } = success(await api.auth.getSession());
  assert.equal(session.user.emailVerified, true);
  return { api, email, id: session.user.id };
}

try {
  const admin = await account('admin');
  const member = await account('member');
  const outsider = await account('outsider');
  household = success(await admin.api.rpc('create_household', { household_name: `Local check ${suffix}` }));
  const scope = (api) => api.from('shared_lists').select('id,kind').eq('household_id', household);
  const lists = success(await scope(admin.api));
  assert.equal(lists.length, 2);
  assert.deepEqual(success(await scope(outsider.api)), []);
  assert.ok((await scope(client())).error);

  const token = randomBytes(32).toString('hex');
  const invitation = { target_household: household, invited_email: member.email, invite_token: token };
  assert.ok((await outsider.api.rpc('invite_member', invitation)).error);
  success(await admin.api.rpc('invite_member', invitation));
  assert.ok((await outsider.api.rpc('accept_household_invite', { invite_token: token })).error);
  assert.equal(success(await member.api.rpc('accept_household_invite', { invite_token: token })), household);
  assert.ok((await member.api.rpc('accept_household_invite', { invite_token: token })).error);
  assert.equal(success(await scope(member.api)).length, 2);
  assert.ok((await member.api.rpc('remove_household_member', { target_household: household, target_user: admin.id })).error);

  const grocery = { household_id: household, list_id: lists.find((list) => list.kind === 'grocery').id, name: 'Apples', aisle: 'Produce' };
  assert.ok((await outsider.api.from('list_items').insert(grocery)).error);
  const item = success(await member.api.from('list_items').insert(grocery).select().single());
  const complete = (api, id, checked) => api.rpc('set_item_completed', { target_item: id, is_completed: checked });
  assert.ok((await complete(outsider.api, item.id, true)).error);
  success(await complete(member.api, item.id, true));
  const readItem = (id) => admin.api.from('list_items').select('completed,completed_at').eq('id', id).single();
  assert.ok(success(await readItem(item.id)).completed_at);
  success(await complete(admin.api, item.id, false));
  assert.deepEqual(success(await readItem(item.id)), { completed: false, completed_at: null });

  const chore = { household_id: household, list_id: lists.find((list) => list.kind === 'chore').id, name: 'Recycling',
    due_date: '2026-12-18', repeat_cycle: 'weekly', rotate: true, assignee_id: admin.id };
  assert.ok((await admin.api.from('list_items').insert({ ...chore, assignee_id: outsider.id })).error);
  const task = success(await admin.api.from('list_items').insert(chore).select('id').single());
  for (const result of await Promise.all([complete(admin.api, task.id, true), complete(member.api, task.id, true)])) success(result);
  const next = success(await admin.api.from('list_items').select('due_date,assignee_id').eq('previous_occurrence_id', task.id));
  assert.deepEqual(next, [{ due_date: '2026-12-25', assignee_id: member.id }]);
  success(await admin.api.rpc('remove_household_member', { target_household: household, target_user: member.id }));
  assert.deepEqual(success(await scope(member.api)), []);
  assert.ok((await complete(member.api, item.id, true)).error);
  console.log('Passed: private reads and writes, verified-email invitations, replay rejection, shared grocery completion/undo, recurring chore rotation, and access removal.');
} catch (error) {
  activeError = error;
} finally {
  const cleanupErrors = [];
  if (household && /^[0-9a-f-]{36}$/.test(household)) {
    try { local('db', 'query', `delete from public.households where id = '${household}'`); }
    catch (error) { cleanupErrors.push(error); }
  }
  for (const email of addresses) {
    try { local('backend', 'user', 'delete', '--email', email, '--yes'); }
    catch (error) { cleanupErrors.push(error); }
  }
  if (activeError || cleanupErrors.length) throw new AggregateError([...(activeError ? [activeError] : []), ...cleanupErrors], 'Local Family Lists check failed');
  console.log(`Removed ${addresses.length} throwaway local accounts and their test household.`);
}