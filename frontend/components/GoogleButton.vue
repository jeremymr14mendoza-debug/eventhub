<script setup lang="ts">
// Google Identity Services: el ID token se envía al backend, que lo verifica contra Google.
const props = defineProps<{ role?: string }>()
const emit = defineEmits<{ (e: 'error', msg: string): void }>()
const config = useRuntimeConfig()
const auth = useAuth()
const el = ref<HTMLElement | null>(null)

function setup() {
  const g = (window as any).google
  if (!g?.accounts?.id || !el.value) return false
  g.accounts.id.initialize({
    client_id: config.public.googleClientId,
    callback: async (resp: any) => {
      try {
        await auth.loginWithGoogle(resp.credential, props.role)
        const redirect = useRoute().query.redirect as string
        await navigateTo(redirect || auth.homeFor(auth.user.value?.role))
      } catch (e: any) { emit('error', e.message) }
    },
  })
  g.accounts.id.renderButton(el.value, { theme: 'outline', size: 'large', width: 320, text: 'continue_with' })
  return true
}

onMounted(() => {
  if (!config.public.googleClientId) return
  let tries = 0
  const t = setInterval(() => { if (setup() || ++tries > 40) clearInterval(t) }, 150) // espera a que cargue el script de Google
})
</script>

<template>
  <div v-if="config.public.googleClientId" ref="el" style="display: flex; justify-content: center; margin-top: .75rem" />
</template>
