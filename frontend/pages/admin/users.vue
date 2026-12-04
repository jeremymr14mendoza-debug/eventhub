<script setup lang="ts">
definePageMeta({ middleware: 'admin' })
const api = useApi(); const { user: me } = useAuth()
const items = ref<any[]>([]); const meta = ref<any>(null); const page = ref(1); const role = ref(''); const q = ref(''); const error = ref('')
async function load() { try { const r = await api.get('/admin/users', { page: page.value, limit: 10, role: role.value, q: q.value }); items.value = r.data; meta.value = r.meta } catch (e: any) { error.value = errorMessage(e) } }
async function patch(u: any, data: any) { error.value = ''; try { await api.patch(`/admin/users/${u.id}`, data); load() } catch (e: any) { error.value = errorMessage(e) } }
function go(p: number) { page.value = p; load() }
onMounted(load)
</script>
<template>
  <div>
    <h1>Usuarios</h1>
    <div v-if="error" class="alert error">{{ error }}</div>
    <form class="filters" @submit.prevent="page = 1; load()">
      <input v-model="q" placeholder="Buscar por nombre o correo" />
      <select v-model="role"><option value="">Todos los roles</option><option value="attendee">attendee</option><option value="organizer">organizer</option><option value="administrator">administrator</option></select>
      <button class="btn">Filtrar</button>
    </form>
    <div class="card table-wrap"><table>
      <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Verificado</th><th>Estado</th></tr></thead>
      <tbody><tr v-for="u in items" :key="u.id">
        <td>{{ u.name }}</td><td>{{ u.email }}</td>
        <td><select :value="u.role" :disabled="u.id === me?.id" style="width: 150px" @change="patch(u, { role: ($event.target as HTMLSelectElement).value })"><option>attendee</option><option>organizer</option><option>administrator</option></select></td>
        <td>{{ u.emailVerified ? '✔' : '—' }}</td>
        <td><button class="btn small" :class="u.active ? 'secondary' : ''" :disabled="u.id === me?.id" @click="patch(u, { active: !u.active })">{{ u.active ? 'Desactivar' : 'Activar' }}</button></td>
      </tr></tbody>
    </table></div>
    <Pager :meta="meta" @change="go" />
  </div>
</template>
