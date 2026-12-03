<script setup lang="ts">
import type { Step } from '../math/simplex.ts'
import { costText, vectorName } from '../math/simplex.ts'
import type { Q } from '../math/fraction.ts'
defineProps<{ step: Step; decimal: boolean; index: number }>()
const format = (q: Q, decimal: boolean) =>
  decimal ? q.decimal() : q.toString()
</script>

<template>
  <article class="step-card">
    <div class="step-heading">
      <span class="step-number">{{ index + 1 }}</span>
      <div>
        <p class="eyebrow">
          {{
            step.artificial ? 'М-метод · искусственный базис' : 'Симплекс-метод'
          }}
        </p>
        <h3>{{ step.title }}</h3>
      </div>
    </div>
    <div
      class="table-scroll"
      tabindex="0"
      :aria-label="`Симплекс-таблица ${index + 1}, горизонтальная прокрутка`"
    >
      <table class="simplex-table">
        <caption class="sr-only">
          Шаг
          {{
            index + 1
          }}.
          {{
            step.title
          }}. Зелёным отмечены ведущая строка и столбец, тёмным — ведущий
          элемент.
        </caption>
        <thead>
          <tr class="cost-row">
            <th colspan="3">c<sub>j</sub></th>
            <th v-for="(cost, j) in step.costs" :key="j">
              {{ costText(cost, decimal) }}
            </th>
            <th v-if="step.ratios"></th>
          </tr>
          <tr>
            <th scope="col">Базис</th>
            <th scope="col">C<sub>баз</sub></th>
            <th scope="col">A₀ / b</th>
            <th
              v-for="(variable, j) in step.variables"
              :key="variable.name"
              scope="col"
              :class="{
                'pivot-column': step.entering === j,
                'artificial-label': variable.kind === 'artificial',
              }"
            >
              {{ variable.name
              }}<span class="column-kind">{{
                vectorName(variable) +
                (variable.kind === 'artificial' ? ' · искусств.' : '')
              }}</span>
            </th>
            <th v-if="step.ratios" scope="col">θ = b / a</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, i) in step.rows"
            :key="i"
            :class="{ 'pivot-row': step.leaving === i }"
          >
            <th scope="row">{{ vectorName(step.variables[step.basis[i]]) }}</th>
            <td>{{ costText(step.costs[step.basis[i]], decimal) }}</td>
            <td class="rhs">{{ format(step.rhs[i], decimal) }}</td>
            <td
              v-for="(cell, j) in row"
              :key="j"
              :class="{
                'pivot-column': step.entering === j,
                'pivot-cell': step.entering === j && step.leaving === i,
              }"
              :title="
                step.entering === j && step.leaving === i
                  ? 'Ведущий элемент'
                  : cell.toString()
              "
            >
              {{ format(cell, decimal) }}
            </td>
            <td
              v-if="step.ratios"
              :title="
                step.ratios[i] === null
                  ? 'Элемент столбца ≤ 0: отношение не рассматривается'
                  : undefined
              "
            >
              {{
                step.ratios[i] === null ? '—' : format(step.ratios[i]!, decimal)
              }}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{{ step.artificial ? 'Δ′' : 'Δ' }}</th>
            <td></td>
            <td class="rhs">{{ format(step.value.constant, decimal) }}</td>
            <td
              v-for="(d, j) in step.delta"
              :key="j"
              :class="{
                negative: d.constant.n < 0n,
                'pivot-column': step.entering === j,
              }"
            >
              {{ format(d.constant, decimal) }}
            </td>
            <td v-if="step.ratios"></td>
          </tr>
          <tr v-if="step.artificial">
            <th scope="row">Δ″ · M</th>
            <td></td>
            <td class="rhs">{{ format(step.value.m, decimal) }}</td>
            <td
              v-for="(d, j) in step.delta"
              :key="j"
              :class="{
                negative: d.m.n < 0n,
                'pivot-column': step.entering === j,
              }"
            >
              {{ format(d.m, decimal) }}
            </td>
            <td v-if="step.ratios"></td>
          </tr>
        </tfoot>
      </table>
    </div>
    <div class="step-explanation">
      <span class="explanation-symbol" aria-hidden="true">∴</span>
      <p>{{ step.explanation }}</p>
    </div>
    <details v-if="step.operations?.length" class="row-operations">
      <summary>Пересчёт строк этой таблицы</summary>
      <p>
        Формулы применяются ко всей строке, включая правую часть. Затем заново
        вычисляем оценки Δj = Σ Cбаз · aij − cj.
      </p>
      <div class="operation-list">
        <code v-for="operation in step.operations" :key="operation">{{
          operation
        }}</code>
      </div>
    </details>
  </article>
</template>
