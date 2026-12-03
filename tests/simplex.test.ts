import test from 'node:test'
import assert from 'node:assert/strict'
import { Q, ZERO, ONE } from '../src/math/fraction.ts'
import { solve, costText } from '../src/math/simplex.ts'
import type { Problem, Solution, Relation } from '../src/math/simplex.ts'
import { examples } from '../src/examples.ts'

function problem(
  c: (number | string)[],
  a: (number | string)[][],
  b: (number | string)[],
  relations?: Relation[],
  direction: 'max' | 'min' = 'max',
): Problem {
  return {
    direction,
    objective: c.map(String),
    constraints: a.map((row, i) => ({
      coefficients: row.map(String),
      rhs: String(b[i]),
      relation: relations?.[i] ?? '<=',
    })),
  }
}

function checkTables(result: Solution) {
  for (const step of result.steps) {
    for (const [i, row] of step.rows.entries()) {
      assert.ok(step.rhs[i].n >= 0n, 'Each tableau remains feasible')
      step.basis.forEach((j, k) =>
        assert.equal(
          row[j].toString(),
          i === k ? '1' : '0',
          'Basis is identity',
        ),
      )
    }
    step.delta.forEach((d, j) => {
      for (const part of ['constant', 'm'] as const) {
        const expected = step.rows
          .reduce(
            (s, row, i) => s.add(step.costs[step.basis[i]][part].mul(row[j])),
            ZERO,
          )
          .sub(step.costs[j][part])
        assert.equal(
          d[part].toString(),
          expected.toString(),
          'Reduced cost matches basis',
        )
      }
    })
  }
}

function checkOptimal(p: Problem, expected?: string): Solution {
  const result = solve(p)
  assert.equal(result.status, 'optimal')
  if (expected !== undefined)
    assert.equal(result.objective?.toString(), expected)
  const x = result.values!.slice(0, p.objective.length)
  x.forEach((v) => assert.ok(v.n >= 0n))
  for (const row of p.constraints) {
    const lhs = row.coefficients.reduce(
      (s, c, j) => s.add(Q.parse(c).mul(x[j])),
      ZERO,
    )
    const comparison = lhs.cmp(Q.parse(row.rhs))
    assert.ok(
      row.relation === '='
        ? comparison === 0
        : row.relation === '<='
          ? comparison <= 0
          : comparison >= 0,
      'Original constraint satisfied',
    )
  }
  const objective = p.objective.reduce(
    (s, c, j) => s.add(Q.parse(c).mul(x[j])),
    ZERO,
  )
  assert.equal(objective.toString(), result.objective!.toString())
  checkTables(result)
  return result
}

test('exact fractions, signed denominators and decimal parsing', () => {
  assert.equal(Q.parse('0,1').add(Q.parse('0.2')).toString(), '3/10')
  assert.equal(Q.parse('−6 / -8').toString(), '3/4')
  assert.equal(Q.parse('+.25').toString(), '1/4')
  assert.equal(Q.parse('2/3').div(Q.parse('4/9')).toString(), '3/2')
  assert.equal(Q.parse('1/3').decimal(), '0.333333')
  assert.equal(Q.parse('-2/3').decimal(), '−0.666667')
  assert.equal(Q.parse('100').decimal(), '100')
  assert.equal(Q.parse('0').decimal(), '0')
  assert.equal(
    Q.parse('999999999999999999999').decimal(),
    '999999999999999999999',
  )
  for (const raw of ['', ' ', '1/0', 'NaN', 'Infinity', '1e3', '2//3', '1,2.3'])
    assert.throws(() => Q.parse(raw))
})

test('textbook 2.1: all three tableaux, pivots and exact values', () => {
  const result = checkOptimal(examples[0].problem, '74')
  assert.deepEqual(result.values!.map(String), ['3', '8', '34', '0', '0'])
  assert.equal(result.usedArtificial, false)
  assert.equal(result.steps.length, 3)
  assert.equal(result.steps[0].entering, 1)
  assert.equal(result.steps[0].leaving, 2)
  assert.deepEqual(result.steps[1].rhs.map(String), ['18', '30', '3'])
  assert.equal(result.steps[1].delta[0].constant.toString(), '-53/3')
  assert.equal(result.steps[2].delta[3].constant.toString(), '53/30')
})

test('textbook 3.1: symbolic M and all transitions match the guide', () => {
  const result = checkOptimal(examples[1].problem, '15')
  assert.deepEqual(result.values!.map(String), ['1', '0', '3', '0', '3'])
  assert.equal(result.usedArtificial, true)
  assert.equal(result.pivots, 4)
  assert.deepEqual(result.steps[0].basis, [5, 3, 6])
  assert.deepEqual(
    result.steps[0].variables.map((v) => v.name),
    ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7'],
  )
  assert.ok(result.canonical[0].includes('x6'))
  assert.ok(result.canonical[2].includes('x7'))
  assert.deepEqual(
    result.steps[0].delta.map((d) => String(d.m)),
    ['-2', '-3', '-1', '0', '-1', '0', '0'],
  )
  assert.equal(costText(result.steps[0].value), '-8M − 11')
  const pivots = result.steps.filter((s) => s.leaving !== undefined)
  assert.deepEqual(
    pivots.map((s) => s.variables[s.entering!].name),
    ['x2', 'x1', 'x3', 'x5'],
  )
  assert.deepEqual(pivots[2].rhs.map(String), ['12/5', '21/5', '2/5'])
})

test('minimization with mixed constraints and fractions', () => {
  const result = checkOptimal(examples[2].problem, '5/2')
  assert.deepEqual(result.values!.slice(0, 2).map(String), ['3', '1'])
})

test('negative RHS is normalized with inequality reversal', () => {
  checkOptimal(problem([1], [[-1], [1]], [-2, 5]), '5')
  checkOptimal(problem([1], [[-1]], [-2], ['>=']), '2')
  checkOptimal(problem([1], [[-1]], [-2], ['=']), '2')
})

test('infeasible constraints, including an unrelated unbounded objective', () => {
  for (const p of [
    problem([1], [[1], [1]], [2, 1], ['>=', '<=']),
    problem(
      [0, 1],
      [
        [1, 0],
        [1, 0],
      ],
      [2, 1],
      ['>=', '<='],
    ),
    problem([1], [[0]], [1], ['=']),
  ]) {
    const result = solve(p)
    assert.equal(result.status, 'infeasible')
    checkTables(result)
  }
})

test('unbounded maximization and minimization after establishing feasibility', () => {
  for (const p of [
    problem([1, 1], [[1, -1]], [2]),
    problem([-1], [[1]], [1], ['>='], 'min'),
    problem([1, 1], [[1, -1]], [0], ['=']),
  ]) {
    const result = solve(p)
    assert.equal(result.status, 'unbounded')
    checkTables(result)
  }
})

test('zero artificial basic variables and redundant equalities are removed', () => {
  const redundant = checkOptimal(
    problem(
      [1, 1],
      [
        [1, 1],
        [2, 2],
      ],
      [2, 4],
      ['=', '='],
    ),
    '2',
  )
  assert.ok(redundant.steps.some((s) => s.explanation.includes('избыточное')))
  const cleanup = checkOptimal(problem([0], [[-1]], [0], ['=']), '0')
  assert.ok(
    cleanup.steps.some((s) => s.explanation.includes('осталась в базисе')),
  )
  checkOptimal(problem([-1], [[0]], [0], ['=']), '0')
})

test('degenerate zero-ratio pivot and cycling example terminate', () => {
  checkOptimal(
    problem(
      [1, 1],
      [
        [1, 0],
        [1, 1],
      ],
      [0, 2],
    ),
    '2',
  )
  const cycling = checkOptimal(
    problem(
      [10, -57, -9, -24],
      [
        ['1/2', '-11/2', '-5/2', 9],
        ['1/2', '-3/2', '-1/2', 1],
        [1, 0, 0, 0],
      ],
      [0, 0, 1],
    ),
    '1',
  )
  assert.ok(cycling.pivots < 30)
})

test('zero objective, alternate optima and single variable', () => {
  checkOptimal(problem([0, 0], [[1, 1]], [4]), '0')
  checkOptimal(problem([1, 1], [[1, 1]], [4]), '4')
  checkOptimal(problem(['1/3'], [[2]], [1]), '1/6')
})

test('iteration limit is distinct from mathematical failure', () => {
  const result = solve(examples[0].problem, 0)
  assert.equal(result.status, 'limit')
  assert.equal(result.objective, undefined)
  assert.equal(result.steps.length, 1)
})

test('arbitrary dimensions beyond shortcut buttons', () => {
  const n = 8
  checkOptimal(
    problem(
      Array(n).fill(1),
      Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
      ),
      Array(n).fill(2),
    ),
    '16',
  )
})

test('input errors identify their location', () => {
  assert.throws(() => solve(problem(['1/0'], [[1]], [2])), /Коэффициент c1/)
  assert.throws(() => solve(problem([1], [['']], [2])), /Ограничение 1, x1/)
  assert.throws(() => solve(problem([1], [[1]], ['bad'])), /Правая часть/)
  assert.throws(() => solve(problem([], [[]], [1])), /хотя бы/)
  assert.throws(() => solve(problem([1, 2], [[1]], [1])), /число коэффициентов/)
})

// Independent reference for bounded 2D problems: enumerate all vertex pairs.
test('100 deterministic bounded problems agree with vertex enumeration', () => {
  let state = 8261
  const random = (max: number) => {
    state = (1664525 * state + 1013904223) >>> 0
    return state % max
  }
  for (let sample = 0; sample < 100; sample++) {
    const c = [random(11) - 5, random(11) - 5]
    const a = [
      [1, 0],
      [0, 1],
      ...Array.from({ length: 3 }, () => [random(11) - 5, random(11) - 5]),
    ]
    const b = [
      random(6) + 1,
      random(6) + 1,
      ...Array.from({ length: 3 }, () => random(8)),
    ]
    const boundaries = [...a.map((r, i) => [...r, b[i]]), [1, 0, 0], [0, 1, 0]]
    let best = ZERO
    for (let i = 0; i < boundaries.length; i++)
      for (let j = i + 1; j < boundaries.length; j++) {
        const [a1, a2, b1] = boundaries[i],
          [d1, d2, b2] = boundaries[j]
        const det = a1 * d2 - a2 * d1
        if (!det) continue
        const x = new Q(b1 * d2 - a2 * b2, det),
          y = new Q(a1 * b2 - b1 * d1, det)
        if (
          x.n < 0n ||
          y.n < 0n ||
          a.some(
            (r, k) =>
              new Q(r[0]).mul(x).add(new Q(r[1]).mul(y)).cmp(new Q(b[k])) > 0,
          )
        )
          continue
        const value = new Q(c[0]).mul(x).add(new Q(c[1]).mul(y))
        if (value.cmp(best) > 0) best = value
      }
    checkOptimal(problem(c, a, b), best.toString())
  }
})

test('150 mixed-sign problems match independent enumeration, including infeasibility', () => {
  let state = 2026
  const random = (max: number) => {
    state = (1664525 * state + 1013904223) >>> 0
    return state % max
  }
  for (let sample = 0; sample < 150; sample++) {
    const c = [random(11) - 5, random(11) - 5]
    const a = [
      [1, 0],
      [0, 1],
      ...Array.from({ length: 4 }, () => [random(9) - 4, random(9) - 4]),
    ]
    const b = [6, 6, ...Array.from({ length: 4 }, () => random(13) - 6)]
    const relations: Relation[] = [
      '<=',
      '<=',
      ...Array.from(
        { length: 4 },
        () => (['<=', '>=', '='] as Relation[])[random(3)],
      ),
    ]
    const direction = sample % 2 ? 'min' : 'max'
    const boundaries = [...a.map((r, i) => [...r, b[i]]), [1, 0, 0], [0, 1, 0]]
    let best: Q | undefined
    for (let i = 0; i < boundaries.length; i++)
      for (let j = i + 1; j < boundaries.length; j++) {
        const [a1, a2, b1] = boundaries[i],
          [d1, d2, b2] = boundaries[j]
        const det = a1 * d2 - a2 * d1
        if (!det) continue
        const x = new Q(b1 * d2 - a2 * b2, det),
          y = new Q(a1 * b2 - b1 * d1, det)
        if (
          x.n < 0n ||
          y.n < 0n ||
          a.some((r, k) => {
            const cmp = new Q(r[0])
              .mul(x)
              .add(new Q(r[1]).mul(y))
              .cmp(new Q(b[k]))
            return relations[k] === '='
              ? cmp !== 0
              : relations[k] === '<='
                ? cmp > 0
                : cmp < 0
          })
        )
          continue
        const value = new Q(c[0]).mul(x).add(new Q(c[1]).mul(y))
        if (
          !best ||
          (direction === 'max' ? value.cmp(best) > 0 : value.cmp(best) < 0)
        )
          best = value
      }
    const p = problem(c, a, b, relations, direction)
    if (best) checkOptimal(p, best.toString())
    else {
      const result = solve(p)
      assert.equal(result.status, 'infeasible', JSON.stringify(p))
      checkTables(result)
    }
  }
})
