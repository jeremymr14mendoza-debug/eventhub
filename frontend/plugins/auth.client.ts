export default defineNuxtPlugin(async () => {
  await useAuth().init() // restaura la sesión antes de navegar
})
