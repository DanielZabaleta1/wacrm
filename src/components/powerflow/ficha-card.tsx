"use client";

// Power Flow · ficha del contacto en el panel derecho de la bandeja.
// Muestra la memoria que la IA va llenando (pf_contact_memory) con los
// mismos campos que el CRM de leads, y deja cambiar el estado a mano
// (Vino, Inscrito...), que la IA ya no baja.

import { useCallback, useEffect, useState } from "react";
import { Brain } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PF_ESTADOS, type Ficha } from "@/lib/powerflow/types";
import { estadoColor, fechaCorta } from "@/lib/powerflow/format";

interface Row {
  ficha: Ficha;
  estado: string | null;
  updated_at: string;
}

export function FichaCard({ contactId }: { contactId: string }) {
  const { accountId } = useAuth();
  const [row, setRow] = useState<Row | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("pf_contact_memory")
      .select("ficha, estado, updated_at")
      .eq("contact_id", contactId)
      .maybeSingle();
    setRow((data as Row | null) ?? null);
  }, [contactId]);

  useEffect(() => {
    void load();
    // La IA actualiza la ficha unos segundos después de contestar.
    const id = setInterval(() => void load(), 15000);
    return () => clearInterval(id);
  }, [load]);

  async function cambiarEstado(estado: string) {
    if (!accountId) return;
    setSaving(true);
    const ficha = { ...(row?.ficha ?? {}), estado } as Ficha;
    const supabase = createClient();
    await supabase.from("pf_contact_memory").upsert(
      {
        contact_id: contactId,
        account_id: accountId,
        ficha,
        estado,
        cita_fecha: ficha.cita_fecha ?? null,
        proximo: ficha.proximo ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "contact_id" },
    );
    setSaving(false);
    void load();
  }

  const f = row?.ficha ?? {};
  const estado = row?.estado ?? f.estado ?? "Nuevo";

  const dato = (label: string, value?: string | number | null) =>
    value === undefined || value === null || value === "" ? null : (
      <div className="flex gap-2 text-xs">
        <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
        <span className="text-foreground">{value}</span>
      </div>
    );

  const cita =
    f.cita_fecha &&
    [fechaCorta(f.cita_fecha), f.cita_hora, f.cita_clase].filter(Boolean).join(" · ");

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          <Brain className="h-3 w-3" />
          Ficha
        </div>
        <select
          value={estado}
          disabled={saving}
          onChange={(e) => void cambiarEstado(e.target.value)}
          className="rounded-md border border-border px-2 py-1 text-xs font-medium"
          style={{ background: estadoColor(estado), color: "#fff" }}
          aria-label="Estado del contacto"
        >
          {PF_ESTADOS.map((s) => (
            <option key={s} value={s} style={{ color: "#000", background: "#fff" }}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {!row ? (
        <p className="mt-2 px-1 text-xs text-muted-foreground">
          La IA llena la ficha después de su primera respuesta.
        </p>
      ) : (
        <div className="mt-3 space-y-1.5 px-1">
          {dato("Cita", cita || null)}
          {dato("Próximo", f.proximo ? fechaCorta(f.proximo) : null)}
          {dato("Estilo", f.estilo)}
          {dato("Meta", f.meta)}
          {dato("Salud", f.salud)}
          {dato("Personas", f.personas && f.personas > 1 ? `${f.personas}${f.acompanante ? ` (con ${f.acompanante})` : ""}` : null)}
          {dato("Prefiere", f.preferencia)}
          {dato("Oferta", f.oferta)}
          {dato("La frena", f.objecion)}
          {(f.ya_dijimos || f.nos_dijo || f.falta) && (
            <div className="mt-2 space-y-1 rounded-lg bg-muted p-2 text-xs">
              {f.ya_dijimos && <p><b>Ya le dijimos:</b> {f.ya_dijimos}</p>}
              {f.nos_dijo && <p><b>Nos dijo:</b> {f.nos_dijo}</p>}
              {f.falta && <p><b>Falta:</b> {f.falta}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
