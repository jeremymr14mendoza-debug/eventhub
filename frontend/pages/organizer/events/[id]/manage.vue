<script setup lang="ts">
definePageMeta({ middleware: 'organizer' })
const route = useRoute(); const api = useApi(); const id = route.params.id as string
const event = ref<any>(null); const items = ref<any[]>([]); const meta = ref<any>(null); const page = ref(1)
const error = ref(''); const info = ref(''); const generating = ref(''); const lastReport = ref<any>(null)

async function load() {
  try {
    event.value = (await api.get(`/events/${id}`)).data
    const r = await api.get(`/events/${id}/reservations`, { page: page.value, limit: 15 }); items.value = r.data; meta.value = r.meta
  } catch (e: any) { error.value = errorMessage(e) }
}
// Llama al backend, que invoca la Lambda serverless (genera el archivo y lo guarda en S3).
async function report(format: 'csv' | 'pdf') {
  error.value = ''; generating.value = format; lastReport.value = null
  try { lastReport.value = (await api.post(`/events/${id}/reports`, { format })).data; info.value = 'Reporte generado.' }
  catch (e: any) { error.value = errorMessage(e) } finally { generating.value = '' }
}
function go(p: number) { page.value = p; load() }
onMounted(load)
</script>

<template>
  <div>
    <NuxtLink to="/organizer/events">← Mis eventos</NuxtLink>
    <div v-if="error" class="alert error" style="margin-top: 1rem">{{ error }}</div>
    <template v-if="event">
      <h1 style="margin-top: .5rem">{{ event.name }} <span :class="['badge', event.status]">{{ event.status }}</span></h1>
      <p class="muted">📅 {{ formatDate(event.date) }} · 📍 {{ event.location }} · Cupos {{ event.availableSpots }}/{{ event.capacity }}</p>
      <div class="row" style="margin: 1rem 0">
        <button class="btn" :disabled="!!generating" @click="report('csv')">{{ generating === 'csv' ? 'Generando…' : '⬇ Reporte CSV' }}</button>
        <button class="btn secondary" :disabled="!!generating" @click="report('pdf')">{{ generating === 'pdf' ? 'Generando…' : '⬇ Reporte PDF' }}</button>
      </div>
      <div v-if="lastReport" class="alert success">Reporte listo: <a :href="lastReport.downloadUrl" target="_blank" rel="noopener">{{ lastReport.filename }}</a> (enlace temporal, 1 hora)</div>

      <h2>Reservaciones</h2>
      <p v-if="!items.length" class="muted">Sin reservaciones todavía.</p>
      <div v-else class="card table-wrap"><table>
        <thead><tr><th>Asistente</th><th>Correo</th><th>Entradas</th><th>Total</th><th>Estado</th><th>Ingresó</th></tr></thead>
        <tbody><tr v-for="r in items" :key="r.id"><td>{{ r.user.name }}</td><td>{{ r.user.email }}</td><td>{{ r.quantity }}</td><td>{{ money(r.totalPrice) }}</td>
          <td><span :class="['badge', r.status]">{{ r.status }}</span></td><td>{{ r.usedAt ? formatDate(r.usedAt) : '—' }}</td></tr></tbody>
      </table></div>
      <Pager :meta="meta" @change="go" />
    </template>
  </div>
</template>
