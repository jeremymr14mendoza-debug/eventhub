<script setup lang="ts">
const api = useApi()
const filters = reactive({ q: '', category: '', location: '', dateFrom: '', dateTo: '', free: '', sort: 'date', page: 1 })
const events = ref<any[]>([])
const meta = ref<any>(null)
const categories = ref<any[]>([])
const loading = ref(false)
const error = ref('')

async function load() {
  loading.value = true; error.value = ''
  try {
    const query: any = { ...filters, limit: 9 }
    if (query.dateFrom) query.dateFrom = new Date(query.dateFrom).toISOString()
    if (query.dateTo) query.dateTo = new Date(`${query.dateTo}T23:59:59`).toISOString()
    const res = await api.get('/events', query)
    events.value = res.data; meta.value = res.meta
  } catch (e: any) { error.value = errorMessage(e) } finally { loading.value = false }
}
function search() { filters.page = 1; load() }
function go(p: number) { filters.page = p; load(); window.scrollTo({ top: 0, behavior: 'smooth' }) }

onMounted(async () => {
  categories.value = (await api.get('/categories')).data
  load()
})
</script>

<template>
  <div>
    <section class="hero">
      <h1>Descubre eventos increíbles</h1>
      <p style="margin: 0; opacity: .9">Reserva tu lugar y recibe tu entrada digital con código QR.</p>
    </section>

    <form class="filters" @submit.prevent="search">
      <input v-model="filters.q" placeholder="Buscar por nombre o descripción" />
      <select v-model="filters.category"><option value="">Todas las categorías</option><option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option></select>
      <input v-model="filters.location" placeholder="Ubicación" />
      <input v-model="filters.dateFrom" type="date" title="Desde" />
      <input v-model="filters.dateTo" type="date" title="Hasta" />
      <select v-model="filters.free"><option value="">Cualquier precio</option><option value="true">Solo gratis</option></select>
      <select v-model="filters.sort" @change="search">
        <option value="date">Más próximos</option><option value="-date">Más lejanos</option>
        <option value="price">Precio ↑</option><option value="-price">Precio ↓</option><option value="rating">Mejor calificados</option>
      </select>
      <button class="btn" type="submit">Buscar</button>
    </form>

    <div v-if="error" class="alert error">{{ error }}</div>
    <p v-if="loading" class="muted">Cargando…</p>
    <p v-else-if="!events.length" class="muted">No se encontraron eventos con esos filtros.</p>
    <div class="grid cols-3"><EventCard v-for="e in events" :key="e.id" :event="e" /></div>
    <Pager :meta="meta" @change="go" />
  </div>
</template>
