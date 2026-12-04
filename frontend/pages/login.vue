<script setup lang="ts">
const auth = useAuth()
const route = useRoute()
const form = reactive({ email: '', password: '' })
const error = ref(''); const loading = ref(false); const needsVerify = ref(false); const info = ref('')
const api = useApi()

async function submit() {
  error.value = ''; info.value = ''; needsVerify.value = false; loading.value = true
  try {
    await auth.login(form.email, form.password)
    await navigateTo((route.query.redirect as string) || auth.homeFor(auth.user.value?.role))
  } catch (e: any) {
    error.value = errorMessage(e); needsVerify.value = e.code === 'EMAIL_NOT_VERIFIED'
  } finally { loading.value = false }
}
async function resend() {
  await api.post('/auth/resend-verification', { email: form.email })
  info.value = 'Si la cuenta existe y no está verificada, recibirá un nuevo correo.'
}
</script>

<template>
  <div class="card narrow">
    <h1>Iniciar sesión</h1>
    <div v-if="error" class="alert error">{{ error }}</div>
    <div v-if="info" class="alert success">{{ info }}</div>
    <p v-if="needsVerify"><a href="#" @click.prevent="resend">Reenviar correo de verificación</a></p>
    <form @submit.prevent="submit">
      <div class="field"><label>Correo</label><input v-model="form.email" type="email" required autocomplete="email" /></div>
      <div class="field"><label>Contraseña</label><input v-model="form.password" type="password" required autocomplete="current-password" /></div>
      <button class="btn" style="width: 100%" :disabled="loading">{{ loading ? 'Ingresando…' : 'Ingresar' }}</button>
    </form>
    <GoogleButton @error="error = $event" />
    <p class="muted" style="margin-top: 1rem">
      <NuxtLink to="/forgot-password">¿Olvidó su contraseña?</NuxtLink> · <NuxtLink to="/register">Crear cuenta</NuxtLink>
    </p>
  </div>
</template>
