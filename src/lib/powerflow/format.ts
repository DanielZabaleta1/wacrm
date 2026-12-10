// Power Flow · ayudas de formato compartidas (cliente y servidor).

const COLORES: Record<string, string> = {
  Nuevo: '#64748B',
  Contestado: '#0EA5E9',
  'Agendó': '#3B82F6',
  'No vino': '#F97316',
  Vino: '#22C55E',
  Inscrito: '#A855F7',
  'No interesado': '#6B7280',
  Enero: '#F59E0B',
}

export function estadoColor(estado: string | null | undefined): string {
  return COLORES[estado ?? ''] ?? '#64748B'
}

/** "2026-12-12" → "sáb 12 dic" */
export function fechaCorta(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  const dt = new Date(Date.UTC(y, m - 1, d, 12))
  return new Intl.DateTimeFormat('es-CR', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dt)
}

/** Fecha de hoy en Costa Rica como "AAAA-MM-DD", sumando días si se pide. */
export function hoyCR(sumarDias = 0): string {
  const now = new Date(Date.now() + sumarDias * 86400000)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Costa_Rica',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}
