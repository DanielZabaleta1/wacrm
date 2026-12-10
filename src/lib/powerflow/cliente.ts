// Power Flow · datos del cliente de esta instancia de wacrm.
// Una instancia = un cliente. Para otro cliente, cambiar solo esto.

export const CLIENTE = {
  nombre: 'On Move Training Center',
  coach: 'el coach Rafael',
  /** Día 1 del servicio de 90 días. */
  inicio: '2026-11-24',
  dias: 90,
  /** Meta acordada para los 90 días (mostrar tal cual). */
  meta: 'Más alumnos inscritos con anuncios de Meta',
  mapa: 'https://maps.app.goo.gl/HrhULSLtEZCwsxQr7',
}

/** Día X de 90 contando el día de inicio como día 1 (hora de Costa Rica). */
export function diaDelServicio(hoyIso: string): number {
  const [y1, m1, d1] = CLIENTE.inicio.split('-').map(Number)
  const [y2, m2, d2] = hoyIso.split('-').map(Number)
  const a = Date.UTC(y1, m1 - 1, d1)
  const b = Date.UTC(y2, m2 - 1, d2)
  return Math.floor((b - a) / 86400000) + 1
}
