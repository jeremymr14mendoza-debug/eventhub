<script setup lang="ts">
definePageMeta({ middleware: 'organizer' })
const api = useApi()
const items = ref<any[]>([]); const meta = ref<any>(null); const page = ref(1); const status = ref('')
const error = ref(''); const info = ref('')
async function load() {
  try { const r = await api.get('/events/mine', { page: page.value, limit: 10, status: status.value }); items.value = r.data; meta.value = r.meta }
  catch (e: any) { error.value = errorMessage(e) }
}
async function act(e: any, action: 'publish' | 'cancel') {
  if (action === 'cancel' && !confirm('Se cancelarán todas las reservaciones y se notificará a los asistentes. ¿Continuar?')) return
  error.value = ''; info.value = ''
  try { await api.post(`/events/${e.id}/${action}`); info.value = action === 'publish' ? 'Evento publicado.' : 'Evento cancelado.'; load() }
  catch (err: any) { error.value = errorMessage(err) }
}
function go(p: number) { page.value = p; load() }
onMounted(load)
</script>

<template>
  <div>
    <div class="row between"><h1>Mis eventos</h1><NuxtLink to="/organizer/events/new" class="btn">+ Nuevo evento</NuxtLink></div>
    <div v-if="error" class="alert error">{{ error }}</div><div v-if="info" class="alert success">{{ info }}</div>
    <select v-model="status" style="width: 200px; margin-bottom: 1rem" @change="page = 1; load()">
      <option value="">Todos los estados</option><option value="draft">Borrador</option><option value="published">Publicado</option><option value="cancelled">Cancelado</option>
    </select>
    <p v-if="!items.length" class="muted">No hay eventos.</p>
    <div v-else class="card table-wrap"><table>
      <thead><tr><th>Evento</th><th>Fecha</th><th>Estado</th><th>Cupos</th><th></th></tr></thead>
      <tbody><tr v-for="e in items" :key="e.id">
        <td><NuxtLink :to="`/organizer/events/${e.id}/manage`">{{ e.name }}</NuxtLink></td><td>{{ formatDate(e.date) }}</td>
        <td><span :class="['badge', e.status]">{{ e.status }}</span></td><td>{{ e.availableSpots }}/{{ e.capacity }}</td>
        <td class="row">
          <NuxtLink v-if="e.status !== 'cancelled'" :to="`/organizer/events/${e.id}/edit`" class="btn secondary small">Editar</NuxtLink>
          <button v-if="e.status === 'draft'" class="btn small" @click="act(e, 'publish')">Publicar</button>
          <button v-if="e.status !== 'cancelled'" class="btn danger small" @click="act(e, 'cancel')">Cancelar</button>
        </td>
      </tr></tbody>
    </table></div>
    <Pager :meta="meta" @change="go" />
  </div>
</template>
