import type { Server } from "node:http";
function port(server: Server): number { const address = server.address(); if (!address || typeof address === "string") throw Error("TCP address expected"); return address.port; }
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHandler } from '../src/http.js';
import { Inbox } from '../src/inbox.js';
import { ConfigSchema, RuntimeSchema } from '../src/schema.js';

const key = 'isolated-secret-01234567890123456789';
const receiver = () => ({ receivePolicy: { filters: [{ source: 'payload', field: 'event', op: 'equals', value: 'created' }] }, fields: [{ name: 'message', type: 'string', expression: '$.message' }] });
const event = JSON.stringify({ event: 'created', message: 'local task', secret: 'unmapped-data' });
async function fixture(t, endpointChanges = {}, runtimeChanges = {}) {
  let config = ConfigSchema.parse({ endpoints: [{ id: 'local', enabled: true, secret: key, events: ['created'], eventReceivers: { created: receiver() }, ...endpointChanges }] });
  const runtime = RuntimeSchema.parse(runtimeChanges);
  const data = new Map();
  const received = [];
  let fails = false, clock = Date.now();
  const source = {
    config: () => config,
    configured: () => true,
    atomic: fn => fn(),
    state: { get: id => data.get(id), set: (id, value) => value === undefined ? data.delete(id) : data.set(id, value), keys: family => [...data.keys()].filter(id => id.startsWith(family.prefix)) },
    receive: async trigger => { if (fails) throw Error('local downstream failure'); received.push(trigger); return 'stored'; },
  };
  const inbox = new Inbox(source, runtime, { clock: () => clock, random: () => .5 });
  const server = createServer(createHandler(source, {}, inbox, runtime));
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const url = `http://127.0.0.1:${port(server)}/hooks/local`;
  return { source, runtime, inbox, received,
    disable: () => { config = undefined; },
    fail: value => { fails = value; },
    advance: ms => { clock += ms; },
    restartInbox: () => new Inbox(source, runtime, { clock: () => clock, random: () => .5 }),
    request: async (body = event, headers = {}, path = '') => {
      const response = await fetch(url + path, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-webhook-key': key, ...headers }, signal: AbortSignal.timeout(5000) });
      return { status: response.status, headers: response.headers, body: await response.json() };
    },
  };
}

test('rejects malformed JSON and invalid mapped values without exposing credentials', async t => {
  const f = await fixture(t);
  for (const body of ['{', '{"event":"created"}', '{"event":"created","message":null}', '{"event":"created","message":42}']) {
    const response = await f.request(body);
    assert.equal(response.status, 400);
    assert.ok(!JSON.stringify(response.body).includes(key));
  }
  for (const body of ['null', '[]', '"string"']) {
    assert.deepEqual((await f.request(body)).body, { errorCode: 'receive_conditions', reason: '请求未匹配任何已启用事件的接收条件' });
  }
  assert.equal(f.inbox.rows().length, 0);
});

test('rejects ambiguous event receivers before creating a receipt', async t => {
  const f = await fixture(t, { events: ['created', 'other'], eventReceivers: { created: receiver(), other: receiver() } });
  assert.deepEqual((await f.request()).body, { errorCode: 'ambiguous_event_rules', reason: '请求同时匹配多个事件，请调整接收条件' });
  assert.equal(f.inbox.rows().length, 0);
});

test('uses configured authentication header and only forwards mapped fields', async t => {
  const f = await fixture(t, { authHeader: 'X-Local-Token' });
  assert.equal((await f.request()).status, 401);
  const accepted = await f.request(event, { 'X-Local-Token': key, authorization: 'sensitive', cookie: 'sensitive' });
  assert.equal(accepted.status, 202);
  await f.inbox.tick();
  assert.equal(f.received.length, 1);
  assert.equal(f.received[0].text, '{"message":"local task"}');
  assert.deepEqual(f.received[0].meta.webhookMapped, { message: 'local task' });
  assert.equal(f.received[0].meta.webhookAdmission, 'ignore');
  assert.ok(!JSON.stringify(f.received).includes(key));
  assert.ok(!JSON.stringify(f.received).includes('unmapped-data'));
});

test('enforces body size and per-handler rate limits with retry advice', async t => {
  const f = await fixture(t, {}, { maxBodyBytes: 1024, ratePerMinute: 2 });
  assert.equal((await f.request('x'.repeat(1025))).status, 413);
  assert.equal((await f.request()).status, 202);
  const rate = await f.request();
  assert.equal(rate.status, 429);
  assert.equal(rate.headers.get('retry-after'), '5');
});

test('handles absent sources and unsupported media explicitly', async t => {
  const f = await fixture(t);
  assert.equal((await f.request(event, { 'content-type': 'text/plain' })).status, 415);
  f.disable();
  assert.equal((await f.request()).status, 404);
});

test('rejects incomplete enabled event configuration before enqueue', async t => {
  const incomplete = receiver();
  incomplete.fields = [];
  const f = await fixture(t, { eventReceivers: { created: incomplete } });
  assert.equal((await f.request()).status, 400);
  assert.equal(f.inbox.rows().length, 0);
});

test('concurrent duplicate bodies have independent IDs; retries preserve accepted task ID', async t => {
  const f = await fixture(t, {}, { maxAttempts: 2 });
  const responses = await Promise.all(Array.from({ length: 6 }, () => f.request()));
  assert.ok(responses.every(r => r.status === 202));
  assert.equal(new Set(responses.map(r => r.body.id)).size, 6);
  f.fail(true);
  await Promise.all([f.inbox.tick(), f.inbox.tick()]);
  const id = responses[0].body.id;
  assert.equal(f.inbox.get('local', id).attempts, 1);
  f.advance(10000);
  const restarted = f.restartInbox();
  await restarted.tick();
  assert.equal(restarted.get('local', id).status, 'dead');
  assert.equal(restarted.get('local', id).attempts, 2);
  assert.equal((await f.request('', {}, `/receipts/${id}/retry`)).status, 202);
  f.fail(false);
  await restarted.tick();
  assert.equal(restarted.get('local', id).status, 'stored');
  assert.equal(f.received[0].channel.address.eventId, id);
});

test('default is 100 MiB and accepts 2 MiB JSON', async t => {
 const f = await fixture(t);
 assert.equal(f.runtime.maxBodyBytes, 104857600);
 const response = await f.request(JSON.stringify({event:'created',message:'x'.repeat(2097152)}));
 assert.equal(response.status,202); assert.equal(typeof response.body.id,'string'); assert.equal(response.body.status,'queued');
});
test('errors have codes and Chinese reasons', async t => {
 const f = await fixture(t, {}, {maxBodyBytes:1024});
 for (const response of [await f.request('{'),await f.request(event, {'x-webhook-key':'wrong'}),await f.request('x'.repeat(1025))]) {
 assert.deepEqual(Object.keys(response.body).sort(), ['errorCode','reason']); assert.match(response.body.reason, /[\u4e00-\u9fff]/);
 }
});
