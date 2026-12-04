<script setup lang="ts">
definePageMeta({ middleware: 'organizer' })
const api = useApi(); const { user } = useAuth()
const s = ref<any>(null); const error = ref('')
onMounted(async () => {
  if (user.value?.role !== 'organizer') { error.value = 'El dashboard de estadísticas es para organizadores. Use el panel de administración.'; return }
  try { s.value = (await api.get('/stats/organizer')).data } catch (e: any) { error.value = errorMessage(e) }
})
const maxDay = computed(() => Math.max(1, ...(s.value?.reservationsPerDay.map((d: any) => d.tickets) || [1])))
</script>

<template>
  <div>
    <h1>Dashboard del organizador</h1>
    <div v-if="error" class="alert error">{{ error }}</div>
    <template v-if="s">
      <div class="grid cols-4">
        <div class="card stat"><div class="n">{{ s.eventsCreated }}</div><div class="l">Eventos creados</div></div>
        <div class="card stat"><div class="n">{{ s.activeEvents }}</div><div class="l">Eventos activos</div></div>
        <div class="card stat"><div class="n">{{ s.reservations }}</div><div class="l">Reservaciones</div></div>
        <div class="card stat"><div class="n">{{ s.ticketsSold }}</div><div class="l">Entradas vendidas</div></div>
        <div class="card stat"><div class="n">{{ s.availableSpots }}</div><div class="l">Espacios disponibles</div></div>
        <div class="card stat"><div class="n">{{ s.occupancyPercent }}%</div><div class="l">Ocupación</div></div>
        <div class="card stat"><div class="n">{{ money(s.revenue) }}</div><div class="l">Ingresos</div></div>
        <div class="card stat"><div class="n">{{ s.cancelledReservations }}</div><div class="l">Cancelaciones</div></div>
      </div>
      <div class="grid" style="grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); margin-top: 1rem">
        <div class="card">
          <h2>Entradas por día (30 días)</h2>
          <p v-if="!s.reservationsPerDay.length" class="muted">Sin reservaciones recientes.</p>
          <div class="spark"><i v-for="d in s.reservationsPerDay" :key="d.date" :title="`${d.date}: ${d.tickets}`" :style="{ height: (d.tickets / maxDay) * 100 + '%' }" /></div>
        </div>
        <div class="card">
          <h2>Ocupación por evento</h2>
          <div v-for="e in s.occupancyPerEvent" :key="e.id" class="bar-row">
            <span class="bar-label">{{ e.name }}</span><div class="bar"><i :style="{ width: e.occupancyPercent + '%' }" /></div><span>{{ e.occupancyPercent }}%</span>
          </div>
        </div>
      </div>
      <div class="card" style="margin-top: 1rem">
        <h2>Próximos eventos</h2>
        <p v-if="!s.upcomingEvents.length" class="muted">No tiene eventos próximos publicados.</p>
        <div class="table-wrap" v-else><table>
          <thead><tr><th>Evento</th><th>Fecha</th><th>Lugar</th><th>Disponibles</th><th>Ocupación</th></tr></thead>
          <tbody><tr v-for="e in s.upcomingEvents" :key="e.id"><td><NuxtLink :to="`/organizer/events/${e.id}/manage`">{{ e.name }}</NuxtLink></td><td>{{ formatDate(e.date) }}</td><td>{{ e.location }}</td><td>{{ e.availableSpots }}</td><td>{{ e.occupancyPercent }}%</td></tr></tbody>
        </table></div>
      </div>
    </template>
  </div>
</template>
