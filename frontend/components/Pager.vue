<script setup lang="ts">
const props = defineProps<{ meta: any }>()
const emit = defineEmits<{ (e: 'change', page: number): void }>()
</script>

<template>
  <div v-if="props.meta && props.meta.totalPages > 1" class="pager">
    <button class="btn secondary small" :disabled="props.meta.page <= 1" @click="emit('change', props.meta.page - 1)">← Anterior</button>
    <span class="muted">Página {{ props.meta.page }} de {{ props.meta.totalPages }} · {{ props.meta.total }} resultados</span>
    <button class="btn secondary small" :disabled="props.meta.page >= props.meta.totalPages" @click="emit('change', props.meta.page + 1)">Siguiente →</button>
  </div>
</template>
