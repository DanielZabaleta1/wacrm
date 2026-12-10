-- Power Flow: memoria por contacto ("ficha").
-- Una fila por contacto con lo que la IA (y el equipo) sabe de esa
-- persona: estado del embudo, cita, meta, salud, oferta, objeción y el
-- resumen "Ya le dijimos / Nos dijo / Falta". La IA la lee en cada
-- respuesta y la actualiza después de contestar. Las columnas sueltas
-- (estado, cita_fecha, proximo) existen para filtrar y ordenar en la
-- página Power Flow sin abrir el JSON.

CREATE TABLE IF NOT EXISTS pf_contact_memory (
  contact_id  UUID PRIMARY KEY REFERENCES contacts(id) ON DELETE CASCADE,
  account_id  UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ficha       JSONB NOT NULL DEFAULT '{}'::jsonb,
  estado      TEXT,
  cita_fecha  DATE,
  proximo     DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pf_contact_memory_account ON pf_contact_memory(account_id);
CREATE INDEX IF NOT EXISTS idx_pf_contact_memory_cita    ON pf_contact_memory(account_id, cita_fecha);
CREATE INDEX IF NOT EXISTS idx_pf_contact_memory_proximo ON pf_contact_memory(account_id, proximo);

ALTER TABLE pf_contact_memory ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pf_contact_memory_select ON pf_contact_memory;
DROP POLICY IF EXISTS pf_contact_memory_insert ON pf_contact_memory;
DROP POLICY IF EXISTS pf_contact_memory_update ON pf_contact_memory;
DROP POLICY IF EXISTS pf_contact_memory_delete ON pf_contact_memory;

CREATE POLICY pf_contact_memory_select ON pf_contact_memory
  FOR SELECT USING (is_account_member(account_id));
CREATE POLICY pf_contact_memory_insert ON pf_contact_memory
  FOR INSERT WITH CHECK (is_account_member(account_id, 'agent'));
CREATE POLICY pf_contact_memory_update ON pf_contact_memory
  FOR UPDATE USING (is_account_member(account_id, 'agent'));
CREATE POLICY pf_contact_memory_delete ON pf_contact_memory
  FOR DELETE USING (is_account_member(account_id, 'admin'));
