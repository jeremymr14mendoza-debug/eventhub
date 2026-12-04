<script setup lang="ts">
definePageMeta({ middleware: 'organizer' })
const api = useApi(); const code = ref(''); const result = ref<any>(null); const error = ref(''); const loading = ref(false)
async function check() {
  error.value = ''; result.value = null; loading.value = true
  // El QR contiene la URL de verificación; se acepta tanto la URL completa como solo el código.
  const c = code.value.trim().split('/').pop() || ''
  try { result.value = (await api.post('/tickets/validate', { code: c })).data; code.value = '' }
  catch (e: any) { error.value = errorMessage(e) } finally { loading.value = false }
}
</script>

<template>
  <div class="narrow" style="max-width: 560px">
    <h1>Validar entradas</h1>
    <p class="muted">Pegue el código (o la URL del QR). Cada entrada solo puede validarse una vez.</p>
    <form class="card" @submit.prevent="check">
      <div class="field"><label>Código de la entrada</label><input v-model="code" required placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" autofocus /></div>
      <button class="btn" :disabled="loading">Validar ingreso</button>
    </form>
    <div v-if="error" class="alert error" style="margin-top: 1rem">❌ {{ error }}</div>
    <div v-if="result" class="alert success" style="margin-top: 1rem">✅ Entrada válida — {{ result.attendeeName }} · {{ result.quantity }} persona(s) · {{ result.event.name }}</div>
  </div>
</template>
