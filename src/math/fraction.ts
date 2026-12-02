/** Immutable rational numbers: decimal input and every pivot stay exact. */
export class Q {
  readonly n: bigint
  readonly d: bigint

  constructor(n: bigint | number, d: bigint | number = 1n) {
    let a = BigInt(n),
      b = BigInt(d)
    if (b === 0n) throw new Error('Знаменатель не может быть равен нулю.')
    if (b < 0n) {
      a = -a
      b = -b
    }
    let x = a < 0n ? -a : a,
      y = b
    while (y !== 0n) {
      const r = x % y
      x = y
      y = r
    }
    this.n = a / x
    this.d = b / x
  }

  static parse(raw: string): Q {
    const s = raw.trim().replace(/−/g, '-').replace(/,/g, '.')
    if (s.length > 100)
      throw new Error('Число слишком длинное (максимум 100 символов).')
    if (/^[+-]?\d+\s*\/\s*[+-]?\d+$/.test(s)) {
      const [a, b] = s.split('/').map((v) => BigInt(v.trim()))
      return new Q(a, b)
    }
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) {
      throw new Error('Введите число или дробь, например −2, 0,5 или 3/4.')
    }
    const sign = s.startsWith('-') ? -1n : 1n
    const [whole, decimal = ''] = s.replace(/^[+-]/, '').split('.')
    return new Q(
      sign * BigInt((whole || '0') + decimal),
      10n ** BigInt(decimal.length),
    )
  }

  add(q: Q) {
    return new Q(this.n * q.d + q.n * this.d, this.d * q.d)
  }
  sub(q: Q) {
    return new Q(this.n * q.d - q.n * this.d, this.d * q.d)
  }
  mul(q: Q) {
    return new Q(this.n * q.n, this.d * q.d)
  }
  div(q: Q) {
    return new Q(this.n * q.d, this.d * q.n)
  }
  neg() {
    return new Q(-this.n, this.d)
  }
  cmp(q: Q) {
    const v = this.n * q.d - q.n * this.d
    return v < 0n ? -1 : v > 0n ? 1 : 0
  }
  get zero() {
    return this.n === 0n
  }
  toString() {
    return this.d === 1n ? String(this.n) : `${this.n}/${this.d}`
  }
  decimal() {
    const scale = 1000000n
    const rounded =
      ((2n * (this.n < 0n ? -this.n : this.n) * scale) / this.d + 1n) / 2n
    const value =
      `${rounded / scale}.${String(rounded % scale).padStart(6, '0')}`.replace(
        /\.?0+$/,
        '',
      )
    return (this.n < 0n && rounded !== 0n ? '−' : '') + (value || '0')
  }
}

export const ZERO = new Q(0)
export const ONE = new Q(1)
