import type {
  HistoryCalendar,
  HistoryCalendarDate,
  HistoryCalendarLeap
} from './types';

export function floorDiv(a: bigint, b: bigint): bigint {
  const quotient = a / b;
  return a < 0n && a % b !== 0n ? quotient - 1n : quotient;
}

export function modulo(a: bigint, b: bigint): bigint {
  return ((a % b) + b) % b;
}

export function parseYearText(value: string): number {
  const text = value.trim();
  if (!/^[+-]?\d+$/.test(text) || text.replace(/^[+-]/, '').length > 15) {
    throw new Error('年份应为最多 15 位的整数, 可以为负数或 0');
  }
  const number = Number(text);
  if (!Number.isSafeInteger(number)) {
    throw new Error('年份超出安全范围');
  }
  return number;
}

export function yearText(year: number): string {
  return Number.isSafeInteger(year) ? String(year) : String(Math.trunc(year));
}

type Node =
  | { kind: 'chars'; chars: string[] }
  | { kind: 'sequence'; nodes: Node[] }
  | { kind: 'choice'; nodes: Node[] }
  | { kind: 'repeat'; node: Node; min: number; max: number | null };

const alphabet = '0123456789-';

class PatternParser {
  private position = 0;

  constructor(private readonly source: string) {}

  parse(): Node {
    const result = this.choice();
    if (this.position !== this.source.length) {
      throw new Error('正则存在不支持的符号或括号');
    }
    return result;
  }

  private choice(): Node {
    const nodes = [this.sequence()];
    while (this.source[this.position] === '|') {
      this.position += 1;
      nodes.push(this.sequence());
    }
    return { kind: 'choice', nodes };
  }

  private sequence(): Node {
    const nodes: Node[] = [];
    while (
      this.position < this.source.length &&
      !')|'.includes(this.source[this.position] ?? '')
    ) {
      let node = this.atom();
      const token = this.source[this.position];
      if (token && '?*+'.includes(token)) {
        this.position += 1;
        node = {
          kind: 'repeat',
          node,
          min: token === '+' ? 1 : 0,
          max: token === '?' ? 1 : null
        };
      } else if (token === '{') {
        const match = /^\{(\d+)(?:,(\d*))?\}/.exec(this.source.slice(this.position));
        if (!match?.[1]) {
          throw new Error('正则重复次数格式不正确');
        }
        this.position += match[0].length;
        const min = Number(match[1]);
        const max =
          match[2] === undefined ? min : match[2] === '' ? null : Number(match[2]);
        if (min > 32 || (max !== null && (max > 32 || max < min))) {
          throw new Error('正则有限重复次数须为 0 到 32');
        }
        node = { kind: 'repeat', node, min, max };
      }
      nodes.push(node);
    }
    return { kind: 'sequence', nodes };
  }

  private atom(): Node {
    const token = this.source[this.position];
    this.position += 1;
    if (token === '(') {
      if (this.source.slice(this.position, this.position + 2) === '?:') {
        this.position += 2;
      }
      const node = this.choice();
      if (this.source[this.position] !== ')') {
        throw new Error('正则括号没有闭合');
      }
      this.position += 1;
      return node;
    }
    if (token === '.') {
      return { kind: 'chars', chars: [...alphabet] };
    }
    if (token === '\\') {
      const escaped = this.source[this.position];
      this.position += 1;
      if (escaped === 'd') {
        return { kind: 'chars', chars: [...'0123456789'] };
      }
      if (escaped === '-') {
        return { kind: 'chars', chars: ['-'] };
      }
      throw new Error('仅支持 \\d 和 \\- 转义');
    }
    if (token === '[') {
      let negate = false;
      if (this.source[this.position] === '^') {
        negate = true;
        this.position += 1;
      }
      const chars = new Set<string>();
      while (this.source[this.position] !== ']') {
        const first = this.source[this.position];
        this.position += 1;
        if (!first) {
          throw new Error('正则字符组没有闭合');
        }
        if (first === '\\' && this.source[this.position] === 'd') {
          this.position += 1;
          for (const digit of '0123456789') {
            chars.add(digit);
          }
        } else if (
          /\d/.test(first) &&
          this.source[this.position] === '-' &&
          /\d/.test(this.source[this.position + 1] ?? '')
        ) {
          this.position += 1;
          const last = this.source[this.position];
          this.position += 1;
          if (!last || last < first) {
            throw new Error('正则数字范围无效');
          }
          for (let digit = Number(first); digit <= Number(last); digit += 1) {
            chars.add(String(digit));
          }
        } else if (alphabet.includes(first)) {
          chars.add(first);
        } else {
          throw new Error('正则字符组只支持数字, 负号和 \\d');
        }
      }
      this.position += 1;
      if (chars.size === 0) {
        throw new Error('正则字符组不能为空');
      }
      return {
        kind: 'chars',
        chars: [...alphabet].filter((char) => negate !== chars.has(char))
      };
    }
    if (token && alphabet.includes(token)) {
      return { kind: 'chars', chars: [token] };
    }
    throw new Error('正则支持数字, 负号, ., [], (), |, ?, *, +, {n,m} 和首尾锚点');
  }
}

interface AutomatonState {
  epsilon: number[];
  edges: Array<{ chars: string[]; to: number }>;
}

export class YearPatterns {
  private readonly states: AutomatonState[] = [];
  private readonly subsets: number[][] = [];
  private readonly subsetIds = new Map<string, number>();
  private readonly transitions: number[][] = [];
  private readonly accepting: boolean[] = [];
  private readonly countingCaches = new Map<string, Map<number, bigint>>();
  private readonly finish: number;
  readonly initial: number;

  constructor(patterns: string[]) {
    if (patterns.length > 8) {
      throw new Error('最多设置 8 条正则闰年规则');
    }
    const expressions: Node[] = patterns.map((pattern) => {
      if (pattern.length > 160) {
        throw new Error('每条正则最多 160 个字符');
      }
      const start = pattern.startsWith('^');
      const end = pattern.endsWith('$');
      const source = pattern.slice(start ? 1 : 0, end ? -1 : undefined);
      if (!source) {
        throw new Error('正则不能只包含锚点或为空');
      }
      const nodes: Node[] = [];
      const wildcard: Node = {
        kind: 'repeat',
        node: { kind: 'chars', chars: [...alphabet] },
        min: 0,
        max: null
      };
      if (!start) {
        nodes.push(wildcard);
      }
      const expression = new PatternParser(source).parse();
      if (
        (start || end) &&
        expression.kind === 'choice' &&
        expression.nodes.length > 1
      ) {
        throw new Error('使用锚点的交替规则须加外层括号, 例如 ^(1|2)$');
      }
      nodes.push(expression);
      if (!end) {
        nodes.push(wildcard);
      }
      return { kind: 'sequence', nodes };
    });
    const [start, finish] = this.compile({ kind: 'choice', nodes: expressions });
    this.finish = finish;
    this.initial = this.intern([start]);
    for (let id = 0; id < this.subsets.length; id += 1) {
      for (const char of alphabet) {
        this.next(id, char);
      }
    }
  }

  private state(): number {
    if (this.states.length >= 768) {
      throw new Error('正则过于复杂, 请简化重复次数或分支');
    }
    this.states.push({ epsilon: [], edges: [] });
    return this.states.length - 1;
  }

  private connect(a: number, b: number): void {
    this.states[a]?.epsilon.push(b);
  }

  private compile(node: Node): [number, number] {
    const start = this.state();
    const end = this.state();
    if (node.kind === 'chars') {
      this.states[start]?.edges.push({ chars: node.chars, to: end });
    } else if (node.kind === 'choice' || node.kind === 'sequence') {
      if (node.kind === 'sequence') {
        let tail = start;
        for (const child of node.nodes) {
          const [a, b] = this.compile(child);
          this.connect(tail, a);
          tail = b;
        }
        this.connect(tail, end);
        return [start, end];
      }
      for (const child of node.nodes) {
        const [a, b] = this.compile(child);
        this.connect(start, a);
        this.connect(b, end);
      }
    } else {
      let tail = start;
      for (let index = 0; index < node.min; index += 1) {
        const [a, b] = this.compile(node.node);
        this.connect(tail, a);
        tail = b;
      }
      this.connect(tail, end);
      if (node.max === null) {
        const [a, b] = this.compile(node.node);
        this.connect(tail, a);
        this.connect(b, tail);
      } else {
        for (let index = node.min; index < node.max; index += 1) {
          const [a, b] = this.compile(node.node);
          this.connect(tail, a);
          tail = b;
          this.connect(tail, end);
        }
      }
    }
    return [start, end];
  }

  private intern(seed: number[]): number {
    const seen = new Set(seed);
    const queue = [...seed];
    for (let index = 0; index < queue.length; index += 1) {
      for (const next of this.states[queue[index] ?? -1]?.epsilon ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    const values = [...seen].sort((a, b) => a - b);
    const key = values.join(',');
    const known = this.subsetIds.get(key);
    if (known !== undefined) {
      return known;
    }
    if (this.subsets.length >= 96) {
      throw new Error('正则状态过多, 请简化规则');
    }
    const id = this.subsets.length;
    this.subsetIds.set(key, id);
    this.subsets.push(values);
    this.accepting.push(seen.has(this.finish));
    this.transitions.push([]);
    return id;
  }

  next(id: number, char: string): number {
    const index = alphabet.indexOf(char);
    const known = this.transitions[id]?.[index];
    if (known !== undefined) {
      return known;
    }
    const targets: number[] = [];
    for (const state of this.subsets[id] ?? []) {
      for (const edge of this.states[state]?.edges ?? []) {
        if (edge.chars.includes(char)) {
          targets.push(edge.to);
        }
      }
    }
    const next = this.intern(targets);
    const row = this.transitions[id];
    if (row) {
      row[index] = next;
    }
    return next;
  }

  matches(year: bigint): boolean {
    let state = this.initial;
    for (const char of year.toString()) {
      state = this.next(state, char);
    }
    return this.accepting[state] ?? false;
  }

  validateComplexity(modulus: number): void {
    if (this.subsets.length * modulus > 4096) {
      throw new Error('正则与基础周期的组合过于复杂, 请减少分支或缩短周期');
    }
  }

  count(
    bound: bigint,
    negative: boolean,
    modulus: number,
    isBaseLeap: (remainder: number) => boolean
  ): bigint {
    if (bound < 0n) {
      return 0n;
    }
    const digits = bound.toString();
    const initial = negative ? this.next(this.initial, '-') : this.initial;
    const base = Array.from({ length: modulus }, (_, remainder) =>
      isBaseLeap(remainder)
    );
    const scope = `${Number(negative)}:${modulus}:${base.map(Number).join('')}`;
    let cache = this.countingCaches.get(scope);
    if (!cache) {
      cache = new Map();
      this.countingCaches.set(scope, cache);
    }
    if (cache.size > 400000) {
      cache.clear();
    }
    const visit = (
      position: number,
      state: number,
      remainder: number,
      started: boolean,
      tight: boolean
    ): bigint => {
      if (position === digits.length) {
        if (!started) {
          return negative ? 0n : this.matches(0n) && !base[0] ? 1n : 0n;
        }
        return this.accepting[state] && !base[remainder] ? 1n : 0n;
      }
      const key =
        (((digits.length - position) * this.subsets.length + state) * modulus +
          remainder) *
          2 +
        Number(started);
      if (!tight) {
        const known = cache.get(key);
        if (known !== undefined) {
          return known;
        }
      }
      const digit = Number(digits[position]);
      const limit = tight ? digit : 9;
      let total = 0n;
      for (let value = 0; value <= limit; value += 1) {
        const nextStarted = started || value !== 0;
        total += visit(
          position + 1,
          nextStarted ? this.next(state, String(value)) : initial,
          nextStarted ? (remainder * 10 + value) % modulus : 0,
          nextStarted,
          tight && value === digit
        );
      }
      if (!tight) {
        cache.set(key, total);
      }
      return total;
    };
    return visit(0, initial, 0, false, true);
  }
}

export class WorldCalendar {
  readonly ordinaryYearDays: bigint;
  readonly leapDays: bigint;
  private readonly patterns: YearPatterns | null;
  private readonly starts = new Map<string, bigint>();

  constructor(readonly config: HistoryCalendar) {
    this.ordinaryYearDays = config.months.reduce(
      (sum, month) => sum + BigInt(month.days),
      0n
    );
    this.leapDays = config.leap.additions.reduce(
      (sum, item) => sum + BigInt(item.days),
      0n
    );
    if (this.ordinaryYearDays < 1n) {
      throw new Error('一年至少需要一天');
    }
    if (
      config.leap.patterns.length &&
      config.leap.kind === 'interval' &&
      BigInt(config.leap.interval) > 400n
    ) {
      throw new Error('同时使用正则时, 固定闰年间隔最多为 400');
    }
    this.patterns = config.leap.patterns.length
      ? new YearPatterns(config.leap.patterns)
      : null;
    this.patterns?.validateComplexity(
      config.leap.kind === 'gregorian'
        ? 400
        : config.leap.kind === 'interval'
          ? config.leap.interval
          : 1
    );
  }

  private baseLeap(year: bigint): boolean {
    const leap = this.config.leap;
    if (leap.kind === 'none') {
      return false;
    }
    if (leap.kind === 'gregorian') {
      return (
        year % 4n === 0n && (year % 100n !== 0n || year % 400n === 0n)
      );
    }
    return modulo(year - BigInt(leap.anchorYear), BigInt(leap.interval)) === 0n;
  }

  isLeap(year: number): boolean {
    const key = yearText(year);
    const override = this.config.leap.overrides[key];
    if (override !== undefined) {
      return override;
    }
    return this.patterns?.matches(BigInt(year)) || this.baseLeap(BigInt(year));
  }

  private baseCount(a: bigint, b: bigint): bigint {
    const multiples = (interval: bigint, anchor = 0n): bigint =>
      floorDiv(b - 1n - anchor, interval) - floorDiv(a - 1n - anchor, interval);
    const leap = this.config.leap;
    if (leap.kind === 'none') {
      return 0n;
    }
    if (leap.kind === 'gregorian') {
      return multiples(4n) - multiples(100n) + multiples(400n);
    }
    return multiples(BigInt(leap.interval), BigInt(leap.anchorYear));
  }

  private leapCount(a: bigint, b: bigint): bigint {
    if (a >= b) {
      return 0n;
    }
    let total = this.baseCount(a, b);
    if (this.patterns) {
      const modulus =
        this.config.leap.kind === 'gregorian'
          ? 400
          : this.config.leap.kind === 'interval'
            ? this.config.leap.interval
            : 1;
      const count = (bound: bigint, negative: boolean): bigint =>
        this.patterns?.count(bound, negative, modulus, (remainder) =>
          this.baseLeap(BigInt(negative ? -remainder : remainder))
        ) ?? 0n;
      if (a < 0n) {
        total += count(-a, true) - count(b < 0n ? -b : 0n, true);
      }
      if (b > 0n) {
        total += count(b - 1n, false) - count(a > 0n ? a - 1n : -1n, false);
      }
    }
    for (const [text, forced] of Object.entries(this.config.leap.overrides)) {
      const year = BigInt(text);
      if (year >= a && year < b) {
        const regular =
          this.patterns?.matches(year) || this.baseLeap(year);
        total += BigInt(Number(forced) - Number(regular));
      }
    }
    return total;
  }

  yearStart(year: number): bigint {
    const key = yearText(year);
    const cached = this.starts.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const value = BigInt(year);
    const leaps =
      value >= 0n ? this.leapCount(0n, value) : -this.leapCount(value, 0n);
    const start = value * this.ordinaryYearDays + leaps * this.leapDays;
    if (this.starts.size > 2048) {
      this.starts.clear();
    }
    this.starts.set(key, start);
    return start;
  }

  monthDays(year: number, month: number): number {
    const item = this.config.months[month - 1];
    if (!item) {
      throw new Error('月份超出当前历法范围');
    }
    return (
      item.days +
      (this.isLeap(year)
        ? this.config.leap.additions
            .filter((addition) => addition.month === month)
            .reduce((sum, addition) => sum + addition.days, 0)
        : 0)
    );
  }

  yearDays(year: number): bigint {
    return (
      this.ordinaryYearDays + (this.isLeap(year) ? this.leapDays : 0n)
    );
  }

  validate(date: HistoryCalendarDate): void {
    if (!Number.isSafeInteger(date.year)) {
      throw new Error('年份超出安全范围');
    }
    if (
      !Number.isSafeInteger(date.month) ||
      !Number.isSafeInteger(date.day) ||
      date.month < 1 ||
      date.day < 1 ||
      date.day > this.monthDays(date.year, date.month)
    ) {
      throw new Error('日期不存在于当前历法中');
    }
  }

  toDay(date: HistoryCalendarDate): bigint {
    this.validate(date);
    let day = this.yearStart(date.year);
    for (let month = 1; month < date.month; month += 1) {
      day += BigInt(this.monthDays(date.year, month));
    }
    return day + BigInt(date.day - 1);
  }

  fromDay(day: bigint): HistoryCalendarDate {
    const longest = this.ordinaryYearDays + this.leapDays;
    let low = day >= 0n ? floorDiv(day, longest) : floorDiv(day, this.ordinaryYearDays) - 1n;
    let high =
      (day >= 0n ? floorDiv(day, this.ordinaryYearDays) : floorDiv(day, longest)) +
      1n;
    let lowDay = this.yearStart(Number(low));
    let highDay = this.yearStart(Number(high));
    let iteration = 0;
    while (high - low > 1n) {
      let year =
        iteration % 8 === 7
          ? floorDiv(low + high, 2n)
          : low + ((day - lowDay) * (high - low)) / (highDay - lowDay);
      iteration += 1;
      if (year <= low) {
        year = low + 1n;
      }
      if (year >= high) {
        year = high - 1n;
      }
      const start = this.yearStart(Number(year));
      if (start <= day) {
        low = year;
        lowDay = start;
      } else {
        high = year;
        highDay = start;
      }
    }
    const yearNumber = Number(low);
    if (!Number.isSafeInteger(yearNumber)) {
      throw new Error('日期超出安全年份范围');
    }
    let offset = day - lowDay;
    for (let month = 1; month <= this.config.months.length; month += 1) {
      const length = BigInt(this.monthDays(yearNumber, month));
      if (offset < length) {
        return {
          year: yearNumber,
          month,
          day: Number(offset) + 1
        };
      }
      offset -= length;
    }
    throw new Error('无法定位连续日序号');
  }

  rollForward(date: HistoryCalendarDate): HistoryCalendarDate {
    const count = BigInt(this.config.months.length);
    const index = BigInt(date.month - 1);
    const year = BigInt(date.year) + floorDiv(index, count);
    const month = Number(modulo(index, count)) + 1;
    return this.fromDay(
      this.toDay({ year: Number(year), month, day: 1 }) + BigInt(date.day - 1)
    );
  }

  weekday(date: HistoryCalendarDate): number {
    const size = this.config.weekdays.length;
    if (size === 0) {
      return 0;
    }
    return Number(
      modulo(this.toDay(date) + BigInt(this.config.weekdayOffset), BigInt(size))
    );
  }
}

export function calendarFromConfig(config: HistoryCalendar): WorldCalendar {
  return new WorldCalendar(config);
}

export function leapConfigKind(
  value: unknown
): HistoryCalendarLeap['kind'] {
  const text = String(value ?? '').toLowerCase();
  if (text === 'gregorian') {
    return 'gregorian';
  }
  if (text === 'interval' || text === 'fixed') {
    return 'interval';
  }
  return 'none';
}