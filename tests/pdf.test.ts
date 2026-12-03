import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createSolutionPdf } from '../src/pdf/solutionPdf.ts'
import { examples } from '../src/examples.ts'
import { solve } from '../src/math/simplex.ts'
import type { Problem } from '../src/math/simplex.ts'

const font = readFileSync(
  new URL('../src/assets/DejaVuSans.ttf', import.meta.url),
).toString('base64')

test('PDF exports every step and embeds the Cyrillic font', () => {
  const problem = examples[0].problem
  const solution = solve(problem)
  const doc = createSolutionPdf(problem, solution, font)
  const pdf = doc.output()
  assert.ok(pdf.startsWith('%PDF-'))
  assert.ok(pdf.includes('/FontFile2'))
  assert.ok(pdf.includes('%%EOF'))
  assert.equal(doc.getNumberOfPages(), solution.steps.length + 1)
})

test('wide PDF tables continue on additional pages instead of being clipped', () => {
  const problem: Problem = {
    direction: 'max',
    objective: Array(40).fill('0'),
    constraints: [
      { coefficients: Array(40).fill('1'), relation: '<=', rhs: '1' },
    ],
  }
  const solution = solve(problem)
  const doc = createSolutionPdf(problem, solution, font)
  assert.equal(solution.steps.length, 1)
  assert.ok(doc.getNumberOfPages() >= 6)
})

test('PDF handles nonoptimal results and decimal display', () => {
  const problem: Problem = {
    direction: 'max',
    objective: ['1'],
    constraints: [
      { coefficients: ['1'], relation: '<=', rhs: '1/3' },
      { coefficients: ['1'], relation: '>=', rhs: '2/3' },
    ],
  }
  const solution = solve(problem)
  assert.equal(solution.status, 'infeasible')
  const doc = createSolutionPdf(problem, solution, font, true)
  assert.ok(doc.getNumberOfPages() >= solution.steps.length + 1)
})
