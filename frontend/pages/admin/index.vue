<script setup lang="ts">
definePageMeta({ middleware: 'admin' })
const api = useApi(); const s = ref<any>(null); const error = ref('')
onMounted(async () => { try { s.value = (await api.get('/stats/admin')).data } catch (e: any) { error.value = errorMessage(e) } })
const maxTop = computed(() => Math.max(1, ...(s.value?.topEvents.map((t: any) => t.tickets) || [1])))
</script>
<template>
  <div>
    <h1>Panel administrativo</h1>
    <div v-if="error" class="alert error">{{ error }}</div>
    <template v-if="s">
      <div class="grid cols-4">
        <div class="card stat"><div class="n">{{ s.totalUsers }}</div><div class="l">Usuarios</div></div>
        <div class="card stat"><div class="n">{{ s.usersByRole.organizer || 0 }}</div><div class="l">Organizadores</div></div>
        <div class="card stat"><div class="n">{{ s.totalEvents }}</div><div class="l">Eventos</div></div>
        <div class="card stat"><div class="n">{{ s.eventsByStatus.published || 0 }}</div><div class="l">Publicados</div></div>
        <div class="card stat"><div class="n">{{ s.reservations }}</div><div class="l">Reservaciones</div></div>
        <div class="card stat"><div class="n">{{ s.ticketsSold }}</div><div class="l">Entradas</div></div>
        <div class="card stat"><div class="n">{{ money(s.revenue) }}</div><div class="l">Ingresos</div></div>
        <div class="card stat"><div class="n">{{ s.cancelledReservations }}</div><div class="l">Canceladas</div></div>
      </div>
      <div class="card" style="margin-top: 1rem">
        <h2>Eventos con más entradas</h2>
        <p v-if="!s.topEvents.length" class="muted">Sin datos todavía.</p>
        <div v-for="t in s.topEvents" :key="t.id" class="bar-row"><span class="bar-label">{{ t.name }}</span><div class="bar"><i :style="{ width: (t.tickets / maxTop) * 100 + '%' }" /></div><span>{{ t.tickets }}</span></div>
      </div>
      <p class="muted" style="margin-top: 1rem">Consulte eventos, reservaciones y usuarios desde el menú, y modere comentarios en la sección Moderación.</p>
    </template>
  </div>
</template>
