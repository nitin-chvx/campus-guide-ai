import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import http from 'node:http';
import express from 'express';
import test, { after, before } from 'node:test';
import process from 'node:process';
import { pool } from '../src/db.js';
import chatRouter from '../src/routes/chat.js';
import { askGemini } from '../src/ai/gemini.js';

const originalFetch = globalThis.fetch;
const originalKey = process.env.GEMINI_API_KEY;
const originalModel = process.env.GEMINI_MODEL;
const originalFallbackModel = process.env.GEMINI_FALLBACK_MODEL;
let server;
let baseUrl;
let capturedRequests = [];
let queuedResponses = [];
let throwFromFetch = null;
let requestIpCounter = 1;
const originalPoolQuery = pool.query;
const originalDirectoryFlag = process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY;

const campusFixture = [
  {
    id: 'central-library', name: 'Central Library', type: 'Library',
    description: 'Central university library with books and journals',
    zone: 'Academic Zone', latitude: null, longitude: null, is_verified: true,
  },
  {
    id: 'cafeteria', name: 'Cafeteria', type: 'Food',
    description: 'Campus dining area', zone: 'Student Life',
    latitude: null, longitude: null, is_verified: true,
  },
];

function jsonResponse(status, data, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function modelResponse(text) {
  return jsonResponse(200, {
    candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
  });
}

function modelUnavailable(status, retryAfter = '0') {
  return jsonResponse(status, {
    error: { code: status, status: status === 503 ? 'UNAVAILABLE' : 'RESOURCE_EXHAUSTED', message: 'mock provider failure' },
  }, { 'Retry-After': retryAfter });
}

function mockFetch() {
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    capturedRequests.push({ url: String(url), body });
    if (throwFromFetch) throw throwFromFetch;
    const queued = queuedResponses.shift();
    if (queued) return queued;
    const latest = body.contents?.at(-1)?.parts?.map((part) => part.text || '').join(' ') || '';
    return modelResponse(contextualAnswer(latest));
  };
}

function requestJson(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const request = http.request(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        'X-Forwarded-For': `198.51.100.${requestIpCounter++}`,
      },
    }, (response) => {
      let responseBody = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { responseBody += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, body: JSON.parse(responseBody) }));
    });
    request.on('error', reject);
    request.end(data);
  });
}

function contextualAnswer(question) {
  const q = question.toLowerCase();
  if (q.includes('facility') || q.includes('facilities')) {
    return 'The verified record describes the Central Library as a university library with books and journals. It does not list separate facilities.';
  }
  if (q.includes('near')) return 'The directory does not provide distance or adjacency information.';
  if (q.includes('cafeteria')) return 'The Cafeteria is listed in Student Life.';
  if (q.includes('artificial intelligence')) return 'Artificial intelligence is when computers do tasks that usually need human thinking.';
  if (q.includes('simple words')) return 'It means teaching computers to do useful thinking tasks, like recognizing patterns.';
  if (q.includes('tell me more')) return 'The Central Library record describes books and journals for students and faculty.';
  return 'The Central Library is listed in the Academic Zone.';
}

before(async () => {
  delete process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY;
  process.env.GEMINI_API_KEY = 'test-key-never-sent-to-google';
  process.env.GEMINI_MODEL = 'gemini-3.8-flash';
  process.env.GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
  pool.query = async (sql, values = []) => {
    if (sql.includes('SELECT DISTINCT type FROM buildings')) {
      return { rows: [{ type: 'Food' }, { type: 'Library' }] };
    }
    const searchValues = JSON.stringify(values).toLowerCase();
    if (searchValues.includes('absent') || searchValues.includes('%from%') || searchValues.includes('%our%')) return { rows: [] };
    if (sql.includes('SELECT id FROM buildings') && sql.includes('LOWER(name) = LOWER($1)')) {
      const building = campusFixture.find((entry) => entry.name.toLowerCase() === String(values[0]).toLowerCase());
      return { rows: building ? [{ id: building.id }] : [] };
    }
    if (sql.includes('SELECT id, name FROM buildings')) {
      return { rows: campusFixture.map(({ id, name }) => ({ id, name })) };
    }
    if (sql.includes('FROM buildings')) return { rows: campusFixture };
    return { rows: [] };
  };
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/chat', chatRouter);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  mockFetch();
});

after(async () => {
  globalThis.fetch = originalFetch;
  pool.query = originalPoolQuery;
  if (originalDirectoryFlag === undefined) delete process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY;
  else process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY = originalDirectoryFlag;
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalKey;
  if (originalModel === undefined) delete process.env.GEMINI_MODEL;
  else process.env.GEMINI_MODEL = originalModel;
  if (originalFallbackModel === undefined) delete process.env.GEMINI_FALLBACK_MODEL;
  else process.env.GEMINI_FALLBACK_MODEL = originalFallbackModel;
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('Sequences A, B and C retain history, database records, and context cards', async () => {
  const transcript = [];
  const ask = async (message) => {
    const result = await requestJson('/api/chat', { message, history: transcript });
    assert.equal(result.status, 200);
    transcript.push({ role: 'user', content: message }, { role: 'assistant', content: result.body.answer });
    return result.body;
  };

  let answer = await ask('Where is the Central Library?');
  assert.equal(answer.verified, true);
  assert.ok(answer.buildings.some((building) => building.name === 'Central Library'));
  assert.match(answer.answer, /Central Library/);

  answer = await ask('Tell me more about it.');
  assert.equal(answer.contextBuilding.name, 'Central Library');
  assert.ok(answer.buildings.some((building) => building.id === answer.contextBuilding.id));
  assert.match(answer.answer, /books and journals/i);

  answer = await ask('What facilities are available there?');
  assert.equal(answer.contextBuilding.name, 'Central Library');
  assert.match(answer.answer, /record|facilit/i);
  assert.ok(answer.buildings.some((building) => building.name === 'Central Library'));

  transcript.length = 0;
  answer = await ask('Where is the cafeteria?');
  assert.ok(answer.buildings.some((building) => building.name === 'Cafeteria'));
  answer = await ask('Is it near the library?');
  assert.ok(answer.buildings.some((building) => building.name === 'Cafeteria'));
  assert.ok(answer.buildings.some((building) => building.name === 'Central Library'));
  assert.match(answer.answer, /distance|adjacency|nearby/i);

  transcript.length = 0;
  answer = await ask('What is artificial intelligence?');
  assert.equal(answer.verified, false);
  answer = await ask('Explain it in simple words.');
  assert.match(answer.answer, /computers|thinking/i);

  const historyWire = capturedRequests.at(-1).body.contents;
  assert.ok(historyWire.some((turn) => turn.parts?.some((part) => /What is artificial intelligence/.test(part.text || ''))));
  assert.ok(historyWire.some((turn) => turn.role === 'model' && turn.parts?.some((part) => /Artificial intelligence/.test(part.text || ''))), JSON.stringify(historyWire));
  assert.equal(JSON.stringify(capturedRequests).includes('Central university library with books and journals'), false);
});

test('A missing campus record is not marked verified and an unknown follow-up asks for clarification', async () => {
  const missing = await requestJson('/api/chat', { message: 'Where is a facility absent from our database?' });
  assert.equal(missing.status, 200);
  assert.equal(missing.body.verified, false, JSON.stringify(missing.body));
  assert.match(missing.body.answer, /verified information/i);
  assert.equal(missing.body.buildings.length, 0);

  const unclear = await requestJson('/api/chat', { message: 'Tell me more about it.' });
  assert.equal(unclear.body.verified, false);
  assert.match(unclear.body.answer, /which|what would you like/i);
});

test('campus directory answers are deterministic and do not call Gemini', async () => {
  for (const status of [503, 504, 429]) {
    queuedResponses = [modelUnavailable(status), modelUnavailable(status)];
    capturedRequests = [];
    const response = await requestJson('/api/chat', { message: 'Where is the Central Library?' });
    assert.equal(response.status, 200);
    assert.equal(response.body.provider, 'database');
    assert.equal(response.body.verified, true);
    assert.ok(response.body.buildings.some((building) => building.name === 'Central Library'));
    assert.match(response.body.answer, /Central Library/);
    assert.equal(capturedRequests.length, 0, `campus answer must not call Gemini for status ${status}`);
  }
});

test('Gemini success uses configured model; permanent errors do not retry; API timeout is distinct', async () => {
  capturedRequests = [];
  queuedResponses = [modelResponse('Mock success.')];
  const result = await askGemini({ systemPrompt: 'Test prompt.', input: [{ role: 'user', parts: [{ text: 'hello' }] }] });
  assert.equal(result, 'Mock success.');
  assert.match(capturedRequests[0].url, /models\/gemini-3\.8-flash:generateContent/);

  capturedRequests = [];
  queuedResponses = [jsonResponse(404, { error: { code: 404, status: 'NOT_FOUND', message: 'invalid model' } })];
  await assert.rejects(
    askGemini({ systemPrompt: 'Test prompt.', input: 'hello' }),
    (error) => error.category === 'model_endpoint'
  );
  assert.equal(capturedRequests.length, 1);

  capturedRequests = [];
  queuedResponses = [jsonResponse(403, { error: { code: 403, status: 'PERMISSION_DENIED', message: 'invalid key' } })];
  await assert.rejects(
    askGemini({ systemPrompt: 'Test prompt.', input: 'hello' }),
    (error) => error.category === 'authentication'
  );
  assert.equal(capturedRequests.length, 1);

  capturedRequests = [];
  throwFromFetch = Object.assign(new Error('mock timeout'), { name: 'TimeoutError' });
  await assert.rejects(
    askGemini({ systemPrompt: 'Test prompt.', input: 'hello' }),
    (error) => error.category === 'timeout'
  );
  assert.equal(capturedRequests.length, 2);
  throwFromFetch = null;

  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  await assert.rejects(
    askGemini({ systemPrompt: 'Test prompt.', input: 'hello' }),
    (error) => error.category === 'configuration'
  );
  process.env.GEMINI_API_KEY = previousKey;
});

test('Gemini fallback succeeds after both primary attempts fail and receives the same input', async () => {
  process.env.GEMINI_MODEL = 'gemini-primary-test';
  process.env.GEMINI_FALLBACK_MODEL = 'gemini-fallback-test';
  capturedRequests = [];
  queuedResponses = [modelUnavailable(503), modelUnavailable(503), modelResponse('Fallback answer.')];
  const systemPrompt = 'Same system prompt';
  const input = [{ role: 'user', parts: [{ text: 'same input' }] }];

  const answer = await askGemini({ systemPrompt, input });
  assert.equal(answer, 'Fallback answer.');
  assert.equal(capturedRequests.length, 3);
  assert.match(capturedRequests[0].url, /models\/gemini-primary-test:/);
  assert.match(capturedRequests[1].url, /models\/gemini-primary-test:/);
  assert.match(capturedRequests[2].url, /models\/gemini-fallback-test:/);
  for (const request of capturedRequests) {
    assert.deepEqual(request.body.contents, input);
    assert.deepEqual(request.body.systemInstruction, { role: 'user', parts: [{ text: systemPrompt }] });
  }
});

test('Gemini throws the fallback error when both models fail', async () => {
  process.env.GEMINI_MODEL = 'gemini-primary-test';
  process.env.GEMINI_FALLBACK_MODEL = 'gemini-fallback-test';
  capturedRequests = [];
  queuedResponses = [modelUnavailable(503), modelUnavailable(503), modelUnavailable(504)];

  await assert.rejects(
    askGemini({ systemPrompt: 'Test prompt.', input: 'hello' }),
    (error) => error.category === 'gateway_timeout' && error.httpStatus === 504
  );
  assert.equal(capturedRequests.length, 3);
  assert.match(capturedRequests[2].url, /models\/gemini-fallback-test:/);
});

test('Gemini throws the fallback error when the primary times out and fallback returns 503', async () => {
  process.env.GEMINI_MODEL = 'gemini-primary-test';
  process.env.GEMINI_FALLBACK_MODEL = 'gemini-fallback-test';
  capturedRequests = [];
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    capturedRequests.push({ url: String(url), body });
    calls += 1;
    if (calls === 1) throw Object.assign(new Error('mock timeout'), { name: 'TimeoutError' });
    return modelUnavailable(503);
  };

  await assert.rejects(
    askGemini({ systemPrompt: 'Test prompt.', input: 'hello' }),
    (error) => error.category === 'unavailable' && error.httpStatus === 503
  );
  assert.equal(capturedRequests.length, 2);
  assert.match(capturedRequests[1].url, /models\/gemini-fallback-test:/);
  mockFetch();
});

test('Gemini does not retry the primary as fallback when both model names are equal', async () => {
  process.env.GEMINI_MODEL = 'gemini-same-test';
  process.env.GEMINI_FALLBACK_MODEL = 'gemini-same-test';
  capturedRequests = [];
  queuedResponses = [modelUnavailable(503), modelUnavailable(503)];

  await assert.rejects(
    askGemini({ systemPrompt: 'Test prompt.', input: 'hello' }),
    (error) => error.category === 'unavailable'
  );
  assert.equal(capturedRequests.length, 2);
});

test('temporary provider errors retry once and succeed on the second attempt', async () => {
  for (const status of [503, 504, 429]) {
    capturedRequests = [];
    queuedResponses = [modelUnavailable(status, '0'), modelResponse(`recovered from ${status}`)];
    const answer = await askGemini({ systemPrompt: 'Test prompt.', input: 'hello' });
    assert.equal(answer, `recovered from ${status}`);
    assert.equal(capturedRequests.length, 2);
  }

  capturedRequests = [];
  queuedResponses = [modelUnavailable(503, '1'), modelResponse('retried after Retry-After')];
  const start = Date.now();
  const answer = await askGemini({ systemPrompt: 'Test prompt.', input: 'hello' });
  assert.equal(answer, 'retried after Retry-After');
  assert.ok(Date.now() - start >= 950, 'Retry-After: 1 should delay the retry by about one second');
  assert.equal(capturedRequests.length, 2);
});

test('general questions fail clearly without a key; database outage is not labeled verified', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  const missingKey = await requestJson('/api/chat', { message: 'What is artificial intelligence?' });
  assert.equal(missingKey.status, 503);
  assert.equal(missingKey.body.success, false);
  process.env.GEMINI_API_KEY = previousKey;

  const originalQuery = pool.query;
  pool.query = async () => { throw new Error('mock database outage'); };
  try {
    const failed = await requestJson('/api/chat', { message: 'Where is the Central Library?' });
    assert.equal(failed.status, 503);
    assert.equal(failed.body.success, false);
  } finally {
    pool.query = originalQuery;
  }
});

test('unverified selected location context reaches Gemini without being marked verified', async () => {
  capturedRequests = [];
  const locationContext = {
    id: 'unverified-landmark-1',
    kind: 'location',
    name: 'Kirti Stambh',
    type: 'Landmark',
    description: 'A tower listed in the campus directory.',
    isVerified: false,
  };
  const result = await requestJson('/api/chat', {
    message: 'What information is available about this place?',
    locationContext,
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.provider, 'gemini');
  assert.equal(result.body.verified, false);
  const systemInstruction = capturedRequests[0].body.systemInstruction.parts.map(({ text }) => text).join("\n");
  assert.match(systemInstruction, /unverified client metadata/i);
  assert.match(systemInstruction, /Kirti Stambh/);

  const invalid = await requestJson('/api/chat', {
    message: 'Tell me about it.',
    locationContext: { ...locationContext, isVerified: true },
  });
  assert.equal(invalid.status, 400);
});
