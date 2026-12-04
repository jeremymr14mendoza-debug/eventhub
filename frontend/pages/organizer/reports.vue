<script setup lang="ts">
definePageMeta({ middleware: 'organizer' })
const api = useApi(); const items = ref<any[]>([]); const meta = ref<any>(null); const page = ref(1); const error = ref('')
async function load() { try { const r = await api.get('/reports', { page: page.value, limit: 10 }); items.value = r.data; meta.value = r.meta } catch (e: any) { error.value = errorMessage(e) } }
function go(p: number) { page.value = p; load() }
onMounted(load)
</script>
<template>
  <div>
    <h1>Mis reportes</h1>
    <p class="muted">Incluye los reportes manuales y el reporte diario automático (11:00 PM) generado por el cron.</p>
    <div v-if="error" class="alert error">{{ error }}</div>
    <p v-if="!items.length" class="muted">Aún no hay reportes.</p>
    <div v-else class="card table-wrap"><table>
      <thead><tr><th>Archivo</th><th>Formato</th><th>Origen</th><th>Tamaño</th><th>Fecha</th><th></th></tr></thead>
      <tbody><tr v-for="r in items" :key="r.id"><td>{{ r.filename }}</td><td>{{ r.format.toUpperCase() }}</td>
        <td><span class="badge">{{ r.source === 'cron' ? 'automático' : 'manual' }}</span></td><td>{{ Math.round((r.size || 0) / 1024 * 10) / 10 }} KB</td><td>{{ formatDate(r.createdAt) }}</td>
        <td><a v-if="r.downloadUrl" :href="r.downloadUrl" target="_blank" rel="noopener" class="btn small">Descargar</a></td></tr></tbody>
    </table></div>
    <Pager :meta="meta" @change="go" />
  </div>
</template>
