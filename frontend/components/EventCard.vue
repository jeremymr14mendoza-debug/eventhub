<script setup lang="ts">
defineProps<{ event: any }>()
</script>

<template>
  <NuxtLink :to="`/events/${event.id}`" style="color: inherit; text-decoration: none">
    <article class="card event-card">
      <div class="event-img"><img v-if="event.imageUrl" :src="event.imageUrl" :alt="event.name" /><span v-else>🎶</span></div>
      <div class="event-body">
        <span class="badge">{{ event.category?.name }}</span>
        <h3>{{ event.name }}</h3>
        <span class="muted">📅 {{ formatDate(event.date) }}</span>
        <span class="muted">📍 {{ event.location }}</span>
        <div class="row between" style="margin-top: auto">
          <span class="price">{{ money(event.price) }}</span>
          <span class="muted">
            <span v-if="event.ratingCount" class="stars">★</span><span v-if="event.ratingCount"> {{ event.ratingAvg }} · </span>
            {{ event.availableSpots > 0 ? `${event.availableSpots} cupos` : 'Agotado' }}
          </span>
        </div>
      </div>
    </article>
  </NuxtLink>
</template>
