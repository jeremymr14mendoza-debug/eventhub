<script setup lang="ts">
definePageMeta({ middleware: 'admin' })
const api = useApi()
const items = ref<any[]>([]); const meta = ref<any>(null); const page = ref(1); const status = ref(''); const error = ref('')
async function load() {
  try { const r = await api.get('/admin/reservations', { page: page.value, limit: 15, status: status.value }); items.value = r.data; meta.value = r.meta }
  catch (e: any) { error.value = errorMessage(e) }
}
function go(p: number) { page.value = p; load() }
onMounted(load)
</script>

<template>
  <div>
    <h1>Todas las reservaciones</h1>
    <div v-if="error" class="alert error">{{ error }}</div>
    <select v-model="status" style="width: 220px; margin-bottom: 1rem" @change="page = 1; load()">
      <option value="">Todos los estados</option><option value="confirmed">Confirmadas</option><option value="cancelled">Canceladas</option>
    </select>
    <p v-if="!items.length" class="muted">No hay reservaciones.</p>
    <div v-else class="card table-wrap"><table>
      <thead><tr><th>Fecha</th><th>Asistente</th><th>Evento</th><th>Entradas</th><th>Total</th><th>Estado</th><th>Ingresó</th></tr></thead>
      <tbody><tr v-for="r in items" :key="r.id">
        <td>{{ formatDate(r.createdAt) }}</td><td>{{ r.user.name }}<br /><span class="muted">{{ r.user.email }}</span></td>
        <td><NuxtLink :to="`/events/${r.event.id}`">{{ r.event.name }}</NuxtLink></td><td>{{ r.quantity }}</td><td>{{ money(r.totalPrice) }}</td>
        <td><span :class="['badge', r.status]">{{ r.status }}</span></td><td>{{ r.usedAt ? 'Sí' : '—' }}</td>
      </tr></tbody>
    </table></div>
    <Pager :meta="meta" @change="go" />
  </div>
</template>
