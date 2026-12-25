import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import test, { after, before } from 'node:test';
import process from 'node:process';
import { pool } from '../src/db.js';
import infrastructureRouter from '../src/routes/infrastructure.js';
import chatRouter from '../src/routes/chat.js';

const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'infrastructure-2026-11-15.json');
const importedSource = JSON.parse(fs.readFileSync(directory, 'utf8'));
const originalQuery = pool.query;
const originalFetch = globalThis.fetch;
const originalNodeEnv = process.env.NODE_ENV;
const originalDirectoryFlag = process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY;
const originalGeminiKey = process.env.GEMINI_API_KEY;
let server;
let baseUrl;
let geminiRequests = 0;
let databaseQueries = 0;
let roomQuerySql = '';
let includeInternalRoomFields = false;

const room = (overrides = {}) => ({
  id: 'mangalayatan:amravati:f0:am-001',
  roomNumber: 'AM-001',
  blockId: 'mangalayatan-block:amravati',
  block: 'Amravati',
  buildingId: null,
  floor: '0',
  academicUnit: 'MAMCRC/MIPER',
  roomType: 'Lab',
  projectorLcd: null,
  seatingCapacity: '30',
  sharingStatus: 'Shared',
  qualityFlags: [],
  ...overrides,
});

const duplicates = [
  room({ id: 'sabarmati-1', roomNumber: 'SB-108', block: 'Sabarmati', floor: '1', roomType: 'Lab' }),
  room({ id: 'sabarmati-2', roomNumber: 'SB-108', block: 'Sabarmati', floor: '2', roomType: '0', qualityFlags: ['room_type_zero', 'duplicate_room_number_in_block'] }),
];
const sameFloorDuplicates = [
  room({ id: 'saraswati-1', roomNumber: 'SS-001', block: 'Saraswati', floor: '0', academicUnit: 'IER', roomType: 'HOD cabin' }),
  room({ id: 'saraswati-2', roomNumber: 'SS-001', block: 'Saraswati', floor: '0', academicUnit: 'IER', roomType: 'Faculty Cabin', remarks: 'shared with DOA, DBTLS', qualityFlags: ['capacity_missing', 'duplicate_room_number_in_block', 'duplicate_block_floor_room'] }),
];

function jsonRequest(url, body, forwardedFor = null) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const request = http.request(`${baseUrl}${url}`, {
      method: data ? 'POST' : 'GET',
      headers: data ? {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        ...(forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {}),
      } : {},
    }, (response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, body: JSON.parse(text) }));
    });
    request.on('error', reject);
    if (data) request.write(data);
    request.end();
  });
}

before(async () => {
  process.env.NODE_ENV = 'development';
  process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY = 'true';
  process.env.GEMINI_API_KEY = 'test-key-only';
  pool.query = async (sql, values = []) => {
    databaseQueries += 1;
    if (sql.includes('SELECT id, source_block_name FROM campus_blocks')) {
      return { rows: [
        { id: 'mangalayatan-block:amravati', source_block_name: 'Amravati' },
        { id: 'mangalayatan-block:sabarmati', source_block_name: 'Sabarmati' },
        { id: 'mangalayatan-block:godawari', source_block_name: 'Godawari' },
      ] };
    }
    if (sql.includes('SELECT DISTINCT b.source_block_name AS block, r.floor')) {
      return { rows: [
        { block: 'Amravati', floor: '0' },
        { block: 'Amravati', floor: '1' },
      ] };
    }
    if (sql.includes('COUNT(r.id)::int AS "roomCount"')) {
      return { rows: [
        { id: 'mangalayatan-block:amravati', name: 'Amravati', buildingId: null, roomCount: 57 },
      ] };
    }
    if (sql.includes('COUNT(*)::int AS total')) return { rows: [{ total: 2 }] };
    if (sql.includes('SELECT DISTINCT floor')) return { rows: [{ floor: '0' }, { floor: '1' }] };
    if (sql.includes('SELECT 1 FROM rooms WHERE academic_unit')) return { rows: [] };
    if (sql.includes('FROM rooms r JOIN campus_blocks b')) {
      roomQuerySql = sql;
      if (values.some((value) => String(value).includes('remarks-only-needle'))) {
        return { rows: sql.includes('r.remarks') ? [room()] : [] };
      }
      if (sql.includes('LOWER(COALESCE(r.floor')) return { rows: [room({ floor: '1' })] };
      if (values.some((value) => Array.isArray(value) && value.includes('mangalayatan-block:godawari'))) {
        return { rows: [room({ id: 'godawari-lab', roomNumber: 'GD-005', block: 'Godawari', roomType: 'Lab' })] };
      }
      if (values.some((value) => String(value).includes('SB-201(C)'))) {
        return { rows: [room({ id: 'sabarmati-parenthetical', roomNumber: 'SB-201(C)', block: 'Sabarmati', floor: '2' })] };
      }
      if (values.some((value) => String(value).includes('SB-108'))) return { rows: duplicates };
      if (values.some((value) => String(value).includes('SS-001'))) return { rows: sameFloorDuplicates };
      if (values.some((value) => String(value).includes('AM-999'))) return { rows: [] };
      if (values.some((value) => String(value) === 'AM-001')) {
        return { rows: [includeInternalRoomFields
          ? room({ remarks: 'PRODUCTION-ONLY-ROOM-REMARK', sourceSheet: 'Private sheet', sourceRow: 42, sourceDate: '2026-01-01' })
          : room()] };
      }
      if (sql.includes("r.room_type ILIKE '%lab%'")) return { rows: [room()] };
      return { rows: [room()] };
    }
    if (sql.includes('FROM campus_blocks b LEFT JOIN rooms r')) {
      return { rows: [{ id: 'mangalayatan-block:amravati', name: 'Amravati', buildingId: null, roomCount: 57 }] };
    }
    return { rows: [] };
  };
  globalThis.fetch = async (_url, options) => {
    geminiRequests += 1;
    const body = JSON.parse(options.body);
    const latestQuestion = body.contents?.at(-1)?.parts?.map((part) => part.text || '').join(' ') || '';
    return new Response(JSON.stringify({
      candidates: [{ content: { role: 'model', parts: [{ text: /artificial intelligence/i.test(latestQuestion)
        ? 'Artificial intelligence is a way for computers to perform tasks that usually require human thinking.'
        : 'A database-backed answer.' }] }, finishReason: 'STOP' }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/chat', chatRouter);
  app.use('/api', infrastructureRouter);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  pool.query = originalQuery;
  globalThis.fetch = originalFetch;
  if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalGeminiKey;
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalDirectoryFlag === undefined) delete process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY;
  else process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY = originalDirectoryFlag;
  if (server) await new Promise((resolve) => server.close(resolve));
});

test('workbook import preview preserves all 349 numbered rows and quality flags', () => {
  assert.equal(importedSource.length, 349);
  assert.equal(new Set(importedSource.map((entry) => entry.id)).size, 349);
  assert.equal(importedSource.filter((entry) => entry.roomType === '0').length, 35);
  assert.equal(importedSource.filter((entry) => entry.floor === null).length, 1);
  assert.equal(importedSource.filter((entry) => entry.seatingCapacity === null).length, 12);
  assert.equal(importedSource.filter((entry) => entry.projectorLcd === null).length, 306);
  assert.equal(importedSource.filter((entry) => entry.remarks === null).length, 251);
  assert.equal(importedSource.filter((entry) => entry.sharingStatus === null).length, 305);
  assert.equal(importedSource.filter((entry) => entry.qualityFlags.includes('duplicate_block_floor_room')).length, 2);
});

test('block, floor and room APIs return matching data and preserve duplicate floors', async () => {
  const blocks = await jsonRequest('/api/blocks?search=Amra');
  assert.equal(blocks.status, 200);
  assert.equal(blocks.body.data[0].name, 'Amravati');

  const floors = await jsonRequest('/api/blocks/mangalayatan-block%3Aamravati/floors');
  assert.deepEqual(floors.body.data, ['0', '1']);

  const matches = await jsonRequest('/api/rooms?q=SB-108');
  assert.equal(matches.status, 200);
  assert.deepEqual(matches.body.data.map((item) => item.floor), ['1', '2']);
  assert.equal(matches.body.data[1].roomType, '0');
});

test('public room APIs omit internal fields and search does not match remarks', async () => {
  const list = await jsonRequest('/api/rooms?q=AM-001');
  assert.equal(list.status, 200);
  assert.doesNotMatch(roomQuerySql, /r\.remarks|source_sheet|source_row|source_date/i);
  for (const key of ['remarks', 'sourceSheet', 'sourceRow', 'sourceDate']) {
    assert.equal(Object.hasOwn(list.body.data[0], key), false);
  }

  const detail = await jsonRequest('/api/rooms/mangalayatan%3Aamravati%3Af0%3Aam-001');
  assert.equal(detail.status, 200);
  assert.doesNotMatch(roomQuerySql, /r\.remarks|source_sheet|source_row|source_date/i);
  for (const key of ['remarks', 'sourceSheet', 'sourceRow', 'sourceDate']) {
    assert.equal(Object.hasOwn(detail.body.data, key), false);
  }

  const remarksOnly = await jsonRequest('/api/rooms?q=remarks-only-needle');
  assert.equal(remarksOnly.status, 200);
  assert.deepEqual(remarksOnly.body.data, []);
});

test('exact room lookup is database-backed with or without buildingId; duplicate numbers return every match', async () => {
  const one = await jsonRequest('/api/chat', { message: 'Where is AM-001?' });
  assert.equal(one.status, 200);
  assert.equal(one.body.provider, 'database');
  assert.equal(one.body.rooms[0].roomNumber, 'AM-001');
  assert.match(one.body.answer, /Block: Amravati/);
  assert.equal(geminiRequests, 0);

  const withBuildingContext = await jsonRequest('/api/chat', {
    message: 'Where is AM-001?',
    buildingId: 'ganga-block',
  });
  assert.equal(withBuildingContext.status, 200);
  assert.equal(withBuildingContext.body.provider, 'database');
  assert.equal(withBuildingContext.body.rooms[0].roomNumber, 'AM-001');
  assert.equal(geminiRequests, 0);

  const two = await jsonRequest('/api/chat', { message: 'Which floor is SB-108 on?' });
  assert.equal(two.status, 200);
  assert.equal(two.body.provider, 'database');
  assert.match(two.body.answer, /Please choose by floor/);
  assert.deepEqual(two.body.rooms.map((item) => item.floor), ['1', '2']);
  assert.equal(geminiRequests, 0);

  const sameFloor = await jsonRequest('/api/chat', { message: 'Where is SS-001?' });
  assert.equal(sameFloor.body.rooms.length, 2);
  assert.match(sameFloor.body.answer, /room type/);
  assert.match(sameFloor.body.answer, /Faculty Cabin/);
  assert.doesNotMatch(sameFloor.body.answer, /shared with DOA|remarks|source sheet|source row|source date/i);
  assert.equal(Object.hasOwn(sameFloor.body.rooms[1], 'remarks'), false);
  assert.equal(geminiRequests, 0);
});

test('block and floor searches return deterministic PostgreSQL results', async () => {
  const blocks = await jsonRequest('/api/chat', { message: 'List blocks on campus.' });
  assert.equal(blocks.status, 200);
  assert.equal(blocks.body.provider, 'database');
  assert.equal(blocks.body.blocks[0].name, 'Amravati');
  assert.match(blocks.body.answer, /Amravati/);

  const floors = await jsonRequest('/api/chat', { message: 'Which floors are in Amravati?' });
  assert.equal(floors.status, 200);
  assert.equal(floors.body.provider, 'database');
  assert.deepEqual(floors.body.floors.map((entry) => entry.floor), ['0', '1']);
  assert.match(floors.body.answer, /Floors in Amravati: 0, 1/);

  const roomsOnFloor = await jsonRequest('/api/chat', { message: 'Find rooms on floor 1 in Amravati.' });
  assert.equal(roomsOnFloor.status, 200);
  assert.equal(roomsOnFloor.body.provider, 'database');
  assert.match(JSON.stringify(roomsOnFloor.body.rooms), /AM-001/);
  assert.equal(roomsOnFloor.body.rooms[0].floor, '1');
  assert.equal(geminiRequests, 0);
});

test('department, block and lab questions retrieve only matching room context; missing rooms stay unverified', async () => {
  const department = await jsonRequest('/api/rooms?q=MAMCRC');
  assert.equal(department.body.data[0].academicUnit, 'MAMCRC/MIPER');

  const labs = await jsonRequest('/api/chat', { message: 'Find labs in Godawari' });
  assert.equal(labs.status, 200);
  assert.equal(labs.body.rooms?.[0]?.block, 'Godawari', JSON.stringify(labs.body));
  assert.equal(labs.body.rooms?.[0]?.roomType, 'Lab', JSON.stringify(labs.body));

  const missing = await jsonRequest('/api/chat', { message: 'Where is AM-999?' });
  assert.equal(missing.status, 200);
  assert.equal(missing.body.provider, 'database');
  assert.equal(missing.body.verified, false);
  assert.deepEqual(missing.body.rooms, []);
  assert.equal(geminiRequests, 0);
});

test('general study questions still use Gemini', async () => {
  const before = geminiRequests;
  const response = await jsonRequest('/api/chat', { message: 'What is artificial intelligence?' });
  assert.equal(response.status, 200);
  assert.equal(response.body.provider, 'gemini');
  assert.equal(response.body.verified, false);
  assert.match(response.body.answer, /computers/i);

  const withBuildingContext = await jsonRequest('/api/chat', {
    message: 'What is artificial intelligence?',
    buildingId: 'ganga-block',
  });
  assert.equal(withBuildingContext.status, 200);
  assert.equal(withBuildingContext.body.provider, 'gemini');
  assert.equal(geminiRequests, before + 2);
});

test('room codes with source parentheses remain exact lookups', async () => {
  const result = await jsonRequest('/api/chat', { message: 'Which floor is SB-201(C) on?' });
  assert.equal(result.status, 200);
  assert.equal(result.body.provider, 'database');
  assert.equal(result.body.rooms[0].roomNumber, 'SB-201(C)');
});

test('room search remains available across environments while block browsing stays development only', async () => {
  process.env.NODE_ENV = 'production';
  delete process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY;
  includeInternalRoomFields = true;
  try {
    const result = await jsonRequest('/api/rooms?q=AM-001');
    assert.equal(result.status, 200);
    assert.equal(result.body.success, true);
    assert.equal(result.body.data[0].roomNumber, 'AM-001');
    const blocks = await jsonRequest('/api/blocks');
    assert.equal(blocks.status, 404);

    const chat = await jsonRequest('/api/chat', { message: 'Where is AM-001?' }, '198.51.100.10');
    assert.equal(chat.status, 200);
    assert.equal(chat.body.verified, true);
    assert.equal(chat.body.rooms[0].roomNumber, 'AM-001');
    assert.deepEqual(Object.keys(chat.body.rooms[0]).sort(), [
      'academicUnit', 'block', 'blockId', 'buildingId', 'floor', 'id', 'projectorLcd',
      'qualityFlags', 'roomNumber', 'roomType', 'seatingCapacity', 'sharingStatus',
    ]);
    assert.doesNotMatch(chat.body.answer, /PRODUCTION-ONLY-ROOM-REMARK|Private sheet|source row|source date/i);
    assert.doesNotMatch(JSON.stringify(chat.body), /PRODUCTION-ONLY-ROOM-REMARK|Private sheet|sourceSheet|sourceRow|sourceDate|"remarks"/i);

    const classrooms = await jsonRequest('/api/chat', { message: 'Find classrooms in Amravati' }, '198.51.100.11');
    assert.equal(classrooms.status, 200);
    assert.equal(classrooms.body.provider, 'database');
    assert.ok(classrooms.body.rooms.length > 0);

    const blockList = await jsonRequest('/api/chat', { message: 'List blocks on campus.' }, '198.51.100.12');
    assert.deepEqual(blockList.body.blocks, undefined);
    assert.match(blockList.body.answer, /restricted to local development/);
    const floorList = await jsonRequest('/api/chat', { message: 'Which floors are in Amravati?' }, '198.51.100.13');
    assert.deepEqual(floorList.body.floors, undefined);
    assert.match(floorList.body.answer, /restricted to local development/);
  } finally {
    includeInternalRoomFields = false;
    process.env.NODE_ENV = 'development';
    process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY = 'true';
  }
});

test('room chat stays available without the development flag while block and floor lists remain gated', async () => {
  const previous = process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY;
  delete process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY;
  const beforeQueries = databaseQueries;
  const beforeGemini = geminiRequests;
  const result = await jsonRequest('/api/chat', { message: 'Where is AM-001?' }, '198.51.100.20');
  assert.equal(result.status, 200);
  assert.equal(result.body.provider, 'database');
  assert.equal(result.body.verified, true);
  assert.equal(result.body.rooms[0].roomNumber, 'AM-001');
  assert.ok(databaseQueries > beforeQueries);
  assert.equal(geminiRequests, beforeGemini);

  const blocks = await jsonRequest('/api/chat', { message: 'List blocks on campus.' }, '198.51.100.21');
  assert.equal(blocks.body.verified, false);
  assert.deepEqual(blocks.body.blocks, undefined);
  assert.match(blocks.body.answer, /restricted to local development/);

  const floors = await jsonRequest('/api/chat', { message: 'Which floors are in Amravati?' }, '198.51.100.22');
  assert.equal(floors.body.verified, false);
  assert.deepEqual(floors.body.floors, undefined);
  assert.match(floors.body.answer, /restricted to local development/);
  const queriesAfterRoomLookup = databaseQueries;
  assert.equal(queriesAfterRoomLookup, beforeQueries + 2);
  assert.equal(geminiRequests, beforeGemini);
  if (previous === undefined) delete process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY;
  else process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY = previous;
});
