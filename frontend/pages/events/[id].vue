<script setup lang="ts">
const route = useRoute(); const api = useApi(); const { user } = useAuth()
const id = route.params.id as string
const event = ref<any>(null); const comments = ref<any[]>([]); const cMeta = ref<any>(null); const cPage = ref(1)
const quantity = ref(1); const error = ref(''); const info = ref(''); const busy = ref(false)
const editingId = ref(''); const edit = reactive({ rating: 5, text: '' })
const review = reactive({ rating: 5, text: '' }); const reviewMsg = ref(''); const reviewErr = ref('')

async function loadEvent() {
  try { event.value = (await api.get(`/events/${id}`)).data } catch (e: any) { error.value = errorMessage(e) }
}
async function loadComments() {
  const r = await api.get(`/events/${id}/comments`, { page: cPage.value, limit: 5 })
  comments.value = r.data; cMeta.value = r.meta
}
async function reserve() {
  error.value = ''; info.value = ''; busy.value = true
  try {
    await api.post('/reservations', { eventId: id, quantity: quantity.value })
    info.value = '¡Reservación confirmada! Le enviamos la confirmación por correo.'
    await loadEvent()
  } catch (e: any) { error.value = errorMessage(e) } finally { busy.value = false }
}
async function sendReview() {
  reviewErr.value = ''; reviewMsg.value = ''
  try {
    await api.post(`/events/${id}/comments`, { rating: review.rating, text: review.text })
    reviewMsg.value = 'Gracias por su calificación.'; review.text = ''
    await Promise.all([loadEvent(), loadComments()])
  } catch (e: any) { reviewErr.value = errorMessage(e) }
}
async function moderate(c: any) { await api.patch(`/comments/${c.id}/moderate`, { hidden: !c.hidden }); await Promise.all([loadEvent(), loadComments()]) }
async function removeComment(c: any) { if (confirm('¿Eliminar comentario?')) { await api.del(`/comments/${c.id}`); await Promise.all([loadEvent(), loadComments()]) } }
function startEdit(c: any) { editingId.value = c.id; edit.rating = c.rating; edit.text = c.text || '' }
async function saveEdit(c: any) {
  reviewErr.value = ''
  try { await api.put(`/comments/${c.id}`, { rating: edit.rating, text: edit.text }); editingId.value = ''; await Promise.all([loadEvent(), loadComments()]) }
  catch (e: any) { reviewErr.value = errorMessage(e) }
}
function goC(p: number) { cPage.value = p; loadComments() }

const canReserve = computed(() => event.value?.status === 'published' && event.value.availableSpots > 0 && new Date(event.value.date) > new Date())
onMounted(async () => { await loadEvent(); if (event.value) loadComments() })
</script>

<template>
  <div>
    <div v-if="error && !event" class="alert error">{{ error }}</div>
    <template v-if="event">
      <div class="card" style="padding: 0; overflow: hidden">
        <div class="event-img" style="height: 240px"><img v-if="event.imageUrl" :src="event.imageUrl" :alt="event.name" /><span v-else>🎶</span></div>
        <div style="padding: 1.25rem">
          <div class="row"><span class="badge">{{ event.category?.name }}</span><span :class="['badge', event.status]">{{ event.status }}</span></div>
          <h1 style="margin-top: .5rem">{{ event.name }}</h1>
          <p class="muted">📅 {{ formatDate(event.date) }} · 📍 {{ event.location }} · Organiza: {{ event.organizer?.name }}</p>
          <p v-if="event.ratingCount"><span class="stars">{{ '★'.repeat(Math.round(event.ratingAvg)) }}</span> {{ event.ratingAvg }} ({{ event.ratingCount }})</p>
          <p style="white-space: pre-line">{{ event.description }}</p>
          <div class="row between">
            <div><span class="price" style="font-size: 1.4rem">{{ money(event.price) }}</span> <span class="muted">· {{ event.availableSpots }} de {{ event.capacity }} cupos</span></div>
          </div>

          <div v-if="error" class="alert error" style="margin-top: 1rem">{{ error }}</div>
          <div v-if="info" class="alert success" style="margin-top: 1rem">{{ info }} <NuxtLink to="/tickets">Ver mis entradas</NuxtLink></div>

          <div v-if="user?.role === 'attendee'" class="row" style="margin-top: 1rem">
            <template v-if="canReserve">
              <input v-model.number="quantity" type="number" min="1" max="4" style="width: 90px" />
              <button class="btn" :disabled="busy" @click="reserve">{{ busy ? 'Reservando…' : 'Reservar' }}</button>
            </template>
            <span v-else class="muted">{{ event.status === 'cancelled' ? 'Evento cancelado' : 'No hay reservaciones disponibles' }}</span>
          </div>
          <p v-else-if="!user" class="muted" style="margin-top: 1rem"><NuxtLink :to="{ path: '/login', query: { redirect: route.fullPath } }">Inicie sesión</NuxtLink> como asistente para reservar.</p>
        </div>
      </div>

      <h2 style="margin-top: 1.5rem">Comentarios y calificaciones</h2>
      <div v-if="user?.role === 'attendee'" class="card" style="margin-bottom: 1rem">
        <h3>Califique este evento</h3>
        <p class="muted">Solo pueden calificar quienes reservaron y cuando el evento ya inició.</p>
        <div v-if="reviewErr" class="alert error">{{ reviewErr }}</div>
        <div v-if="reviewMsg" class="alert success">{{ reviewMsg }}</div>
        <div class="row">
          <select v-model.number="review.rating" style="width: 130px"><option v-for="n in 5" :key="n" :value="n">{{ '★'.repeat(n) }}</option></select>
          <input v-model="review.text" placeholder="Comentario (opcional)" style="flex: 1; min-width: 200px" maxlength="1000" />
          <button class="btn" @click="sendReview">Publicar</button>
        </div>
      </div>
      <p v-if="!comments.length" class="muted">Aún no hay comentarios.</p>
      <div v-for="c in comments" :key="c.id" class="card" style="margin-bottom: .6rem" :style="c.hidden ? 'opacity:.55' : ''">
        <div class="row between">
          <b>{{ c.user.name }} <span class="stars">{{ '★'.repeat(c.rating) }}</span> <span v-if="c.hidden" class="badge cancelled">oculto</span></b>
          <span class="muted">{{ formatDate(c.createdAt) }}</span>
        </div>
        <template v-if="editingId === c.id">
          <div class="row" style="margin-top: .5rem">
            <select v-model.number="edit.rating" style="width: 130px"><option v-for="n in 5" :key="n" :value="n">{{ '★'.repeat(n) }}</option></select>
            <input v-model="edit.text" maxlength="1000" style="flex: 1; min-width: 200px" />
            <button class="btn small" @click="saveEdit(c)">Guardar</button><button class="btn secondary small" @click="editingId = ''">Cancelar</button>
          </div>
        </template>
        <p v-else style="margin: .4rem 0 0">{{ c.text }}</p>
        <div v-if="user && c.user.id === user.id && editingId !== c.id" class="row" style="margin-top: .5rem">
          <button class="btn secondary small" @click="startEdit(c)">Editar</button>
          <button class="btn danger small" @click="removeComment(c)">Eliminar</button>
        </div>
        <div v-if="user?.role === 'administrator'" class="row" style="margin-top: .5rem">
          <button class="btn secondary small" @click="moderate(c)">{{ c.hidden ? 'Mostrar' : 'Ocultar' }}</button>
          <button class="btn danger small" @click="removeComment(c)">Eliminar</button>
        </div>
      </div>
      <Pager :meta="cMeta" @change="goC" />
    </template>
  </div>
</template>
