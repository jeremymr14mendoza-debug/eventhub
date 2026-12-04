<script setup lang="ts">
definePageMeta({ middleware: 'organizer' })
</script>
<template>
  <div><h1>Nuevo evento</h1><p class="muted">Se creará como borrador; publíquelo cuando esté listo.</p>
    <EventForm @saved="navigateTo('/organizer/events')" /></div>
</template>
