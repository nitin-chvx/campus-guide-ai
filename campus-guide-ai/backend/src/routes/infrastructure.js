import { Router } from 'express';
import process from 'node:process';
import { pool } from '../db.js';

const router = Router();
const MAX_QUERY_LENGTH = 100;
const MAX_PAGE_SIZE = 50;

function isDirectoryAvailable() {
  return process.env.NODE_ENV !== 'production' && process.env.ENABLE_DEVELOPMENT_ROOM_DIRECTORY === 'true';
}

function validateText(value, label, { required = false, max = MAX_QUERY_LENGTH } = {}) {
  if (value === undefined) return { value: undefined };
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    return { error: `${label} is invalid.` };
  }
  return { value: value.trim() };
}

function pagination(query) {
  const rawLimit = query.limit === undefined ? '20' : query.limit;
  const rawOffset = query.offset === undefined ? '0' : query.offset;
  if (!/^\d{1,3}$/.test(rawLimit) || !/^\d{1,7}$/.test(rawOffset)) return null;
  const limit = Number(rawLimit);
  const offset = Number(rawOffset);
  if (limit < 1 || limit > MAX_PAGE_SIZE || offset > 1_000_000) return null;
  return { limit, offset };
}

function escapedLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function roomSelect(where = '', order = 'b.source_block_name, r.floor NULLS LAST, r.original_room_number') {
  return `SELECT r.id, r.original_room_number AS "roomNumber", b.id AS "blockId",
                 b.source_block_name AS block, b.building_id AS "buildingId",
                 r.floor, r.academic_unit AS "academicUnit", r.room_type AS "roomType",
                 r.projector_lcd AS "projectorLcd", r.seating_capacity AS "seatingCapacity",
                 r.remarks, r.sharing_status AS "sharingStatus", r.quality_flags AS "qualityFlags",
                 r.source_sheet AS "sourceSheet", r.source_row AS "sourceRow", r.source_date AS "sourceDate"
          FROM rooms r JOIN campus_blocks b ON b.id = r.block_id
          ${where ? `WHERE ${where}` : ''}
          ORDER BY ${order}`;
}

function requireDevelopmentDirectory(_req, res, next) {
  if (!isDirectoryAvailable()) {
    return res.status(404).json({ success: false, message: 'Campus room directory is unavailable.' });
  }
  next();
}

// Development-only directory routes: the application has no student authentication yet.
router.get('/blocks', requireDevelopmentDirectory, async (req, res) => {
  const search = validateText(req.query.search, 'Search');
  const page = pagination(req.query);
  if (search.error || !page) {
    return res.status(400).json({ success: false, message: search.error || 'Pagination is invalid.' });
  }
  try {
    const values = [];
    let where = '';
    if (search.value) {
      values.push(`%${escapedLike(search.value)}%`);
      where = 'WHERE source_block_name ILIKE $1 ESCAPE \'\\\'';
    }
    values.push(page.limit, page.offset);
    const result = await pool.query(
      `SELECT b.id, b.source_block_name AS name, b.building_id AS "buildingId",
              COUNT(r.id)::int AS "roomCount"
       FROM campus_blocks b LEFT JOIN rooms r ON r.block_id = b.id
       ${where}
       GROUP BY b.id
       ORDER BY b.source_block_name
       LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (error) {
    console.error('GET /api/infrastructure/blocks:', error?.code || 'database error');
    return res.status(500).json({ success: false, message: 'Unable to load campus blocks.' });
  }
});

router.get('/blocks/:blockId/floors', requireDevelopmentDirectory, async (req, res) => {
  const blockId = validateText(req.params.blockId, 'Block ID', { required: true, max: 120 });
  if (blockId.error) return res.status(400).json({ success: false, message: blockId.error });
  try {
    const { rows } = await pool.query(
      `SELECT DISTINCT floor FROM rooms WHERE block_id = $1 ORDER BY floor NULLS LAST`,
      [blockId.value]
    );
    return res.json({ success: true, count: rows.length, data: rows.map((row) => row.floor) });
  } catch (error) {
    console.error('GET /api/infrastructure/blocks/:blockId/floors:', error?.code || 'database error');
    return res.status(500).json({ success: false, message: 'Unable to load block floors.' });
  }
});

router.get('/blocks/:blockId/floors/:floor/rooms', requireDevelopmentDirectory, async (req, res) => {
  const blockId = validateText(req.params.blockId, 'Block ID', { required: true, max: 120 });
  const floor = validateText(req.params.floor, 'Floor', { required: true, max: 32 });
  const page = pagination(req.query);
  if (blockId.error || floor.error || !page) {
    return res.status(400).json({ success: false, message: blockId.error || floor.error || 'Pagination is invalid.' });
  }
  try {
    const { rows } = await pool.query(
      `${roomSelect('b.id = $1 AND r.floor = $2')} LIMIT $3 OFFSET $4`,
      [blockId.value, floor.value, page.limit, page.offset]
    );
    return res.json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    console.error('GET /api/infrastructure/blocks/:blockId/floors/:floor/rooms:', error?.code || 'database error');
    return res.status(500).json({ success: false, message: 'Unable to load rooms on this floor.' });
  }
});

router.get('/rooms', async (req, res) => {
  const query = validateText(req.query.q, 'Search');
  const block = validateText(req.query.block, 'Block', { max: 120 });
  const floor = validateText(req.query.floor, 'Floor', { max: 32 });
  const academicUnit = validateText(req.query.academicUnit, 'Academic unit');
  const roomType = validateText(req.query.roomType, 'Room type');
  const page = pagination(req.query);
  const invalid = [query, block, floor, academicUnit, roomType].find((entry) => entry.error);
  if (invalid || !page) {
    return res.status(400).json({ success: false, message: invalid?.error || 'Pagination is invalid.' });
  }

  const values = [];
  const conditions = [];
  const add = (value) => { values.push(value); return `$${values.length}`; };
  if (query.value) {
    const pattern = `%${escapedLike(query.value)}%`;
    const p = add(pattern);
    conditions.push(`(r.original_room_number ILIKE ${p} ESCAPE '\\' OR b.source_block_name ILIKE ${p} ESCAPE '\\' OR CAST(r.floor AS text) ILIKE ${p} ESCAPE '\\' OR COALESCE(r.academic_unit, '') ILIKE ${p} ESCAPE '\\' OR COALESCE(r.room_type, '') ILIKE ${p} ESCAPE '\\' OR COALESCE(r.projector_lcd, '') ILIKE ${p} ESCAPE '\\' OR COALESCE(r.remarks, '') ILIKE ${p} ESCAPE '\\' OR COALESCE(r.sharing_status, '') ILIKE ${p} ESCAPE '\\' OR COALESCE(CAST(r.seating_capacity AS text), '') ILIKE ${p} ESCAPE '\\')`);
  }
  if (block.value) conditions.push(`b.source_block_name ILIKE ${add(`%${escapedLike(block.value)}%`)} ESCAPE '\\'`);
  if (floor.value !== undefined) conditions.push(`r.floor = ${add(floor.value)}`);
  if (academicUnit.value) conditions.push(`COALESCE(r.academic_unit, '') ILIKE ${add(`%${escapedLike(academicUnit.value)}%`)} ESCAPE '\\'`);
  if (roomType.value) conditions.push(`COALESCE(r.room_type, '') ILIKE ${add(`%${escapedLike(roomType.value)}%`)} ESCAPE '\\'`);
  const where = conditions.join(' AND ');
  const countValues = [...values];
  values.push(page.limit, page.offset);
  try {
    const countQuery = `SELECT COUNT(*)::int AS total FROM rooms r JOIN campus_blocks b ON b.id = r.block_id ${where ? `WHERE ${where}` : ''}`;
    const [result, count] = await Promise.all([
      pool.query(`${roomSelect(where)} LIMIT $${values.length - 1} OFFSET $${values.length}`, values),
      pool.query(countQuery, countValues),
    ]);
    return res.json({ success: true, count: result.rowCount, total: count.rows[0].total, data: result.rows });
  } catch (error) {
    console.error('GET /api/infrastructure/rooms:', error?.code || 'database error');
    return res.status(500).json({ success: false, message: 'Unable to search campus rooms.' });
  }
});

router.get('/rooms/:roomId', async (req, res) => {
  const roomId = validateText(req.params.roomId, 'Room ID', { required: true, max: 180 });
  if (roomId.error) return res.status(400).json({ success: false, message: roomId.error });
  try {
    const { rows } = await pool.query(`${roomSelect('r.id = $1')}`, [roomId.value]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Room information is unavailable.' });
    return res.json({ success: true, data: rows[0] });
  } catch (error) {
    console.error('GET /api/infrastructure/rooms/:roomId:', error?.code || 'database error');
    return res.status(500).json({ success: false, message: 'Unable to load room details.' });
  }
});

export default router;
