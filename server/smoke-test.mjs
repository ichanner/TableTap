import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {closeConnection, dbConnection} from './src/config/mongoConnection.js';
import {tables} from './src/config/mongoCollections.js';

const baseUrl = (process.env.SMOKE_WEB_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');

const loginAs = async (email) => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({email, password: 'password123'})
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return res.headers.get('set-cookie').split(';')[0];
};

const run = async () => {
  await dbConnection();
  const t1 = await (await tables()).findOne({tableNumber: 'T1'});
  assert.ok(t1?.token, 'Table T1 must be seeded');
  await closeConnection();

  for (const page of ['/login', '/kitchen', '/floor', '/admin/menu', '/admin/tables', '/admin/staff', '/admin/analytics', '/admin/history', `/t/${t1.token}`]) {
    const res = await fetch(`${baseUrl}${page}`);
    assert.equal(res.status, 200, `Expected 200 for ${page}`);
  }

  const [mgr, kit, srv] = await Promise.all([
    loginAs('manager@tabletap.dev'),
    loginAs('kitchen@tabletap.dev'),
    loginAs('server@tabletap.dev')
  ]);

  const menuRes = await fetch(`${baseUrl}/api/diner/menu?token=${encodeURIComponent(t1.token)}`);
  assert.equal(menuRes.status, 200);
  const dinerCookie = menuRes.headers.get('set-cookie')?.split(';')[0] || '';
  const menu = await menuRes.json();
  const item = menu.items.find((entry) => entry.isAvailable);
  assert.ok(item, 'At least one menu item must be available');

  const orderRes = await fetch(`${baseUrl}/api/diner/orders`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', ...(dinerCookie ? {Cookie: dinerCookie} : {})},
    body: JSON.stringify({
      token: t1.token,
      visit: menu.table.visit,
      requestId: randomUUID(),
      items: [{menuItemId: item._id, quantity: 1}]
    })
  });
  assert.equal(orderRes.status, 201);
  const {order} = await orderRes.json();

  for (const status of ['preparing', 'ready']) {
    const upd = await fetch(`${baseUrl}/api/orders/${order._id}/items/${order.items[0]._id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json', Cookie: kit},
      body: JSON.stringify({status})
    });
    assert.equal(upd.status, 200);
  }

  assert.equal((await fetch(`${baseUrl}/api/orders/${order._id}/served`, {method: 'PATCH', headers: {Cookie: srv}})).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/tables/${t1._id.toString()}/close`, {method: 'PATCH', headers: {Cookie: srv}})).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/analytics?days=14`, {headers: {Cookie: mgr}})).status, 200);

  console.log('Smoke test passed');
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
