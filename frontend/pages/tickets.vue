<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const api = useApi()
const items = ref<any[]>([]); const meta = ref<any>(null); const page = ref(1)
const ticket = ref<any>(null); const error = ref(''); const info = ref(''); const loading = ref(false)

async function load() {
  loading.value = true
  try { const r = await api.get('/reservations/mine', { page: page.value, limit: 8 }); items.value = r.data; meta.value = r.meta }
  catch (e: any) { error.value = errorMessage(e) } finally { loading.value = false }
}
async function show(r: any) { error.value = ''; try { ticket.value = (await api.get(`/reservations/${r.id}/ticket`)).data } catch (e: any) { error.value = errorMessage(e) } }
async function cancel(r: any) {
  if (!confirm('¿Cancelar esta reservación?')) return
  error.value = ''; info.value = ''
  try { await api.post(`/reservations/${r.id}/cancel`); info.value = 'Reservación cancelada.'; ticket.value = null; load() }
  catch (e: any) { error.value = errorMessage(e) }
}
function go(p: number) { page.value = p; load() }
onMounted(load)
</script>

<template>
  <div>
    <h1>Mis entradas e historial</h1>
    <div v-if="error" class="alert error">{{ error }}</div>
    <div v-if="info" class="alert success">{{ info }}</div>

    <div v-if="ticket" class="card ticket" style="margin-bottom: 1rem">
      <img class="qr" :src="ticket.qr" alt="Código QR de la entrada" />
      <div style="flex: 1">
        <h2>{{ ticket.event.name }}</h2>
        <p class="muted">📅 {{ formatDate(ticket.event.date) }}<br />📍 {{ ticket.event.location }}</p>
        <p>Asistente: <b>{{ ticket.attendee.name }}</b> · Entradas: <b>{{ ticket.quantity }}</b></p>
        <p class="muted" style="word-break: break-all">Código: {{ ticket.ticketCode }}</p>
        <span v-if="ticket.used" class="badge cancelled">Ya utilizada</span>
        <button class="btn secondary small" @click="ticket = null">Cerrar</button>
      </div>
    </div>

    <p v-if="!loading && !items.length" class="muted">Aún no tiene reservaciones. <NuxtLink to="/">Explorar eventos</NuxtLink></p>
    <div class="card table-wrap" v-if="items.length">
      <table>
        <thead><tr><th>Evento</th><th>Fecha</th><th>Entradas</th><th>Total</th><th>Estado</th><th></th></tr></thead>
        <tbody>
          <tr v-for="r in items" :key="r.id">
            <td><NuxtLink :to="`/events/${r.event.id}`">{{ r.event.name }}</NuxtLink></td>
            <td>{{ formatDate(r.event.date) }}</td><td>{{ r.quantity }}</td><td>{{ money(r.totalPrice) }}</td>
            <td><span :class="['badge', r.status]">{{ r.status === 'confirmed' ? (r.usedAt ? 'usada' : 'confirmada') : 'cancelada' }}</span></td>
            <td class="row">
              <button v-if="r.status === 'confirmed'" class="btn small" @click="show(r)">Ver entrada</button>
              <button v-if="r.status === 'confirmed' && !r.usedAt" class="btn danger small" @click="cancel(r)">Cancelar</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <Pager :meta="meta" @change="go" />
  </div>
</template>
