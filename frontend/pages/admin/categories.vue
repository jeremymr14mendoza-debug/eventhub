<script setup lang="ts">
definePageMeta({ middleware: 'admin' })
const api = useApi(); const items = ref<any[]>([]); const name = ref(''); const description = ref(''); const error = ref('')
const editing = ref<any>(null)
async function load() { items.value = (await api.get('/categories')).data }
async function save() {
  error.value = ''
  try {
    if (editing.value) await api.put(`/categories/${editing.value.id}`, { name: name.value, description: description.value })
    else await api.post('/categories', { name: name.value, description: description.value })
    name.value = ''; description.value = ''; editing.value = null; load()
  } catch (e: any) { error.value = errorMessage(e) }
}
function edit(c: any) { editing.value = c; name.value = c.name; description.value = c.description || '' }
async function remove(c: any) { if (!confirm(`¿Eliminar "${c.name}"?`)) return; error.value = ''; try { await api.del(`/categories/${c.id}`); load() } catch (e: any) { error.value = errorMessage(e) } }
onMounted(load)
</script>
<template>
  <div>
    <h1>Categorías</h1>
    <div v-if="error" class="alert error">{{ error }}</div>
    <form class="card row" style="margin-bottom: 1rem" @submit.prevent="save">
      <input v-model="name" placeholder="Nombre" required style="flex: 1; min-width: 160px" />
      <input v-model="description" placeholder="Descripción (opcional)" style="flex: 2; min-width: 200px" />
      <button class="btn">{{ editing ? 'Guardar' : 'Agregar' }}</button>
      <button v-if="editing" type="button" class="btn secondary" @click="editing = null; name = ''; description = ''">Cancelar</button>
    </form>
    <div class="card table-wrap"><table>
      <thead><tr><th>Nombre</th><th>Slug</th><th>Descripción</th><th></th></tr></thead>
      <tbody><tr v-for="c in items" :key="c.id"><td>{{ c.name }}</td><td class="muted">{{ c.slug }}</td><td>{{ c.description }}</td>
        <td class="row"><button class="btn secondary small" @click="edit(c)">Editar</button><button class="btn danger small" @click="remove(c)">Eliminar</button></td></tr></tbody>
    </table></div>
  </div>
</template>
