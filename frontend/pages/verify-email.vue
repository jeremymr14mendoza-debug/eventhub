<script setup lang="ts">
const route = useRoute(); const api = useApi()
const state = ref<'loading' | 'ok' | 'error'>('loading'); const message = ref('')
onMounted(async () => {
  try { await api.post('/auth/verify-email', { token: route.query.token }); state.value = 'ok' }
  catch (e: any) { state.value = 'error'; message.value = errorMessage(e) }
})
</script>

<template>
  <div class="card narrow">
    <h1>Verificación de correo</h1>
    <p v-if="state === 'loading'">Verificando…</p>
    <div v-else-if="state === 'ok'" class="alert success">¡Correo verificado! Ya puede <NuxtLink to="/login">iniciar sesión</NuxtLink>.</div>
    <div v-else class="alert error">{{ message }} <NuxtLink to="/login">Volver</NuxtLink></div>
  </div>
</template>
