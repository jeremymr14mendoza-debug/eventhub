<script setup lang="ts">
definePageMeta({ middleware: 'admin' })
const api = useApi()
const items = ref<any[]>([]); const meta = ref<any>(null); const page = ref(1); const hidden = ref(''); const error = ref('')
async function load() {
  try { const r = await api.get('/admin/comments', { page: page.value, limit: 15, hidden: hidden.value }); items.value = r.data; meta.value = r.meta }
  catch (e: any) { error.value = errorMessage(e) }
}
async function toggle(c: any) { error.value = ''; try { await api.patch(`/comments/${c.id}/moderate`, { hidden: !c.hidden }); load() } catch (e: any) { error.value = errorMessage(e) } }
async function remove(c: any) { if (!confirm('¿Eliminar este comentario definitivamente?')) return; try { await api.del(`/comments/${c.id}`); load() } catch (e: any) { error.value = errorMessage(e) } }
function go(p: number) { page.value = p; load() }
onMounted(load)
</script>

<template>
  <div>
    <h1>Moderación de comentarios</h1>
    <div v-if="error" class="alert error">{{ error }}</div>
    <select v-model="hidden" style="width: 220px; margin-bottom: 1rem" @change="page = 1; load()">
      <option value="">Todos</option><option value="false">Visibles</option><option value="true">Ocultos</option>
    </select>
    <p v-if="!items.length" class="muted">No hay comentarios.</p>
    <div v-for="c in items" :key="c.id" class="card" style="margin-bottom: .6rem" :style="c.hidden ? 'opacity:.6' : ''">
      <div class="row between">
        <b>{{ c.user?.name }} <span class="muted">({{ c.user?.email }})</span> <span class="stars">{{ '★'.repeat(c.rating) }}</span> <span v-if="c.hidden" class="badge cancelled">oculto</span></b>
        <span class="muted">{{ formatDate(c.createdAt) }}</span>
      </div>
      <p class="muted" style="margin: .2rem 0">En: <NuxtLink v-if="c.event" :to="`/events/${c.event.id}`">{{ c.event.name }}</NuxtLink></p>
      <p style="margin: .3rem 0">{{ c.text || '(sin texto)' }}</p>
      <div class="row"><button class="btn secondary small" @click="toggle(c)">{{ c.hidden ? 'Mostrar' : 'Ocultar' }}</button><button class="btn danger small" @click="remove(c)">Eliminar</button></div>
    </div>
    <Pager :meta="meta" @change="go" />
  </div>
</template>
