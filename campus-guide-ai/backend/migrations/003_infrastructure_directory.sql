-- Additive campus block and room directory sourced from the 2026-11-15 workbook.
-- Apply only to a local/test database until production access is explicitly approved.

CREATE TABLE IF NOT EXISTS campus_blocks (
  id TEXT PRIMARY KEY,
  source_block_name TEXT NOT NULL UNIQUE,
  building_id UUID REFERENCES buildings(id) ON DELETE SET NULL,
  source_file TEXT NOT NULL,
  source_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_campus_blocks_building_id
  ON campus_blocks(building_id);

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  block_id TEXT NOT NULL REFERENCES campus_blocks(id) ON DELETE RESTRICT,
  original_room_number TEXT NOT NULL,
  floor TEXT,
  academic_unit TEXT,
  room_type TEXT,
  projector_lcd TEXT,
  seating_capacity TEXT,
  remarks TEXT,
  sharing_status TEXT,
  source_sheet TEXT NOT NULL,
  source_row INTEGER NOT NULL CHECK (source_row > 0),
  source_date DATE NOT NULL,
  quality_flags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_sheet, source_row)
);

CREATE INDEX IF NOT EXISTS idx_rooms_block_floor
  ON rooms(block_id, floor);
CREATE INDEX IF NOT EXISTS idx_rooms_room_number
  ON rooms(LOWER(original_room_number));
CREATE INDEX IF NOT EXISTS idx_rooms_academic_unit
  ON rooms(LOWER(academic_unit));
CREATE INDEX IF NOT EXISTS idx_rooms_room_type
  ON rooms(LOWER(room_type));
