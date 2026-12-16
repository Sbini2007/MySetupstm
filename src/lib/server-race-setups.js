import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { clampValue, SETUP_SECTIONS } from "@/lib/setup-sections";
import { tracks } from "@/lib/data";

const SETUP_FIELDS = SETUP_SECTIONS.flatMap((section) => section.fields);
let schemaPromise;

function createRaceSetupError(message, status = 400, code = "RACE_SETUP_INVALID") {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function getEmailKey(email) {
  return String(email || "").trim().toLowerCase();
}

function getDatabase() {
  if (!process.env.DATABASE_URL) {
    throw createRaceSetupError("Archivio account non configurato.", 503, "RACE_SETUP_DATABASE_UNAVAILABLE");
  }
  return neon(process.env.DATABASE_URL);
}

async function ensureSchema(sql) {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS mysetups_race_setup_folders (
          id TEXT PRIMARY KEY,
          owner_email TEXT NOT NULL,
          name TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE UNIQUE INDEX IF NOT EXISTS mysetups_race_setup_folders_owner_name_idx
        ON mysetups_race_setup_folders (owner_email, LOWER(name))
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS mysetups_saved_race_setups (
          id TEXT PRIMARY KEY,
          folder_id TEXT NOT NULL REFERENCES mysetups_race_setup_folders(id) ON DELETE CASCADE,
          owner_email TEXT NOT NULL,
          title TEXT NOT NULL,
          track_slug TEXT NOT NULL,
          track_name TEXT NOT NULL,
          country TEXT NOT NULL,
          race_date DATE NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          setup_values JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS mysetups_saved_race_setups_owner_folder_date_idx
        ON mysetups_saved_race_setups (owner_email, folder_id, race_date DESC, created_at DESC)
      `;
    })();
  }

  try {
    await schemaPromise;
  } catch (error) {
    schemaPromise = null;
    throw error;
  }
}

async function getOwnedFolder(sql, email, folderId) {
  await ensureSchema(sql);
  const rows = await sql`
    SELECT id, owner_email, name, created_at
    FROM mysetups_race_setup_folders
    WHERE id = ${folderId} AND owner_email = ${getEmailKey(email)}
    LIMIT 1
  `;
  return rows[0] || null;
}

function mapFolder(row) {
  return {
    id: row.id,
    name: row.name,
    createdAt: new Date(row.created_at).toISOString(),
    setupCount: Number(row.setup_count || 0),
  };
}

function mapSavedSetup(row) {
  return {
    id: row.id,
    folderId: row.folder_id,
    title: row.title,
    trackSlug: row.track_slug,
    trackName: row.track_name,
    country: row.country,
    raceDate: new Date(row.race_date).toISOString().slice(0, 10),
    notes: row.notes,
    values: row.setup_values,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function listRaceSetupFolders(email) {
  const sql = getDatabase();
  await ensureSchema(sql);
  const rows = await sql`
    SELECT folders.id, folders.name, folders.created_at, COUNT(setups.id)::int AS setup_count
    FROM mysetups_race_setup_folders AS folders
    LEFT JOIN mysetups_saved_race_setups AS setups
      ON setups.folder_id = folders.id AND setups.owner_email = folders.owner_email
    WHERE folders.owner_email = ${getEmailKey(email)}
    GROUP BY folders.id
    ORDER BY folders.created_at DESC
  `;
  return rows.map(mapFolder);
}

export async function createRaceSetupFolder(email, name) {
  const cleanName = typeof name === "string" ? name.trim() : "";
  if (!cleanName || cleanName.length > 60) {
    throw createRaceSetupError("Il nome del campionato deve contenere da 1 a 60 caratteri.");
  }

  const sql = getDatabase();
  await ensureSchema(sql);
  try {
    const rows = await sql`
      INSERT INTO mysetups_race_setup_folders (id, owner_email, name)
      VALUES (${randomUUID()}, ${getEmailKey(email)}, ${cleanName})
      RETURNING id, name, created_at
    `;
    return mapFolder(rows[0]);
  } catch (error) {
    if (error?.code === "23505") {
      throw createRaceSetupError("Esiste già un campionato con questo nome.", 409, "RACE_SETUP_FOLDER_EXISTS");
    }
    throw error;
  }
}

export async function listSavedRaceSetups(email, folderId) {
  const sql = getDatabase();
  const folder = await getOwnedFolder(sql, email, folderId);
  if (!folder) throw createRaceSetupError("Campionato non trovato.", 404, "RACE_SETUP_FOLDER_NOT_FOUND");

  const rows = await sql`
    SELECT id, folder_id, title, track_slug, track_name, country, race_date, notes, setup_values, created_at
    FROM mysetups_saved_race_setups
    WHERE folder_id = ${folderId} AND owner_email = ${getEmailKey(email)}
    ORDER BY race_date DESC, created_at DESC
  `;
  return rows.map(mapSavedSetup);
}

function validateSavedSetup(input) {
  const track = tracks.find((entry) => entry.slug === input?.trackSlug);
  if (!track) throw createRaceSetupError("Seleziona un circuito valido.");

  const raceDate = typeof input?.raceDate === "string" ? input.raceDate : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raceDate) || Number.isNaN(Date.parse(`${raceDate}T00:00:00Z`))) {
    throw createRaceSetupError("Inserisci una data gara valida.");
  }

  const title = typeof input?.title === "string" ? input.title.trim() : "";
  const notes = typeof input?.notes === "string" ? input.notes.trim() : "";
  if (title.length > 80 || notes.length > 500) {
    throw createRaceSetupError("Titolo o note superano la lunghezza consentita.");
  }

  const values = {};
  for (const field of SETUP_FIELDS) {
    const value = input?.values?.[field.suffix];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw createRaceSetupError(`Inserisci un valore valido per ${field.label}.`);
    }
    if (value < field.min || value > field.max) {
      throw createRaceSetupError(`${field.label} deve essere tra ${field.min} e ${field.max}.`);
    }
    values[`race_${field.suffix}`] = clampValue(field.suffix, value);
  }

  return {
    title: title || `${track.circuit} · ${raceDate}`,
    track,
    raceDate,
    notes,
    values,
  };
}

export async function createSavedRaceSetup(email, folderId, input) {
  const sql = getDatabase();
  const folder = await getOwnedFolder(sql, email, folderId);
  if (!folder) throw createRaceSetupError("Campionato non trovato.", 404, "RACE_SETUP_FOLDER_NOT_FOUND");
  const setup = validateSavedSetup(input);
  const rows = await sql`
    INSERT INTO mysetups_saved_race_setups (
      id, folder_id, owner_email, title, track_slug, track_name, country, race_date, notes, setup_values
    )
    VALUES (
      ${randomUUID()}, ${folderId}, ${getEmailKey(email)}, ${setup.title}, ${setup.track.slug},
      ${setup.track.circuit}, ${setup.track.country}, ${setup.raceDate}, ${setup.notes},
      ${JSON.stringify(setup.values)}::jsonb
    )
    RETURNING id, folder_id, title, track_slug, track_name, country, race_date, notes, setup_values, created_at
  `;
  return mapSavedSetup(rows[0]);
}

export async function updateSavedRaceSetup(email, folderId, setupId, input) {
  const sql = getDatabase();
  const folder = await getOwnedFolder(sql, email, folderId);
  if (!folder) throw createRaceSetupError("Setup non trovato.", 404, "RACE_SETUP_NOT_FOUND");
  const setup = validateSavedSetup(input);
  const rows = await sql`
    UPDATE mysetups_saved_race_setups
    SET title = ${setup.title},
      track_slug = ${setup.track.slug},
      track_name = ${setup.track.circuit},
      country = ${setup.track.country},
      race_date = ${setup.raceDate},
      notes = ${setup.notes},
      setup_values = ${JSON.stringify(setup.values)}::jsonb
    WHERE id = ${setupId} AND folder_id = ${folderId} AND owner_email = ${getEmailKey(email)}
    RETURNING id, folder_id, title, track_slug, track_name, country, race_date, notes, setup_values, created_at
  `;
  if (!rows[0]) throw createRaceSetupError("Setup non trovato.", 404, "RACE_SETUP_NOT_FOUND");
  return mapSavedSetup(rows[0]);
}

export async function deleteSavedRaceSetup(email, folderId, setupId) {
  const sql = getDatabase();
  const rows = await sql`
    DELETE FROM mysetups_saved_race_setups
    WHERE id = ${setupId} AND folder_id = ${folderId} AND owner_email = ${getEmailKey(email)}
    RETURNING id
  `;
  if (!rows[0]) throw createRaceSetupError("Setup gara non trovato.", 404, "RACE_SETUP_NOT_FOUND");
}

export async function deleteRaceSetupFolder(email, folderId) {
  const sql = getDatabase();
  const rows = await sql`
    DELETE FROM mysetups_race_setup_folders
    WHERE id = ${folderId} AND owner_email = ${getEmailKey(email)}
    RETURNING id
  `;
  if (!rows[0]) throw createRaceSetupError("Campionato non trovato.", 404, "RACE_SETUP_FOLDER_NOT_FOUND");
}