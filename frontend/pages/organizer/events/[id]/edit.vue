<script setup lang="ts">
definePageMeta({ middleware: 'organizer' })
const route = useRoute(); const api = useApi()
const event = ref<any>(null); const error = ref('')
onMounted(async () => { try { event.value = (await api.get(`/events/${route.params.id}`)).data } catch (e: any) { error.value = errorMessage(e) } })
</script>
<template>
  <div><h1>Editar evento</h1><div v-if="error" class="alert error">{{ error }}</div>
    <EventForm v-if="event" :event="event" @saved="navigateTo('/organizer/events')" /></div>
</template>
