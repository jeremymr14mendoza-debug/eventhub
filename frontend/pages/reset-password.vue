<script setup lang="ts">
const route = useRoute(); const api = useApi()
const password = ref(''); const confirm = ref(''); const error = ref(''); const done = ref(false); const loading = ref(false)
async function submit() {
  error.value = ''
  if (password.value !== confirm.value) { error.value = 'Las contraseñas no coinciden'; return }
  loading.value = true
  try { await api.post('/auth/reset-password', { token: route.query.token, password: password.value }); done.value = true }
  catch (e: any) { error.value = errorMessage(e) } finally { loading.value = false }
}
</script>

<template>
  <div class="card narrow">
    <h1>Nueva contraseña</h1>
    <div v-if="done" class="alert success">Contraseña actualizada. <NuxtLink to="/login">Iniciar sesión</NuxtLink></div>
    <form v-else @submit.prevent="submit">
      <div v-if="error" class="alert error">{{ error }}</div>
      <div class="field"><label>Nueva contraseña</label><input v-model="password" type="password" required minlength="8" autocomplete="new-password" /></div>
      <div class="field"><label>Confirmar contraseña</label><input v-model="confirm" type="password" required autocomplete="new-password" /></div>
      <button class="btn" style="width: 100%" :disabled="loading">Guardar contraseña</button>
    </form>
  </div>
</template>
