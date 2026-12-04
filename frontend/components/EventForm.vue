<script setup lang="ts">
const props = defineProps<{ event?: any }>()
const emit = defineEmits<{ (e: 'saved', ev: any): void }>()
const api = useApi()
const categories = ref<any[]>([])
const form = reactive({
  name: props.event?.name || '', description: props.event?.description || '', category: props.event?.category?.id || '',
  location: props.event?.location || '', date: props.event ? toLocalInput(props.event.date) : '', capacity: props.event?.capacity || 50,
  price: props.event?.price ?? 0, imageKey: props.event?.imageKey || '',
})
const preview = ref<string>(props.event?.imageUrl || '')
const error = ref(''); const loading = ref(false); const uploading = ref(false)

// Subida segura: el navegador envía la imagen DIRECTO a S3 con una URL firmada que expira en 5 min.
async function onFile(ev: Event) {
  const file = (ev.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (file.size > 5 * 1024 * 1024) { error.value = 'La imagen no puede superar 5 MB'; return }
  error.value = ''; uploading.value = true
  try {
    const { data } = await api.post('/events/image-upload-url', { contentType: file.type })
    const res = await fetch(data.uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } })
    if (!res.ok) throw new Error('No se pudo subir la imagen (revise la configuración CORS del bucket S3)')
    form.imageKey = data.key; preview.value = URL.createObjectURL(file)
  } catch (e: any) { error.value = errorMessage(e) } finally { uploading.value = false }
}

async function submit() {
  error.value = ''; loading.value = true
  try {
    const body: any = { ...form, date: new Date(form.date).toISOString(), capacity: Number(form.capacity), price: Number(form.price) }
    if (!body.imageKey) delete body.imageKey
    const r = props.event ? await api.put(`/events/${props.event.id}`, body) : await api.post('/events', body)
    emit('saved', r.data)
  } catch (e: any) { error.value = errorMessage(e) } finally { loading.value = false }
}
onMounted(async () => { categories.value = (await api.get('/categories')).data })
</script>

<template>
  <form class="card" @submit.prevent="submit">
    <div v-if="error" class="alert error">{{ error }}</div>
    <div class="field"><label>Nombre</label><input v-model="form.name" required minlength="3" maxlength="120" /></div>
    <div class="field"><label>Descripción</label><textarea v-model="form.description" rows="4" required minlength="10" /></div>
    <div class="grid cols-4">
      <div class="field"><label>Categoría</label><select v-model="form.category" required><option value="" disabled>Seleccione</option><option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option></select></div>
      <div class="field"><label>Fecha y hora</label><input v-model="form.date" type="datetime-local" required /></div>
      <div class="field"><label>Capacidad</label><input v-model="form.capacity" type="number" min="1" required /></div>
      <div class="field"><label>Precio (₡, 0 = gratis)</label><input v-model="form.price" type="number" min="0" required /></div>
    </div>
    <div class="field"><label>Ubicación</label><input v-model="form.location" required /></div>
    <div class="field">
      <label>Imagen (JPG, PNG o WEBP, máx. 5 MB)</label>
      <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="uploading" @change="onFile" />
      <p v-if="uploading" class="muted">Subiendo…</p>
      <img v-if="preview" :src="preview" alt="Vista previa" style="max-height: 140px; margin-top: .5rem; border-radius: 8px" />
    </div>
    <button class="btn" :disabled="loading || uploading">{{ loading ? 'Guardando…' : event ? 'Guardar cambios' : 'Crear evento' }}</button>
  </form>
</template>
