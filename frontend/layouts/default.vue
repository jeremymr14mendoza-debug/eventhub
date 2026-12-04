<script setup lang="ts">
const { user, logout } = useAuth()
</script>

<template>
  <div>
    <header class="nav">
      <div class="nav-inner">
        <NuxtLink to="/" class="brand">🎟️ EventHub</NuxtLink>
        <nav class="nav-links">
          <NuxtLink to="/">Eventos</NuxtLink>
          <NuxtLink v-if="user?.role === 'attendee'" to="/tickets">Mis entradas</NuxtLink>
          <template v-if="user && ['organizer', 'administrator'].includes(user.role)">
            <NuxtLink to="/organizer">Dashboard</NuxtLink>
            <NuxtLink to="/organizer/events">Mis eventos</NuxtLink>
            <NuxtLink to="/organizer/validate">Validar entradas</NuxtLink>
            <NuxtLink to="/organizer/reports">Reportes</NuxtLink>
          </template>
          <template v-if="user?.role === 'administrator'">
            <NuxtLink to="/admin">Administración</NuxtLink>
            <NuxtLink to="/admin/events">Eventos</NuxtLink>
            <NuxtLink to="/admin/reservations">Reservaciones</NuxtLink>
            <NuxtLink to="/admin/users">Usuarios</NuxtLink>
            <NuxtLink to="/admin/comments">Moderación</NuxtLink>
            <NuxtLink to="/admin/categories">Categorías</NuxtLink>
          </template>
        </nav>
        <div class="nav-user">
          <template v-if="user">
            <span>{{ user.name }} <span class="badge">{{ user.role }}</span></span>
            <button class="btn secondary small" @click="logout">Salir</button>
          </template>
          <template v-else>
            <NuxtLink to="/login" class="btn secondary small">Ingresar</NuxtLink>
            <NuxtLink to="/register" class="btn small">Registrarse</NuxtLink>
          </template>
        </div>
      </div>
    </header>
    <main class="container"><slot /></main>
  </div>
</template>
