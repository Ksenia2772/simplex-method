import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'
import { Q } from '../math/fraction.ts'
import { costText, expression, vectorName } from '../math/simplex.ts'
import type { Problem, Solution } from '../math/simplex.ts'

/** Build from the solution data, not the visible DOM: every step is exported. */
export function createSolutionPdf(
  problem: Problem,
  solution: Solution,
  fontBase64: string,
  decimal = false,
): jsPDF {
  const doc = new jsPDF({
    orientation: 'landscape',
    format: 'a4',
    compress: true,
    putOnlyUsedFonts: true,
  })
  doc.addFileToVFS('DejaVuSans.ttf', fontBase64)
  doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal')
  doc.setFont('DejaVuSans', 'normal')
  doc.setProperties({
    title: 'Симплекс-метод — решение задачи',
    subject: 'Условие, симплекс-таблицы и все шаги решения',
    creator: 'Симплекс',
  })
  const margin = 14
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()
  let y = margin
  const format = (q: Q) => (decimal ? q.decimal() : q.toString())
  const newPage = () => {
    doc.addPage()
    y = margin
  }
  const paragraph = (text: string, size = 10) => {
    doc.setFont('DejaVuSans', 'normal')
    doc.setFontSize(size)
    doc.setTextColor(38, 58, 51)
    const lines: string[] = doc.splitTextToSize(text, width - 2 * margin)
    const lineHeight = size * 0.3528 * 1.5
    for (const line of lines) {
      if (y + lineHeight > height - margin) newPage()
      doc.text(line, margin, y + lineHeight)
      y += lineHeight
    }
    y += 3
  }
  const heading = (text: string) => {
    if (y + 25 > height - margin) newPage()
    paragraph(text, 14)
  }
  const names = problem.objective.map((_, j) => `x${j + 1}`)
  heading('Симплекс-метод')
  paragraph(
    `f(x) = ${expression(problem.objective.map(Q.parse), names)} → ${problem.direction}`,
    12,
  )
  for (const constraint of problem.constraints) {
    const sign =
      constraint.relation === '<='
        ? '≤'
        : constraint.relation === '>='
          ? '≥'
          : '='
    paragraph(
      `${expression(constraint.coefficients.map(Q.parse), names)} ${sign} ${Q.parse(constraint.rhs)}`,
    )
  }
  paragraph('Все переменные неотрицательны.')
  heading('Результат')
  paragraph(solution.message)
  if (solution.values) {
    paragraph(
      solution.values
        .slice(0, names.length)
        .map((v, j) => `${names[j]} = ${format(v)}`)
        .join('; '),
    )
  }
  if (solution.objective)
    paragraph(`f${problem.direction} = ${format(solution.objective)}`, 12)
  paragraph(
    `Переходов: ${solution.pivots}. ${solution.usedArtificial ? 'Использован искусственный базис.' : 'Искусственный базис не требуется.'}`,
  )
  paragraph(
    decimal
      ? 'Числа округлены до 6 знаков. Вычисления выполнены в точных дробях.'
      : 'Все числа приведены в точных дробях.',
  )
  heading('Приведение к каноническому виду')
  solution.preparation.forEach((line) => paragraph(line))
  solution.canonical.forEach((line) => paragraph(line))
  paragraph('Все переменные канонической задачи ≥ 0.')

  solution.steps.forEach((step, index) => {
    newPage()
    heading(`Таблица ${index + 1}. ${step.title}`)
    paragraph(
      step.artificial
        ? 'М-метод · искусственный базис. Δj = Δ′j + MΔ″j.'
        : 'Симплекс-метод. Δj = Σ Cбаз,i · aij − cj.',
      9,
    )
    const head = [
      [
        'cj',
        '',
        '',
        ...step.costs.map((c) => costText(c, decimal)),
        ...(step.ratios ? [''] : []),
      ],
      [
        'Базис',
        'Cбаз',
        'A₀ / b',
        ...step.variables.map(
          (v) =>
            `${v.name} / ${vectorName(v)}${v.kind === 'artificial' ? '\nискусств.' : ''}`,
        ),
        ...(step.ratios ? ['θ = b / a'] : []),
      ],
    ]
    const body = step.rows.map((row, i) => [
      vectorName(step.variables[step.basis[i]]),
      costText(step.costs[step.basis[i]], decimal),
      format(step.rhs[i]),
      ...row.map(format),
      ...(step.ratios
        ? [step.ratios[i] === null ? '—' : format(step.ratios[i]!)]
        : []),
    ])
    body.push([
      step.artificial ? 'Δ′' : 'Δ',
      '',
      format(step.value.constant),
      ...step.delta.map((d) => format(d.constant)),
      ...(step.ratios ? [''] : []),
    ])
    if (step.artificial)
      body.push([
        'Δ″ · M',
        '',
        format(step.value.m),
        ...step.delta.map((d) => format(d.m)),
        ...(step.ratios ? [''] : []),
      ])
    autoTable(doc, {
      startY: y + 2,
      margin: { top: 22, right: margin, bottom: margin + 2, left: margin },
      head,
      body,
      theme: 'grid',
      styles: {
        font: 'DejaVuSans',
        fontStyle: 'normal',
        fontSize: 9,
        cellPadding: 2.5,
        cellWidth: 23,
        overflow: 'linebreak',
        textColor: [38, 58, 51],
        lineColor: [215, 225, 219],
      },
      headStyles: {
        fontStyle: 'normal',
        fillColor: [234, 242, 237],
        textColor: [38, 58, 51],
      },
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 26 },
        2: { cellWidth: 28 },
      },
      rowPageBreak: 'avoid',
      horizontalPageBreak: true,
      horizontalPageBreakRepeat: [0, 1, 2],
      didParseCell(data) {
        if (data.section !== 'body') return
        const row = data.row.index,
          column = data.column.index
        if (row >= step.rows.length)
          data.cell.styles.fillColor = [244, 247, 245]
        const pivotColumn =
          step.entering !== undefined && column === step.entering + 3
        const pivotRow = row < step.rows.length && row === step.leaving
        if (pivotColumn || pivotRow)
          data.cell.styles.fillColor = [230, 240, 232]
        if (pivotColumn && pivotRow) {
          data.cell.styles.fillColor = [53, 98, 72]
          data.cell.styles.textColor = [255, 255, 255]
        }
      },
      didDrawPage(data) {
        if (data.pageNumber > 1) {
          doc.setFont('DejaVuSans', 'normal')
          doc.setFontSize(10)
          doc.setTextColor(38, 58, 51)
          doc.text(`Таблица ${index + 1} (продолжение)`, margin, 14)
        }
        y = (data.cursor?.y ?? y) + 5
      },
    })
    paragraph(step.explanation)
    if (step.operations?.length) {
      heading('Пересчёт строк')
      step.operations.forEach((line) => paragraph(line))
      paragraph(
        'Формулы применяются ко всей строке, включая правую часть. Оценки пересчитываются по формуле Δj = Σ Cбаз,i · aij − cj.',
        9,
      )
    }
  })
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    doc.setFont('DejaVuSans', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 117, 105)
    doc.text(`${page} / ${pages}`, width - margin, height - 6, {
      align: 'right',
    })
  }
  return doc
}
