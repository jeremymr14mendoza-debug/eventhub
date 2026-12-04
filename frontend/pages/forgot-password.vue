<script setup lang="ts">
const api = useApi(); const email = ref(''); const sent = ref(false); const error = ref(''); const loading = ref(false)
async function submit() {
  error.value = ''; loading.value = true
  try { await api.post('/auth/forgot-password', { email: email.value }); sent.value = true }
  catch (e: any) { error.value = errorMessage(e) } finally { loading.value = false }
}
</script>

<template>
  <div class="card narrow">
    <h1>Recuperar contraseña</h1>
    <div v-if="sent" class="alert success">Si el correo está registrado, recibirá un enlace para restablecer su contraseña (vence en 30 minutos).</div>
    <form v-else @submit.prevent="submit">
      <div v-if="error" class="alert error">{{ error }}</div>
      <div class="field"><label>Correo</label><input v-model="email" type="email" required /></div>
      <button class="btn" style="width: 100%" :disabled="loading">Enviar enlace</button>
    </form>
    <p class="muted" style="margin-top: 1rem"><NuxtLink to="/login">Volver a iniciar sesión</NuxtLink></p>
  </div>
</template>
