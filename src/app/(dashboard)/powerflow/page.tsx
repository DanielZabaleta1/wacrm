"use client";

// Power Flow · el tablero del día.
// Junta en una sola pantalla lo que antes vivía en el CRM de leads y en
// el hub del cliente: citas de hoy y mañana, seguimientos vencidos,
// el embudo, los chats nuevos por día y a quién cuidar en clase. Todo
// sale de las fichas que la IA llena (pf_contact_memory) y de las
// conversaciones de wacrm.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Copy, Loader2, MessageSquare } from "lucide-react";
import { toast } from "sonner";

import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PF_ESTADOS, type Ficha } from "@/lib/powerflow/types";
import { estadoColor, fechaCorta, hoyCR } from "@/lib/powerflow/format";
import { CLIENTE, diaDelServicio } from "@/lib/powerflow/cliente";

interface MemoriaRow {
  contact_id: string;
  ficha: Ficha;
  estado: string | null;
  cita_fecha: string | null;
  proximo: string | null;
  updated_at: string;
  contacts: { name: string | null; phone: string | null } | null;
}

interface ConvRow {
  id: string;
  contact_id: string;
  first_inbound_at: string | null;
  created_at: string;
}

const PENDIENTES = new Set(["Nuevo", "Contestado", "No vino"]);

function nombreDe(r: MemoriaRow): string {
  const n = r.ficha.nombre || r.contacts?.name || r.contacts?.phone || "Sin nombre";
  return n.trim();
}

function primerNombre(r: MemoriaRow): string {
  const n = nombreDe(r).split(/\s+/)[0] ?? "";
  return n.charAt(0).toLocaleUpperCase("es") + n.slice(1).toLocaleLowerCase("es");
}

function diaCR(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function fechaLarga(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

function recordatorio(r: MemoriaRow): string {
  const f = r.ficha;
  const cuando = f.cita_fecha ? fechaLarga(f.cita_fecha) : "";
  const clase = f.cita_clase ? ` en ${f.cita_clase}` : "";
  const hora = f.cita_hora ? ` a las ${f.cita_hora}` : "";
  return (
    `Hola ${primerNombre(r)}! Te recuerdo tu primera clase en On Move el ${cuando}${hora}${clase} con ${CLIENTE.coach} 💪 ` +
    `Traé ropa cómoda, botella de agua y un paño. Aquí la ubicación: ${CLIENTE.mapa} Te esperamos?`
  );
}

export default function PowerFlowPage() {
  const { accountId } = useAuth();
  const [rows, setRows] = useState<MemoriaRow[] | null>(null);
  const [convs, setConvs] = useState<ConvRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accountId) return;
    const supabase = createClient();
    const desde = new Date(Date.now() - 14 * 86400000).toISOString();
    const [memRes, convRes] = await Promise.all([
      supabase
        .from("pf_contact_memory")
        .select("contact_id, ficha, estado, cita_fecha, proximo, updated_at, contacts(name, phone)")
        .eq("account_id", accountId)
        .order("updated_at", { ascending: false })
        .limit(1000),
      supabase
        .from("conversations")
        .select("id, contact_id, first_inbound_at, created_at")
        .eq("account_id", accountId)
        .gte("created_at", desde)
        .limit(2000),
    ]);
    if (memRes.error) {
      setError(memRes.error.message);
      return;
    }
    setRows((memRes.data ?? []) as unknown as MemoriaRow[]);
    setConvs((convRes.data ?? []) as ConvRow[]);
  }, [accountId]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 30000);
    return () => clearInterval(id);
  }, [load]);

  const hoy = hoyCR();
  const manana = hoyCR(1);

  // Última conversación de cada contacto, para abrir el chat.
  const convDe = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of [...convs].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
      m.set(c.contact_id, c.id);
    }
    return m;
  }, [convs]);

  const datos = useMemo(() => {
    const r = rows ?? [];
    const citasHoy = r.filter((x) => x.cita_fecha === hoy && x.estado === "Agendó");
    const citasManana = r.filter((x) => x.cita_fecha === manana && x.estado === "Agendó");
    const vencidos = r
      .filter((x) => x.proximo && x.proximo <= hoy && PENDIENTES.has(x.estado ?? ""))
      .sort((a, b) => (a.proximo ?? "").localeCompare(b.proximo ?? ""));
    const porEstado = new Map<string, number>();
    for (const x of r) porEstado.set(x.estado ?? "Nuevo", (porEstado.get(x.estado ?? "Nuevo") ?? 0) + 1);
    const cuidar = r.filter(
      (x) => x.ficha.salud && ["Agendó", "Vino", "Inscrito"].includes(x.estado ?? ""),
    );
    // Chats nuevos por día, últimos 14 días.
    const dias: { dia: string; n: number }[] = [];
    for (let i = 13; i >= 0; i--) dias.push({ dia: hoyCR(-i), n: 0 });
    for (const c of convs) {
      const d = diaCR(c.first_inbound_at ?? c.created_at);
      const slot = dias.find((x) => x.dia === d);
      if (slot) slot.n++;
    }
    const total = r.length;
    const agendaron = r.filter((x) => ["Agendó", "No vino", "Vino", "Inscrito"].includes(x.estado ?? "")).length;
    const vinieron = r.filter((x) => ["Vino", "Inscrito"].includes(x.estado ?? "")).length;
    const inscritos = porEstado.get("Inscrito") ?? 0;
    return { citasHoy, citasManana, vencidos, porEstado, cuidar, dias, total, agendaron, vinieron, inscritos };
  }, [rows, convs, hoy, manana]);

  if (error) {
    return <p className="p-6 text-sm text-destructive">No se pudo cargar: {error}</p>;
  }
  if (!rows) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const dia = diaDelServicio(hoy);
  const maxDia = Math.max(1, ...datos.dias.map((d) => d.n));
  const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");

  const abrir = (r: MemoriaRow) => {
    const c = convDe.get(r.contact_id);
    return c ? `/inbox?c=${c}` : "/inbox";
  };

  const fila = (r: MemoriaRow, detalle: React.ReactNode, accion?: React.ReactNode) => (
    <li key={r.contact_id} className="flex items-start justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{nombreDe(r)}</span>
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
            style={{ background: estadoColor(r.estado) }}
          >
            {r.estado ?? "Nuevo"}
          </span>
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">{detalle}</div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {accion}
        <Link
          href={abrir(r)}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
          aria-label={`Abrir chat de ${nombreDe(r)}`}
        >
          <MessageSquare className="h-4 w-4" />
        </Link>
      </div>
    </li>
  );

  const copiar = (texto: string) => {
    void navigator.clipboard.writeText(texto).then(() => toast.success("Mensaje copiado"));
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{CLIENTE.nombre}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Día {Math.max(1, Math.min(dia, CLIENTE.dias))} de {CLIENTE.dias} · {fechaLarga(hoy)}
        </p>
      </div>

      {/* Números del embudo */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Personas en la ficha", valor: String(datos.total), sub: "con conversación" },
          { label: "Agendaron", valor: String(datos.agendaron), sub: pct(datos.agendaron, datos.total) },
          { label: "Vinieron", valor: String(datos.vinieron), sub: pct(datos.vinieron, datos.agendaron) + " de los agendados" },
          { label: "Inscritos", valor: String(datos.inscritos), sub: pct(datos.inscritos, datos.vinieron) + " de los que vinieron" },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{k.label}</p>
            <p className="mt-1 text-2xl font-semibold text-foreground">{k.valor}</p>
            <p className="text-xs text-muted-foreground">{k.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold text-foreground">Citas de hoy</h2>
          {datos.citasHoy.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">Nadie agendado para hoy.</p>
          ) : (
            <ul className="mt-1 divide-y divide-border">
              {datos.citasHoy.map((r) =>
                fila(r, [r.ficha.cita_hora, r.ficha.cita_clase, r.ficha.salud && `Salud: ${r.ficha.salud}`].filter(Boolean).join(" · ")),
              )}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold text-foreground">Citas de mañana</h2>
          {datos.citasManana.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">Nadie agendado para mañana.</p>
          ) : (
            <ul className="mt-1 divide-y divide-border">
              {datos.citasManana.map((r) =>
                fila(
                  r,
                  [r.ficha.cita_hora, r.ficha.cita_clase].filter(Boolean).join(" · "),
                  <button
                    onClick={() => copiar(recordatorio(r))}
                    className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-primary hover:bg-muted"
                  >
                    <Copy className="h-3 w-3" /> Recordatorio
                  </button>,
                ),
              )}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">
          Seguimientos para hoy {datos.vencidos.length > 0 && `(${datos.vencidos.length})`}
        </h2>
        {datos.vencidos.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">Todo al día.</p>
        ) : (
          <ul className="mt-1 divide-y divide-border">
            {datos.vencidos.map((r) =>
              fila(
                r,
                <>
                  {r.proximo && r.proximo < hoy ? `Vencido desde ${fechaCorta(r.proximo)} · ` : ""}
                  {r.ficha.falta || r.ficha.nos_dijo || "Escribirle"}
                </>,
              ),
            )}
          </ul>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold text-foreground">Chats nuevos por día</h2>
          <div className="mt-3 flex h-28 items-end gap-1" role="img" aria-label="Chats nuevos en los últimos 14 días">
            {datos.dias.map((d) => (
              <div key={d.dia} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] text-muted-foreground">{d.n || ""}</span>
                <div
                  className="w-full rounded-t bg-primary"
                  style={{ height: `${(d.n / maxDia) * 80}px`, minHeight: d.n ? 3 : 1, opacity: d.n ? 1 : 0.2 }}
                  title={`${fechaCorta(d.dia)}: ${d.n}`}
                />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
            <span>{fechaCorta(datos.dias[0].dia)}</span>
            <span>hoy</span>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold text-foreground">Embudo</h2>
          <ul className="mt-2 space-y-1.5">
            {PF_ESTADOS.map((e) => {
              const n = datos.porEstado.get(e) ?? 0;
              return (
                <li key={e} className="flex items-center gap-2 text-xs">
                  <span className="w-24 text-muted-foreground">{e}</span>
                  <div className="h-2 flex-1 rounded bg-muted">
                    <div
                      className="h-2 rounded"
                      style={{ width: `${datos.total ? (n / datos.total) * 100 : 0}%`, background: estadoColor(e) }}
                    />
                  </div>
                  <span className="w-6 text-right text-foreground">{n}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {datos.cuidar.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold text-foreground">Para cuidar en clase</h2>
          <ul className="mt-1 divide-y divide-border">
            {datos.cuidar.map((r) => fila(r, r.ficha.salud))}
          </ul>
        </section>
      )}
    </div>
  );
}
