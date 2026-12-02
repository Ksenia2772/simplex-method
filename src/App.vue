<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import DimensionControl from './components/DimensionControl.vue'
import SimplexTable from './components/SimplexTable.vue'
import { examples } from './examples.ts'
import { solve, expression } from './math/simplex.ts'
import type { Problem, Solution } from './math/simplex.ts'
import { Q } from './math/fraction.ts'

const problem = ref<Problem>(structuredClone(examples[0].problem))
const variableCount = computed(() => problem.value.objective.length)
const constraintCount = computed(() => problem.value.constraints.length)
const solution = shallowRef<Solution | null>(null)
const error = ref('')
const decimal = ref(false)
const showAll = ref(true)
const selectedStep = ref(0)
const tab = ref<'calculator' | 'theory'>('calculator')
const busy = ref(false)
const resultElement = ref<HTMLElement | null>(null)
watch(
  problem,
  () => {
    solution.value = null
    error.value = ''
  },
  { deep: true, flush: 'sync' },
)
function resize(n: number, m: number) {
  problem.value = {
    direction: problem.value.direction,
    objective: Array.from(
      { length: n },
      (_, j) => problem.value.objective[j] ?? '0',
    ),
    constraints: Array.from({ length: m }, (_, i) => ({
      coefficients: Array.from(
        { length: n },
        (_, j) => problem.value.constraints[i]?.coefficients[j] ?? '0',
      ),
      relation: problem.value.constraints[i]?.relation ?? '<=',
      rhs: problem.value.constraints[i]?.rhs ?? '0',
    })),
  }
}
function clear() {
  problem.value.objective.fill('0')
  problem.value.constraints.forEach((row) => {
    row.coefficients.fill('0')
    row.rhs = '0'
    row.relation = '<='
  })
}
function loadExample(index: number) {
  problem.value = structuredClone(examples[index].problem)
}
async function calculate() {
  busy.value = true
  error.value = ''
  solution.value = null
  await new Promise((resolve) => setTimeout(resolve, 20))
  try {
    solution.value = solve(problem.value)
    selectedStep.value = 0
    await new Promise((resolve) => setTimeout(resolve, 0))
    resultElement.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  } catch (e) {
    error.value =
      e instanceof Error ? e.message : 'Не удалось выполнить расчёт.'
  } finally {
    busy.value = false
  }
}
const objectiveText = computed(() => {
  try {
    return expression(
      problem.value.objective.map(Q.parse),
      problem.value.objective.map((_, j) => `x${j + 1}`),
    )
  } catch {
    return 'Заполните коэффициенты функции'
  }
})
const visibleSteps = computed(() =>
  !solution.value
    ? []
    : showAll.value
      ? solution.value.steps.map((step, index) => ({ step, index }))
      : [
          {
            step: solution.value.steps[selectedStep.value],
            index: selectedStep.value,
          },
        ],
)
const format = (value: Q) =>
  decimal.value ? value.decimal() : value.toString()
const statusTitle = computed(
  () =>
    ({
      optimal: 'Оптимальный план найден',
      infeasible: 'Ограничения несовместны',
      unbounded: 'Функция не ограничена',
      limit: 'Достигнут лимит итераций',
    })[solution.value?.status ?? 'optimal'],
)
function printSolution() {
  showAll.value = true
  setTimeout(() => window.print(), 0)
}
</script>

<template>
  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="#" @click.prevent="tab = 'calculator'"
        ><span class="brand-symbol" aria-hidden="true">S<span>↗</span></span
        >симплекс<span class="brand-divider"></span
        ><span class="brand-caption">Учебная лаборатория</span></a
      >
      <nav aria-label="Основная навигация">
        <button
          :class="{ active: tab === 'calculator' }"
          @click="tab = 'calculator'"
        >
          Калькулятор</button
        ><button :class="{ active: tab === 'theory' }" @click="tab = 'theory'">
          О методе
        </button>
      </nav>
      <span class="header-note">Линейное программирование</span>
    </div>
  </header>

  <main v-if="tab === 'calculator'" class="page-container">
    <section class="intro">
      <div>
        <p class="eyebrow">От условия — к оптимальному плану</p>
        <h1>Симплекс-метод.<br /><span>Каждый шаг понятен.</span></h1>
        <p class="intro-description">
          Задайте целевую функцию и ограничения.<br class="desktop-break" />
          Разберём решение по таблицам, включая искусственный базис.
        </p>
      </div>
      <div class="intro-note">
        <span class="math-mark" aria-hidden="true">max <i>f</i>(x)</span>
        <p>Точные дроби<br />Все преобразования<br />По вашему пособию</p>
      </div>
    </section>

    <div class="workspace">
      <form class="problem-card" @submit.prevent="calculate">
        <div class="card-heading">
          <div>
            <p class="eyebrow">Условие задачи</p>
            <h2>Настройте модель</h2>
          </div>
          <button type="button" class="text-button" @click="clear">
            Очистить
          </button>
        </div>
        <div class="dimensions">
          <DimensionControl
            id="variables"
            :model-value="variableCount"
            label="Переменных, n"
            @update:model-value="resize($event, constraintCount)"
          /><DimensionControl
            id="constraints"
            :model-value="constraintCount"
            label="Ограничений, m"
            @update:model-value="resize(variableCount, $event)"
          />
        </div>
        <p class="dimension-hint">
          Быстрый выбор 2–5 или своё значение от 1 до 100. Новые ячейки
          заполняются нулями.
        </p>

        <section class="input-section">
          <div class="section-label">
            <h3>Целевая функция</h3>
            <div class="segmented" aria-label="Направление оптимизации">
              <button
                v-for="direction in ['max', 'min'] as const"
                :key="direction"
                type="button"
                :class="{ selected: problem.direction === direction }"
                :aria-pressed="problem.direction === direction"
                @click="problem.direction = direction"
              >
                {{ direction }}
              </button>
            </div>
          </div>
          <div class="objective-inputs">
            <span class="function-label">f(x) =</span
            ><template v-for="(_, j) in problem.objective" :key="j"
              ><span v-if="j > 0" class="plus-sign">+</span
              ><label class="coefficient"
                ><input
                  v-model="problem.objective[j]"
                  type="text"
                  :aria-label="`Коэффициент целевой функции x${j + 1}`"
                  autocomplete="off"
                  spellcheck="false"
                /><span
                  >x<sub>{{ j + 1 }}</sub></span
                ></label
              ></template
            >
          </div>
        </section>

        <section class="input-section">
          <div class="section-label">
            <h3>Ограничения</h3>
            <span class="muted">Ax ⊴ b</span>
          </div>
          <div
            class="table-scroll input-matrix"
            tabindex="0"
            aria-label="Матрица ограничений, горизонтальная прокрутка"
          >
            <table>
              <thead>
                <tr>
                  <th scope="col" class="row-label">№</th>
                  <th v-for="j in variableCount" :key="j" scope="col">
                    x<sub>{{ j }}</sub>
                  </th>
                  <th scope="col">Знак</th>
                  <th scope="col">b</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, i) in problem.constraints" :key="i">
                  <th scope="row" class="row-label">{{ i + 1 }}</th>
                  <td v-for="(_, j) in row.coefficients" :key="j">
                    <input
                      v-model="row.coefficients[j]"
                      :aria-label="`Ограничение ${i + 1}, коэффициент x${j + 1}`"
                      type="text"
                      autocomplete="off"
                      spellcheck="false"
                    />
                  </td>
                  <td>
                    <select
                      v-model="row.relation"
                      :aria-label="`Знак ограничения ${i + 1}`"
                    >
                      <option value="<=">≤</option>
                      <option value="=">=</option>
                      <option value=">=">≥</option>
                    </select>
                  </td>
                  <td>
                    <input
                      v-model="row.rhs"
                      class="rhs-input"
                      :aria-label="`Правая часть ограничения ${i + 1}`"
                      type="text"
                      autocomplete="off"
                      spellcheck="false"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="nonnegative">
            <span>x₁, …, x{{ variableCount }} ≥ 0</span
            ><span>Все переменные неотрицательны</span>
          </div>
        </section>
        <p v-if="error" role="alert" class="error-banner">{{ error }}</p>
        <div class="form-footer">
          <p>
            Принимаем целые числа,<br />десятичные и дроби:
            <strong>−2 · 0,5 · 3/4</strong>
          </p>
          <button class="primary-button" type="submit" :disabled="busy">
            {{ busy ? 'Вычисляем…' : 'Решить задачу' }}
          </button>
        </div>
      </form>

      <aside class="sidebar">
        <section class="guide-card">
          <span class="small-icon" aria-hidden="true">≡</span>
          <h2>Не только ответ.<br />Всё решение.</h2>
          <p>От канонического вида до последней симплекс-таблицы.</p>
          <ol class="process-list">
            <li>
              <span>01</span>
              <div>
                <strong>Подготовка</strong>
                <p>Приведение к каноническому виду и выбор базиса.</p>
              </div>
            </li>
            <li>
              <span>02</span>
              <div>
                <strong>Итерации</strong>
                <p>Оценки, ведущий элемент и пересчёт строк.</p>
              </div>
            </li>
            <li>
              <span>03</span>
              <div>
                <strong>Результат</strong>
                <p>Оптимальный план или объяснение, почему его нет.</p>
              </div>
            </li>
          </ol>
          <div class="auto-basis">
            <span aria-hidden="true">✳</span>
            <p>Искусственный базис добавляется автоматически, если нужен.</p>
          </div>
        </section>
        <section class="examples-card">
          <p class="eyebrow">Попробуйте на примере</p>
          <button
            v-for="(example, i) in examples"
            :key="example.title"
            type="button"
            @click="loadExample(i)"
          >
            <span>{{ example.title }}</span
            ><small>{{ example.caption }}</small>
          </button>
        </section>
        <p class="local-note">
          Вычисления выполняются в вашем браузере. Данные никуда не
          отправляются.
        </p>
      </aside>
    </div>

    <section
      v-if="solution"
      ref="resultElement"
      class="solution-section"
      aria-live="polite"
    >
      <div class="result-heading">
        <div>
          <p class="eyebrow">Решение задачи</p>
          <h2>От первого базиса до результата</h2>
        </div>
        <button class="secondary-button" @click="printSolution">
          Печать / PDF
        </button>
      </div>
      <div
        class="answer-card"
        :class="{ 'answer-warning': solution.status !== 'optimal' }"
      >
        <div>
          <p class="eyebrow">
            {{
              solution.usedArtificial
                ? 'С искусственным базисом'
                : 'Без искусственного базиса'
            }}
            · Переходов: {{ solution.pivots }}
          </p>
          <h3>{{ statusTitle }}</h3>
          <p v-if="solution.status !== 'optimal'">{{ solution.message }}</p>
          <div v-if="solution.values" class="solution-values">
            <span
              v-for="(value, j) in solution.values.slice(0, variableCount)"
              :key="j"
              >x<sub>{{ j + 1 }}</sub> =
              <strong>{{ format(value) }}</strong></span
            >
          </div>
        </div>
        <div v-if="solution.objective" class="optimum">
          <span>f{{ problem.direction === 'max' ? 'max' : 'min' }}</span
          ><strong>{{ format(solution.objective) }}</strong>
        </div>
      </div>
      <details class="preparation-card" open>
        <summary>Приведение к каноническому виду</summary>
        <p class="original-function">
          f(x) = {{ objectiveText }} → {{ problem.direction }}
        </p>
        <ul>
          <li v-for="line in solution.preparation" :key="line">{{ line }}</li>
        </ul>
        <div class="canonical-equations">
          <p v-for="(line, i) in solution.canonical" :key="i">{{ line }}</p>
          <p>Все переменные ≥ 0.</p>
        </div>
      </details>
      <div class="solution-toolbar">
        <div class="segmented">
          <button
            :class="{ selected: showAll }"
            :aria-pressed="showAll"
            @click="showAll = true"
          >
            Все таблицы</button
          ><button
            :class="{ selected: !showAll }"
            :aria-pressed="!showAll"
            @click="showAll = false"
          >
            По шагам
          </button>
        </div>
        <label class="decimal-switch"
          ><input v-model="decimal" type="checkbox" /> Десятичные числа</label
        >
      </div>
      <p v-if="decimal" class="rounding-note">
        Показаны приближённые значения, округлённые до 6 знаков. Расчёт и выбор
        ведущего элемента выполняются в точных дробях.
      </p>
      <div v-if="!showAll" class="step-navigation">
        <button
          class="secondary-button"
          :disabled="selectedStep === 0"
          @click="selectedStep--"
        >
          Предыдущий</button
        ><label
          >Таблица
          <select v-model="selectedStep" aria-label="Номер симплекс-таблицы">
            <option v-for="(_, i) in solution.steps" :key="i" :value="i">
              {{ i + 1 }} из {{ solution.steps.length }}
            </option>
          </select></label
        ><button
          class="secondary-button"
          :disabled="selectedStep === solution.steps.length - 1"
          @click="selectedStep++"
        >
          Следующий
        </button>
      </div>
      <SimplexTable
        v-for="{ step, index } in visibleSteps"
        :key="index"
        :step="step"
        :index="index"
        :decimal="decimal"
      />
      <p class="table-legend">
        <span class="legend-square"></span>Ведущая строка и столбец
        <span class="legend-square dark"></span>Ведущий элемент · «—» означает,
        что отношение не рассматривается.
      </p>
    </section>
    <div v-else class="empty-result">
      <span aria-hidden="true">▦</span>
      <div>
        <h3>Здесь появится ход решения</h3>
        <p>Заполните условие или выберите пример и нажмите «Решить задачу».</p>
      </div>
    </div>
  </main>

  <main v-else class="page-container theory-page">
    <p class="eyebrow">Краткий конспект · по учебному пособию</p>
    <h1>Как работает<br /><span>симплекс-метод</span></h1>
    <p class="intro-description">
      Метод последовательно переходит от одного опорного плана к другому,
      улучшая значение целевой функции.
    </p>
    <article class="theory-card">
      <h2>Канонический вид и начальный базис</h2>
      <p>
        Задачу приводим к виду: f(x) = Σ cjxj → max, Ax = b, x ≥ 0 и b ≥ 0.
        Минимизацию заменяем максимизацией −f. При отрицательной правой части
        умножаем ограничение на −1, меняя направление неравенства.
      </p>
      <p>
        Для ограничения ≤ добавляем неотрицательную переменную, для ≥ —
        вычитаем. Единичные столбцы образуют начальный базис. Если столбца не
        хватает, вводим искусственную переменную.
      </p>
      <h2>Оценки и критерий оптимальности</h2>
      <div class="theory-formula">Δj = Σ Cбаз,i · aij − cj</div>
      <p>
        В таблицах используется соглашение из пособия: для задачи максимизации
        все оценки Δj ≥ 0 означают оптимальность текущего плана. В столбце A₀
        строки оценок записано значение целевой функции.
      </p>
      <h2>Выбор ведущего элемента</h2>
      <p>
        Берём столбец с наименьшей отрицательной оценкой. Для его положительных
        элементов вычисляем отношения θi = bi / ais. Строка с минимальным
        отношением покидает базис; пересечение выбранных строки и столбца —
        ведущий элемент.
      </p>
      <div class="theory-formula">
        Rr′ = Rr / ars<br />Ri′ = Ri − ais · Rr′, i ≠ r
      </div>
      <p>
        При равных отношениях выбираем строку с наименьшим индексом базисной
        переменной. Если базис повторяется, переходим на правило Бланда:
        выбираем также входящий столбец с наименьшим индексом. Это предотвращает
        зацикливание в точной арифметике.
      </p>
      <h2>Искусственный базис: М-метод</h2>
      <div class="theory-formula">F = f − MΣ yk → max<br />Δj = Δ′j + MΔ″j</div>
      <p>
        Искусственные переменные yk помогают получить начальный допустимый план
        вспомогательной задачи. M — символически большое положительное число:
        сначала сравниваем Δ″, затем Δ′. В таблицах обе части показаны отдельно.
      </p>
      <p>
        Когда минимальная сумма искусственных переменных равна нулю, выводим их
        из базиса и удаляем столбцы. Нулевая искусственная переменная может
        оставаться базисной: её заменяем через ненулевой элемент или удаляем
        избыточную строку 0 = 0. Если минимальная сумма положительна, исходная
        задача несовместна.
      </p>
      <h2>Когда оптимума нет</h2>
      <p>
        Если у отрицательной оценки все элементы соответствующего столбца
        неположительны, целевая функция не ограничена в направлении оптимизации.
        Несовместность ограничений — другой исход: в этом случае допустимых
        планов вообще нет.
      </p>
      <h2>Точность и границы калькулятора</h2>
      <p>
        Все переменные считаются неотрицательными и непрерывными. Свободную
        переменную можно вручную заменить разностью двух неотрицательных.
        Вводятся целые числа, десятичные с точкой или запятой и обыкновенные
        дроби. Вычисления выполняются точно на рациональных числах, без
        подстановки численного M.
      </p>
      <p>
        Размеры задаются отдельно: от 1 до 100 переменных и ограничений. Для
        учебного просмотра установлен предел в 300 переходов; при его достижении
        калькулятор честно сообщает, что оптимальность не установлена. Большие
        таблицы и длинные дроби требуют больше времени.
      </p>
      <div class="source-note">
        <strong>Источник</strong>
        <p>
          «Пособие ММиМИО_18.11.2022», раздел 2, с. 15–22; раздел 3, с. 23–27.
          Примеры 2.1 и 3.1 доступны в калькуляторе.
        </p>
      </div>
      <button class="primary-button" @click="tab = 'calculator'">
        Перейти к расчёту
      </button>
    </article>
  </main>
  <footer class="site-footer">
    <span
      >симплекс <span class="footer-dot">/</span> Учиться, понимая каждый
      шаг</span
    ><span>Vue 3 + TypeScript · Учебный проект</span>
  </footer>
</template>
