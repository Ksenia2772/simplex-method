import type { Problem } from './math/simplex.ts'

export const examples: { title: string; caption: string; problem: Problem }[] =
  [
    {
      title: 'Пример 2.1',
      caption: 'Обычный симплекс-метод · с. 19–22',
      problem: {
        direction: 'max',
        objective: ['6', '7'],
        constraints: [
          { coefficients: ['3', '-5'], relation: '<=', rhs: '3' },
          { coefficients: ['5', '3'], relation: '<=', rhs: '39' },
          { coefficients: ['-5', '3'], relation: '<=', rhs: '9' },
        ],
      },
    },
    {
      title: 'Пример 3.1',
      caption: 'Искусственный базис · с. 25–27',
      problem: {
        direction: 'max',
        objective: ['6', '-1', '2', '-1', '1'],
        constraints: [
          { coefficients: ['-1', '1', '1', '0', '0'], relation: '=', rhs: '2' },
          { coefficients: ['5', '2', '1', '1', '1'], relation: '=', rhs: '11' },
          { coefficients: ['3', '2', '0', '0', '1'], relation: '=', rhs: '6' },
        ],
      },
    },
    {
      title: 'Минимизация',
      caption: 'Смешанные ограничения и дроби',
      problem: {
        direction: 'min',
        objective: ['1/2', '1'],
        constraints: [
          { coefficients: ['1', '1'], relation: '>=', rhs: '4' },
          { coefficients: ['1', '0'], relation: '<=', rhs: '3' },
        ],
      },
    },
  ]
