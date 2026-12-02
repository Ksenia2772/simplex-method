<script setup lang="ts">
import { ref, watch } from 'vue'
const props = defineProps<{ modelValue: number; label: string; id: string }>()
const emit = defineEmits<{ 'update:modelValue': [number] }>()
const draft = ref(String(props.modelValue))
const error = ref('')
watch(
  () => props.modelValue,
  (v) => {
    draft.value = String(v)
    error.value = ''
  },
)
function apply() {
  const value = Number(draft.value)
  if (
    !/^\d+$/.test(draft.value) ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > 100
  ) {
    error.value = 'Введите целое число от 1 до 100.'
    return
  }
  error.value = ''
  emit('update:modelValue', value)
}
</script>

<template>
  <div class="dimension-control">
    <label :for="id">{{ label }}</label>
    <div class="dimension-options">
      <button
        v-for="size in [2, 3, 4, 5]"
        :key="size"
        type="button"
        :class="{ selected: modelValue === size }"
        :aria-pressed="modelValue === size"
        :aria-label="`${label}: ${size}`"
        @click="emit('update:modelValue', size)"
      >
        {{ size }}
      </button>
      <span class="dimension-or">или</span>
      <input
        :id="id"
        v-model="draft"
        type="text"
        inputmode="numeric"
        :aria-invalid="!!error"
        :aria-describedby="error ? `${id}-error` : undefined"
        @keydown.enter.prevent="apply"
        @change="apply"
      />
    </div>
    <p v-if="error" :id="`${id}-error`" class="field-error" role="alert">
      {{ error }}
    </p>
  </div>
</template>
