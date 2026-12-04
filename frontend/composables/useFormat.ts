export const formatDate = (d: string | Date) =>
  new Date(d).toLocaleString('es-CR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Costa_Rica' })
export const money = (n: number) => (n === 0 ? 'Gratis' : `₡${Number(n).toLocaleString('es-CR')}`)
export const errorMessage = (e: any) =>
  e?.details?.length ? e.details.map((d: any) => d.message).join(' · ') : e?.message || 'Ocurrió un error'
// <input type="datetime-local"> <-> ISO
export const toLocalInput = (iso: string) => {
  const d = new Date(iso)
  const off = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - off).toISOString().slice(0, 16)
}
