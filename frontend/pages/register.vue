<script setup lang="ts">
const auth = useAuth()
const form = reactive({ name: '', email: '', password: '', role: 'attendee' })
const error = ref(''); const done = ref(false); const loading = ref(false)

async function submit() {
  error.value = ''; loading.value = true
  try { await auth.register(form); done.value = true } catch (e: any) { error.value = errorMessage(e) } finally { loading.value = false }
}
</script>

<template>
  <div class="card narrow">
    <h1>Crear cuenta</h1>
    <div v-if="done" class="alert success">
      ¡Cuenta creada! Le enviamos un correo a <b>{{ form.email }}</b> para verificarla antes de iniciar sesión.
      <div style="margin-top: .5rem"><NuxtLink to="/login">Ir a iniciar sesión</NuxtLink></div>
    </div>
    <template v-else>
      <div v-if="error" class="alert error">{{ error }}</div>
      <form @submit.prevent="submit">
        <div class="field"><label>Nombre</label><input v-model="form.name" required minlength="2" /></div>
        <div class="field"><label>Correo</label><input v-model="form.email" type="email" required /></div>
        <div class="field">
          <label>Contraseña</label><input v-model="form.password" type="password" required minlength="8" autocomplete="new-password" />
          <span class="muted">Mínimo 8 caracteres con mayúscula, minúscula y número.</span>
        </div>
        <div class="field">
          <label>Quiero usar EventHub como</label>
          <select v-model="form.role"><option value="attendee">Asistente (reservar eventos)</option><option value="organizer">Organizador (crear eventos)</option></select>
        </div>
        <button class="btn" style="width: 100%" :disabled="loading">{{ loading ? 'Creando…' : 'Registrarme' }}</button>
      </form>
      <GoogleButton :role="form.role" @error="error = $event" />
      <p class="muted" style="margin-top: 1rem">¿Ya tiene cuenta? <NuxtLink to="/login">Ingresar</NuxtLink></p>
    </template>
  </div>
</template>
