import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = path.join(root, 'data', 'infrastructure-2026-11-15.json');
const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
const slug = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function importInfrastructure() {
  if (process.env.NODE_ENV === 'production' || process.env.ENABLE_LOCAL_INFRASTRUCTURE_IMPORT !== 'true') {
    throw new Error('Local infrastructure import opt-in is required.');
  }
  if (!process.env.DATABASE_URL) throw new Error('A local/test database connection is required.');
  const databaseHost = new URL(process.env.DATABASE_URL).hostname.toLowerCase();
  if (databaseHost.endsWith('.neon.tech')) {
    throw new Error('The importer refuses Neon database targets.');
  }

  const records = JSON.parse(await fs.readFile(sourcePath, 'utf8'));
  if (!Array.isArray(records) || records.length !== 349) {
    throw new Error('The bundled infrastructure source file is incomplete.');
  }
  if (new Set(records.map((record) => record.id)).size !== records.length) {
    throw new Error('The bundled infrastructure source has duplicate room identifiers.');
  }

  const { rows: buildings } = await pool.query(
    'SELECT id, name FROM buildings WHERE is_verified = TRUE AND is_hidden = FALSE'
  );
  const matches = new Map();
  for (const building of buildings) {
    const key = normalize(building.name);
    if (!matches.has(key)) matches.set(key, []);
    matches.get(key).push(building.id);
  }

  const blockNames = [...new Set(records.map((record) => record.block))];
  const client = await pool.connect();
  let imported = 0;
  try {
    await client.query('BEGIN');
    for (const blockName of blockNames) {
      const base = normalize(blockName);
      const candidateIds = new Set([
        ...(matches.get(base) || []),
        ...(matches.get(`${base}block`) || []),
      ]);
      const buildingId = candidateIds.size === 1 ? [...candidateIds][0] : null;
      await client.query(
        `INSERT INTO campus_blocks (id, source_block_name, building_id, source_file, source_date)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO UPDATE
         SET building_id = COALESCE(campus_blocks.building_id, EXCLUDED.building_id)`,
        [`mangalayatan-block:${slug(blockName)}`, blockName, buildingId, 'Updated Infra_15-11-2026.xlsx', '2026-11-15']
      );
    }

    const columns = [
      'id', 'block_id', 'original_room_number', 'floor', 'academic_unit', 'room_type',
      'projector_lcd', 'seating_capacity', 'remarks', 'sharing_status',
      'source_sheet', 'source_row', 'source_date', 'quality_flags',
    ];
    for (let start = 0; start < records.length; start += 75) {
      const batch = records.slice(start, start + 75);
      const values = [];
      const tuples = batch.map((room) => {
        const row = [
          room.id,
          `mangalayatan-block:${slug(room.block)}`,
          room.roomNumber,
          room.floor,
          room.academicUnit,
          room.roomType,
          room.projectorLcd,
          room.seatingCapacity,
          room.remarks,
          room.sharingStatus,
          room.sourceSheet,
          room.sourceRow,
          room.sourceDate,
          room.qualityFlags,
        ];
        const offset = values.length;
        values.push(...row);
        return `(${row.map((_, index) => `$${offset + index + 1}`).join(',')})`;
      });
      const result = await client.query(
        `INSERT INTO rooms (${columns.join(', ')}) VALUES ${tuples.join(',')}
         ON CONFLICT DO NOTHING`,
        values
      );
      imported += result.rowCount;
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  console.log(`Infrastructure import inserted ${imported} of ${records.length} source rows across ${blockNames.length} blocks.`);
}

try {
  await importInfrastructure();
} catch (error) {
  console.error('Infrastructure import failed:', {
    message: error?.message,
    code: error?.code,
    detail: error?.detail,
    constraint: error?.constraint,
    table: error?.table,
  });
  process.exitCode = 1;
} finally {
  await pool.end();
}
