<script setup lang="ts">
definePageMeta({ middleware: 'admin' })
const api = useApi()
const items = ref<any[]>([]); const meta = ref<any>(null); const page = ref(1); const status = ref(''); const q = ref(''); const error = ref('')
async function load() {
  try { const r = await api.get('/admin/events', { page: page.value, limit: 10, status: status.value, q: q.value }); items.value = r.data; meta.value = r.meta }
  catch (e: any) { error.value = errorMessage(e) }
}
function go(p: number) { page.value = p; load() }
onMounted(load)
</script>

<template>
  <div>
    <h1>Todos los eventos</h1>
    <div v-if="error" class="alert error">{{ error }}</div>
    <form class="filters" @submit.prevent="page = 1; load()">
      <input v-model="q" placeholder="Buscar por nombre" />
      <select v-model="status"><option value="">Todos los estados</option><option value="draft">Borrador</option><option value="published">Publicado</option><option value="cancelled">Cancelado</option></select>
      <button class="btn">Filtrar</button>
    </form>
    <p v-if="!items.length" class="muted">No hay eventos con esos filtros.</p>
    <div v-else class="card table-wrap"><table>
      <thead><tr><th>Evento</th><th>Organizador</th><th>Fecha</th><th>Estado</th><th>Cupos</th><th>Calificación</th></tr></thead>
      <tbody><tr v-for="e in items" :key="e.id">
        <td><NuxtLink :to="`/events/${e.id}`">{{ e.name }}</NuxtLink></td><td>{{ e.organizer?.name }}</td><td>{{ formatDate(e.date) }}</td>
        <td><span :class="['badge', e.status]">{{ e.status }}</span></td><td>{{ e.availableSpots }}/{{ e.capacity }}</td>
        <td>{{ e.ratingCount ? `${e.ratingAvg} (${e.ratingCount})` : '—' }}</td>
      </tr></tbody>
    </table></div>
    <Pager :meta="meta" @change="go" />
  </div>
</template>
