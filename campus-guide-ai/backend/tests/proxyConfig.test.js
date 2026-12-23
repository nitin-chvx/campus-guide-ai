import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import test from 'node:test';
import process from 'node:process';
import { createProxyDiagnostic, getTrustProxyHops, maskAddress } from '../src/middleware/proxyConfig.js';

test('trust proxy hops accepts only whole numbers from 1 to 5', () => {
  for (let value = 1; value <= 5; value += 1) assert.equal(getTrustProxyHops(String(value)), value);
  for (const value of ['0', '6', '2.5', 'true', '', ' 3', '3 ']) assert.equal(getTrustProxyHops(value), 1);
  assert.equal(getTrustProxyHops(undefined), 1);
});

test('proxy address masking keeps only the first two IPv4 parts or IPv6 groups', () => {
  assert.equal(maskAddress('192.168.42.7'), '192.168.x.x');
  assert.equal(maskAddress('2001:db8:abcd:1234::1'), '2001:db8:…');
});

test('proxy diagnostic is silent when disabled and masks at most ten forwarded entries', async () => {
  const oldFlag = process.env.LOG_PROXY_CHAIN;
  const oldLog = console.log;
  const logged = [];
  console.log = (line) => logged.push(line);
  const app = express();
  app.set('trust proxy', 3);
  app.use(createProxyDiagnostic());
  app.get('/', (req, res) => res.json({ ip: req.ip }));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    process.env.LOG_PROXY_CHAIN = 'false';
    await fetch(`http://127.0.0.1:${server.address().port}/`);
    assert.equal(logged.length, 0);

    process.env.LOG_PROXY_CHAIN = 'true';
    const entries = Array.from({ length: 12 }, (_, index) => `10.${index}.2.3`);
    const response = await fetch(`http://127.0.0.1:${server.address().port}/`, {
      headers: { 'X-Forwarded-For': entries.join(', '), 'CF-Connecting-IP': '203.0.113.8' },
    });
    const body = await response.json();
    assert.equal(body.ip, '10.9.2.3');
    assert.equal(logged.length, 1);
    const line = JSON.parse(logged[0].slice('Proxy chain: '.length));
    assert.equal(line.xForwardedFor.length, 10);
    assert.deepEqual(line.xForwardedFor[0], '10.0.x.x');
    assert.equal(line.ip, '10.9.x.x');
    assert.equal(line.cfConnectingIp, '203.0.x.x');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    console.log = oldLog;
    if (oldFlag === undefined) delete process.env.LOG_PROXY_CHAIN;
    else process.env.LOG_PROXY_CHAIN = oldFlag;
  }
});

test('three trusted hops resolve req.ip from the third forwarded entry from the right despite a fake left entry', async () => {
  const app = express();
  app.set('trust proxy', 3);
  app.get('/', (req, res) => res.json({ ip: req.ip }));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/`, {
      headers: { 'X-Forwarded-For': '198.51.100.200, 10.0.0.1, 10.0.0.2, 10.0.0.3' },
    });
    assert.deepEqual(await response.json(), { ip: '10.0.0.1' });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
