import { Q, ZERO, ONE } from './fraction.ts'

export type Relation = '<=' | '>=' | '='
export interface Problem {
  direction: 'max' | 'min'
  objective: string[]
  constraints: { coefficients: string[]; relation: Relation; rhs: string }[]
}
export interface Variable {
  name: string
  kind: 'original' | 'slack' | 'surplus' | 'artificial'
}
export const vectorName = (variable: Variable): string =>
  `A${variable.name.slice(1)}`

export interface Cost {
  constant: Q
  m: Q
}
export interface Step {
  title: string
  explanation: string
  variables: Variable[]
  costs: Cost[]
  rows: Q[][]
  rhs: Q[]
  basis: number[]
  delta: Cost[]
  value: Cost
  artificial: boolean
  entering?: number
  leaving?: number
  ratios?: (Q | null)[]
  operations?: string[]
}
export interface Solution {
  status: 'optimal' | 'infeasible' | 'unbounded' | 'limit'
  message: string
  steps: Step[]
  preparation: string[]
  canonical: string[]
  variables: Variable[]
  values?: Q[]
  objective?: Q
  pivots: number
  usedArtificial: boolean
}

export function expression(coefficients: Q[], names: string[]): string {
  const terms = coefficients.flatMap((v, i) => {
    if (v.zero) return []
    const magnitude = v.n < 0n ? v.neg() : v
    return [
      {
        negative: v.n < 0n,
        text: `${magnitude.cmp(ONE) === 0 ? '' : magnitude.toString() + '·'}${names[i]}`,
      },
    ]
  })
  return (
    terms
      .map(
        (t, i) => `${t.negative ? (i ? ' − ' : '−') : i ? ' + ' : ''}${t.text}`,
      )
      .join('') || '0'
  )
}

export function costText(c: Cost, decimal = false): string {
  const fmt = (q: Q) => (decimal ? q.decimal() : q.toString())
  if (c.m.zero) return fmt(c.constant)
  const m =
    c.m.cmp(ONE) === 0 ? 'M' : c.m.cmp(ONE.neg()) === 0 ? '−M' : `${fmt(c.m)}M`
  return (
    m +
    (c.constant.zero
      ? ''
      : c.constant.n < 0n
        ? ` − ${fmt(c.constant.neg())}`
        : ` + ${fmt(c.constant)}`)
  )
}

const compare = (a: Cost, b: Cost) => a.m.cmp(b.m) || a.constant.cmp(b.constant)
const zeroCost = (): Cost => ({ constant: ZERO, m: ZERO })

export function solve(problem: Problem, maxPivots = 300): Solution {
  const n = problem.objective.length
  if (!n || !problem.constraints.length)
    throw new Error('Нужны хотя бы одна переменная и одно ограничение.')
  if (!['min', 'max'].includes(problem.direction))
    throw new Error('Некорректное направление оптимизации.')
  const parse = (raw: string, label: string) => {
    try {
      return Q.parse(raw)
    } catch (e) {
      throw new Error(`${label}: ${(e as Error).message}`)
    }
  }
  const originalCosts = problem.objective.map((v, j) =>
    parse(v, `Коэффициент c${j + 1}`),
  )
  let variables: Variable[] = originalCosts.map((_, j) => ({
    name: `x${j + 1}`,
    kind: 'original',
  }))
  const preparation: string[] = []
  if (problem.direction === 'min')
    preparation.push(
      'Минимизацию заменяем максимизацией F = −f. В ответе возвращаем знак исходной функции.',
    )
  let rows: Q[][] = [],
    rhs: Q[] = []
  const relations: Relation[] = []
  for (const [i, constraint] of problem.constraints.entries()) {
    if (constraint.coefficients.length !== n)
      throw new Error(`В ограничении ${i + 1} неверное число коэффициентов.`)
    if (!['<=', '>=', '='].includes(constraint.relation))
      throw new Error(`В ограничении ${i + 1} неверный знак.`)
    let row = constraint.coefficients.map((s, j) =>
      parse(s, `Ограничение ${i + 1}, x${j + 1}`),
    )
    let b = parse(constraint.rhs, `Правая часть ограничения ${i + 1}`)
    let relation = constraint.relation
    if (b.n < 0n) {
      row = row.map((v) => v.neg())
      b = b.neg()
      relation = relation === '<=' ? '>=' : relation === '>=' ? '<=' : '='
      preparation.push(
        `Ограничение ${i + 1}: правая часть отрицательна. Умножаем строку на −1${relation === '=' ? '.' : ' и меняем знак неравенства.'}`,
      )
    }
    rows.push(row)
    rhs.push(b)
    relations.push(relation)
  }
  const addColumn = (
    row: number,
    value: Q,
    kind: Variable['kind'],
    name: string,
  ) => {
    const index = variables.length
    variables.push({ name, kind })
    rows.forEach((r, i) => r.push(i === row ? value : ZERO))
    return index
  }
  relations.forEach((sign, i) => {
    if (sign === '=') return
    const name = `x${variables.length + 1}`
    addColumn(
      i,
      sign === '<=' ? ONE : ONE.neg(),
      sign === '<=' ? 'slack' : 'surplus',
      name,
    )
    preparation.push(
      `Ограничение ${i + 1}: ${sign === '<=' ? 'добавляем' : 'вычитаем'} неотрицательную переменную ${name}, заменяем неравенство равенством.`,
    )
  })
  let basis = rows.map((_, i) =>
    variables.findIndex((_, j) =>
      rows.every((r, k) => r[j].cmp(k === i ? ONE : ZERO) === 0),
    ),
  )
  let artificialCount = 0
  basis.forEach((column, i) => {
    if (column !== -1) return
    const name = `x${variables.length + 1}`
    artificialCount++
    basis[i] = addColumn(i, ONE, 'artificial', name)
    preparation.push(
      `Ограничение ${i + 1}: нет единичного базисного столбца. Вводим искусственную переменную ${name} с коэффициентом −M в целевой функции.`,
    )
  })
  const canonical = rows.map(
    (r, i) =>
      `${expression(
        r,
        variables.map((v) => v.name),
      )} = ${rhs[i]}`,
  )
  preparation.push(
    `Начальный базис: ${basis.map((j) => vectorName(variables[j])).join(', ')}. Все переменные неотрицательны.`,
  )
  let costs: Cost[] = variables.map((v, j) => ({
    constant:
      j < n
        ? problem.direction === 'max'
          ? originalCosts[j]
          : originalCosts[j].neg()
        : ZERO,
    m: v.kind === 'artificial' ? ONE.neg() : ZERO,
  }))
  if (artificialCount)
    preparation.push(
      `Вспомогательная функция: ${expression(
        costs.map((c) => c.constant),
        variables.map((v) => v.name),
      )} − M·(${variables
        .filter((v) => v.kind === 'artificial')
        .map((v) => v.name)
        .join(' + ')}) → max. M сравнивается символически.`,
    )
  let artificial = artificialCount > 0
  const steps: Step[] = []
  let pivots = 0,
    bland = false
  const visited = new Set<string>()
  const snapshot = (title: string, explanation: string): Step => {
    const delta = costs.map((c, j) => ({
      constant: rows
        .reduce(
          (sum, row, i) => sum.add(costs[basis[i]].constant.mul(row[j])),
          ZERO,
        )
        .sub(c.constant),
      m: rows
        .reduce((sum, row, i) => sum.add(costs[basis[i]].m.mul(row[j])), ZERO)
        .sub(c.m),
    }))
    const value = {
      constant: rhs.reduce(
        (sum, b, i) => sum.add(costs[basis[i]].constant.mul(b)),
        ZERO,
      ),
      m: rhs.reduce((sum, b, i) => sum.add(costs[basis[i]].m.mul(b)), ZERO),
    }
    const step: Step = {
      title,
      explanation,
      variables: [...variables],
      costs: [...costs],
      rows: rows.map((r) => [...r]),
      rhs: [...rhs],
      basis: [...basis],
      delta,
      value,
      artificial,
    }
    steps.push(step)
    return step
  }
  const finish = (status: Solution['status'], message: string): Solution => ({
    status,
    message,
    steps,
    preparation,
    canonical,
    variables,
    pivots,
    usedArtificial: artificialCount > 0,
  })
  const pivot = (step: Step, entering: number, leaving: number) => {
    step.entering = entering
    step.leaving = leaving
    const p = rows[leaving][entering]
    step.operations = [
      `R${leaving + 1}′ = R${leaving + 1} / (${p})`,
      ...rows.flatMap((r, i) =>
        i === leaving || r[entering].zero
          ? []
          : [`R${i + 1}′ = R${i + 1} − (${r[entering]}) · R${leaving + 1}′`],
      ),
    ]
    const normalized = rows[leaving].map((v) => v.div(p)),
      b = rhs[leaving].div(p)
    rows = rows.map((r, i) =>
      i === leaving
        ? normalized
        : r.map((v, j) => v.sub(r[entering].mul(normalized[j]))),
    )
    rhs = rhs.map((v, i) =>
      i === leaving ? b : v.sub(step.rows[i][entering].mul(b)),
    )
    basis[leaving] = entering
    pivots++
  }

  while (true) {
    const step = snapshot(
      steps.length === 0
        ? 'Начальная симплекс-таблица'
        : `Таблица после ${pivots} ${pivots === 1 ? 'перехода' : 'переходов'}`,
      '',
    )
    if (artificial && step.delta.every((d) => d.m.n >= 0n)) {
      const sum = rhs.reduce(
        (s, b, i) => (variables[basis[i]].kind === 'artificial' ? s.add(b) : s),
        ZERO,
      )
      if (!sum.zero) {
        step.explanation = `Минимальная сумма искусственных переменных равна ${sum} > 0. Обнулить их невозможно.`
        return finish(
          'infeasible',
          'Допустимых решений нет: ограничения несовместны.',
        )
      }
      const artificialRow = basis.findIndex(
        (j) => variables[j].kind === 'artificial',
      )
      if (artificialRow !== -1) {
        const entering = variables.findIndex(
          (v, j) =>
            v.kind !== 'artificial' &&
            !basis.includes(j) &&
            !rows[artificialRow][j].zero,
        )
        if (entering !== -1) {
          if (pivots >= maxPivots) {
            step.explanation = 'Достигнут лимит переходов.'
            return finish(
              'limit',
              'Достигнут лимит итераций. Оптимальность не установлена.',
            )
          }
          step.explanation = `Искусственная переменная ${variables[basis[artificialRow]].name} равна нулю, но осталась в базисе. Выводим её через ненулевой элемент; допустимость сохраняется, поскольку правая часть равна нулю.`
          pivot(step, entering, artificialRow)
        } else {
          step.explanation = `Строка ${artificialRow + 1} после исключения искусственных переменных имеет вид 0 = 0. Удаляем избыточное ограничение.`
          rows.splice(artificialRow, 1)
          rhs.splice(artificialRow, 1)
          basis.splice(artificialRow, 1)
        }
        continue
      }
      step.title = 'Искусственный базис исключён'
      step.explanation =
        'Все искусственные переменные равны нулю и выведены из базиса. Удаляем их столбцы и строку Δ″. Продолжаем с исходной целевой функцией (с учётом замены знака при min).'
      const keep = variables.flatMap((v, j) =>
        v.kind === 'artificial' ? [] : [j],
      )
      rows = rows.map((r) => keep.map((j) => r[j]))
      basis = basis.map((j) => keep.indexOf(j))
      costs = keep.map((j) => costs[j])
      variables = keep.map((j) => variables[j])
      artificial = false
      visited.clear()
      continue
    }
    const candidates = step.delta.flatMap((d, j) =>
      !basis.includes(j) && compare(d, zeroCost()) < 0 ? [j] : [],
    )
    if (!candidates.length) {
      step.explanation = 'Все оценки Δj ≥ 0. Текущий опорный план оптимален.'
      const values = variables.map((_, j) => {
        const i = basis.indexOf(j)
        return i < 0 ? ZERO : rhs[i]
      })
      const objective = originalCosts.reduce(
        (s, c, j) => s.add(c.mul(values[j])),
        ZERO,
      )
      return {
        ...finish('optimal', 'Оптимальный план найден.'),
        values,
        objective,
      }
    }
    const signature = basis.join(',')
    if (visited.has(signature)) bland = true
    visited.add(signature)
    // Detect an unbounded improving direction before applying the ratio test.
    // An unbounded ordinary part of the M-objective does not prove that the
    // original constraints are feasible. Establish feasibility before reporting it.
    const unbounded = artificial
      ? undefined
      : candidates.find((j) => rows.every((r) => r[j].n <= 0n))
    if (unbounded !== undefined) {
      step.entering = unbounded
      step.explanation = `Оценка столбца ${variables[unbounded].name} отрицательна, а все его элементы ≤ 0. Ведущей строки нет: целевую функцию можно улучшать неограниченно.`
      return finish(
        'unbounded',
        `Целевая функция не ограничена ${problem.direction === 'max' ? 'сверху' : 'снизу'} на допустимом множестве.`,
      )
    }
    if (pivots >= maxPivots) {
      step.explanation = 'Достигнут лимит переходов.'
      return finish(
        'limit',
        'Достигнут лимит итераций. Оптимальность не установлена.',
      )
    }
    const entering = bland
      ? candidates[0]
      : candidates.reduce((best, j) =>
          compare(step.delta[j], step.delta[best]) < 0 ? j : best,
        )
    const ratios = rows.map((r, i) =>
      r[entering].n > 0n ? rhs[i].div(r[entering]) : null,
    )
    const eligible = ratios.flatMap((v, i) => (v === null ? [] : [i]))
    const leaving = eligible.reduce((best, i) => {
      const cmp = ratios[i]!.cmp(ratios[best]!)
      return cmp < 0 || (cmp === 0 && basis[i] < basis[best]) ? i : best
    })
    step.ratios = ratios
    step.explanation = `${bland ? 'Повтор базиса: применяем правило Бланда и выбираем первый столбец с отрицательной оценкой.' : 'Выбираем наименьшую отрицательную оценку' + (artificial ? ', сравнивая сначала коэффициент при M, затем обычную часть.' : '.')} В базис входит ${variables[entering].name}, выходит ${variables[basis[leaving]].name}. Минимальное допустимое отношение θ = ${ratios[leaving]}. Ведущий элемент: ${rows[leaving][entering]}.`
    pivot(step, entering, leaving)
  }
}
