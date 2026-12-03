import fontUrl from '../assets/DejaVuSans.ttf?url'
import type { Problem, Solution } from '../math/simplex.ts'
import { createSolutionPdf } from './solutionPdf.ts'

let cachedFont: string | undefined

async function loadFont(): Promise<string> {
  if (cachedFont) return cachedFont
  const response = await fetch(fontUrl)
  if (!response.ok) throw new Error('Не удалось загрузить шрифт PDF.')
  const bytes = new Uint8Array(await response.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  cachedFont = btoa(binary)
  return cachedFont
}

export async function downloadSolutionPdf(
  problem: Problem,
  solution: Solution,
  decimal: boolean,
): Promise<void> {
  const font = await loadFont()
  // Yield once so the button's loading state is painted before PDF generation.
  await new Promise((resolve) => setTimeout(resolve, 0))
  const doc = createSolutionPdf(problem, solution, font, decimal)
  await doc.save('simplex-solution.pdf', { returnPromise: true })
}
