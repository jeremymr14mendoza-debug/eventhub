// Aplicación independiente del backend: SPA que consume la API REST por HTTP.
export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',
  ssr: false,
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:3000/api/v1', // NUXT_PUBLIC_API_BASE
      googleClientId: '', // NUXT_PUBLIC_GOOGLE_CLIENT_ID
    },
  },
  app: {
    head: {
      title: 'EventHub',
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
      script: [{ src: 'https://accounts.google.com/gsi/client', async: true, defer: true }],
    },
  },
})
