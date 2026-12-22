import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatRateLimiter } from '../src/middleware/chatRateLimit.js';

function invoke(limiter, ip = '203.0.113.1') {
  const response = {
    headers: {},
    statusCode: 200,
    body: undefined,
    set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let continued = false;
  limiter({ ip }, response, () => { continued = true; });
  return { ...response, continued };
}

test('chat rate limiter allows 15 requests per minute and blocks the next with Retry-After', () => {
  let timestamp = 1_000_000;
  const limiter = createChatRateLimiter({ now: () => timestamp });
  for (let i = 0; i < 15; i += 1) assert.equal(invoke(limiter).continued, true);

  const blocked = invoke(limiter);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.headers['Retry-After'], '60');
  assert.deepEqual(blocked.body, {
    success: false,
    message: 'Too many questions. Please wait and try again.',
  });

  timestamp += 60_000;
  assert.equal(invoke(limiter).continued, true);
});

test('chat rate limiter blocks at 200 requests per day and resets after a day', () => {
  let timestamp = 2_000_000;
  const limiter = createChatRateLimiter({ now: () => timestamp });
  for (let i = 0; i < 200; i += 1) {
    assert.equal(invoke(limiter).continued, true);
    if ((i + 1) % 15 === 0) timestamp += 60_000;
  }

  const blocked = invoke(limiter);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.headers['Retry-After'], '85620');

  timestamp += 24 * 60 * 60 * 1000;
  assert.equal(invoke(limiter).continued, true);
});

test('chat rate limits are tracked independently for each IP', () => {
  let timestamp = 3_000_000;
  const limiter = createChatRateLimiter({ now: () => timestamp });
  for (let i = 0; i < 15; i += 1) invoke(limiter, '203.0.113.1');
  assert.equal(invoke(limiter, '203.0.113.2').continued, true);
});

test('Retry-After uses the later reset when both limits are reached', () => {
  let timestamp = 4_000_000;
  const limiter = createChatRateLimiter({ now: () => timestamp });
  for (let i = 0; i < 195; i += 1) {
    assert.equal(invoke(limiter, '203.0.113.3').continued, true);
    if ((i + 1) % 15 === 0) timestamp += 60_000;
  }
  for (let i = 0; i < 5; i += 1) assert.equal(invoke(limiter, '203.0.113.3').continued, true);

  const blocked = invoke(limiter, '203.0.113.3');
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.headers['Retry-After'], '85620');
});

test('stale IP entries are removed during a request after an hour has elapsed', () => {
  let timestamp = 5_000_000;
  const limiter = createChatRateLimiter({ now: () => timestamp });
  invoke(limiter, 'stale-ip');
  timestamp += 23 * 60 * 60 * 1000;
  invoke(limiter, 'active-ip');
  timestamp += 60 * 60 * 1000;
  invoke(limiter, 'current-ip');

  assert.equal(limiter.getStoredIpCount(), 2);
});
