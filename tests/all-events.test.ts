import type { Server } from "node:http";
function port(server: Server): number { const address = server.address(); if (!address || typeof address === "string") throw Error("TCP address expected"); return address.port; }
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHandler } from '../src/http.js';
import { Inbox } from '../src/inbox.js';
import { EndpointSchema, RuntimeSchema } from '../src/schema.js';

const receiver = {
  receivePolicy: { filters: [{ source: 'payload', field: 'type', op: 'equals', value: 'created' }] },
  fields: [{ name: 'message', type: 'string', expression: '$.message' }],
};

for (const mode of ['all', 'selected']) {
  test(`${mode} event subscription follows the saved enabled-event contract over HTTP`, async () => {
    const endpoint = EndpointSchema.parse({
      id: 'local', enabled: true, secret: 'isolated-test-secret-123456',
      eventsMode: mode, events: [], eventTypes: ['created'],
      eventReceivers: { created: receiver },
    });
    const rows = new Map();
    const source = { configured: () => true, receive: async () => "stored",
      config: () => ({ endpoints: [endpoint] }),
      atomic: work => work(),
      state: {
        get: key => rows.get(key),
        set: (key, value) => value === undefined ? rows.delete(key) : rows.set(key, value),
        keys: family => [...rows.keys()].filter(key => key.startsWith(family.prefix)),
      },
    };
    const inbox = new Inbox(source, RuntimeSchema.parse({}));
    const server = createServer(createHandler(source, {}, inbox, RuntimeSchema.parse({})));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const response = await fetch(`http://127.0.0.1:${port(server)}/hooks/local`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-webhook-key': endpoint.secret },
        body: JSON.stringify({ type: 'created', message: 'local only' }),
      });
      assert.equal(response.status, mode === 'all' ? 202 : 422);
      const receipt = await response.json();
      if (mode === 'all') assert.equal(receipt.status, 'queued');
      else assert.equal(receipt.errorCode, 'receive_conditions');
      assert.equal(rows.size, mode === 'all' ? 1 : 0);
      if (mode === 'all') {
        const query = await fetch(`http://127.0.0.1:${port(server)}/hooks/local/receipts/${receipt.id}`, {
          headers: { 'x-webhook-key': endpoint.secret },
        });
        assert.equal(query.status, 200);
        assert.equal((await query.json()).status, 'queued');
      }
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });
}
