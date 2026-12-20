/**
 * The knitting chart of the front page's blanket: one character is one stitch, and every band repeats sideways.
 * The website and the volunteer app each have a copy of this file; keep them the same.
 */
export const STITCHES = 24
/** One stitch is this wide, and rows are this far apart. */
export const STITCH = { width: 12, height: 9.5 } as const

const EMPTY = '.'.repeat(STITCHES)

const ZIGZAG = [
  'a.....a.....a.....a.....',
  '.a...a.a...a.a...a.a...a',
  '..a.a...a.a...a.a...a.a.',
  '...a.....a.....a.....a..',
]

const STARS = [
  '...c...c...',
  '...cc.cc...',
  '...cc.cc...',
  'cccc.c.cccc',
  '.cccc.cccc.',
  '....c.c....',
  '.cccc.cccc.',
  'cccc.c.cccc',
  '...cc.cc...',
  '...cc.cc...',
  '...c...c...',
].map((star) => `${star}.${star}.`)

/** A shelter with its lights on, beside a tree. */
const SHELTERS = [
  '...............r........',
  '..............rrr.......',
  '...b.........rrrrr......',
  '..bbb.......rrrrrrr.....',
  '.bbbbb.....rrrrrrrrr....',
  '..bbb.....rrrrrrrrrrr...',
  '.bbbbb.....ccccccccc....',
  'bbbbbbb....caacrcaac....',
  '...r.......caacrcaac....',
  '...r.......ccccrcccc....',
]

const SNOW = ['..b.........b...........', EMPTY, '........b.........b.....', EMPTY, '...b...........b........']

/** A truck with a load of warmth, driving to the right. */
const TRUCKS = [
  'ccccccccc...............',
  'cccrcrccc...............',
  'ccrrrrrcc.aaa...........',
  'ccrrrrrcc.abba..........',
  'cccrrrccc.abba..........',
  'ccccrcccc.aaaaa.........',
  'ccccccccc.aaaaa.........',
  '.bbb.......bbb..........',
]

const ROAD = ['rrrrrrrrrrrrrrrrrrrrrrrr', EMPTY, 'cccc....cccc....cccc....', EMPTY, 'rrrrrrrrrrrrrrrrrrrrrrrr']

export interface Band {
  rows: string[]
  /** Drives along the row, one stitch at a time. */
  moving?: boolean
}

/** Letters of seven rows, divided by bars. Only those that the quotes use. */
const LETTERS: Record<string, string> = {
  A: '.##.|#..#|#..#|####|#..#|#..#|#..#',
  C: '.##.|#..#|#...|#...|#...|#..#|.##.',
  D: '###.|#..#|#..#|#..#|#..#|#..#|###.',
  E: '####|#...|#...|###.|#...|#...|####',
  F: '####|#...|#...|###.|#...|#...|#...',
  G: '.##.|#..#|#...|#.##|#..#|#..#|.##.',
  H: '#..#|#..#|#..#|####|#..#|#..#|#..#',
  I: '#|#|#|#|#|#|#',
  K: '#..#|#..#|#.#.|##..|#.#.|#..#|#..#',
  L: '#...|#...|#...|#...|#...|#...|####',
  M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#',
  N: '#..#|##.#|##.#|#.##|#.##|#..#|#..#',
  O: '.##.|#..#|#..#|#..#|#..#|#..#|.##.',
  P: '###.|#..#|#..#|###.|#...|#...|#...',
  R: '###.|#..#|#..#|###.|#.#.|#..#|#..#',
  S: '.###|#...|#...|.##.|...#|...#|###.',
  T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
  W: '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#',
  ' ': '..|..|..|..|..|..|..',
}

/** Our own words, not anybody's quotation. A line has room for about 55 stitches on a phone. */
export const QUOTES: [string, string][] = [
  ['SHARE', 'THE WARMTH'],
  ['NO ONE', 'LEFT COLD'],
  ['KINDNESS', 'KEEPS WARM'],
  ['SMALL GIFTS', 'WARM NIGHTS'],
]

const letter = (line: string, yarn: string) =>
  Array.from({ length: 7 }, (_, row) => [...line].map((char) => LETTERS[char].split('|')[row].replace(/#/g, yarn)).join('.'))

/** The rows of a quote: one line in cream, one in amber. */
export const knitQuote = ([first, second]: [string, string]) => [...letter(first, 'c'), '', '', ...letter(second, 'a')]
export const QUOTE_ROWS = 16

const ROOM: Band = { rows: Array<string>(QUOTE_ROWS).fill(EMPTY) }

const JOURNEY: Band[] = [{ rows: [...SNOW, ...SHELTERS, EMPTY, EMPTY] }, { rows: TRUCKS, moving: true }, { rows: ROAD }]

export interface Design {
  bands: Band[]
  /** The row where the quote starts. */
  quoteAt: number
}

/** For narrow screens. */
export const STRIP: Design = { bands: [{ rows: [EMPTY, EMPTY] }, ROOM, { rows: [EMPTY] }, ...JOURNEY], quoteAt: 2 }

export const BLANKET: Design = {
  bands: [
    { rows: [EMPTY, ...ZIGZAG, EMPTY, EMPTY, EMPTY] },
    ROOM,
    { rows: [EMPTY, EMPTY] },
    ...JOURNEY,
    { rows: [EMPTY, EMPTY, ...STARS, EMPTY, EMPTY, ...ZIGZAG, EMPTY] },
  ],
  quoteAt: 8,
}

/** The two legs of a stitch whose top left corner is at x, y. */
function stitch(x: number, y: number) {
  const [left, middle, right] = [x + 0.5, x + STITCH.width / 2, x + STITCH.width - 0.5]
  return `M${left} ${y}L${middle - 0.3} ${y + 4.8}V${y + 12.6}L${left} ${y + 7.8}ZM${right} ${y}L${middle + 0.3} ${y + 4.8}V${y + 12.6}L${right} ${y + 7.8}Z`
}

/** Every stitch of one colour as a single path. */
export function stitches(rows: string[], yarn: string) {
  return rows
    .flatMap((row, y) => [...row].map((color, x) => (color === yarn ? stitch(x * STITCH.width, y * STITCH.height) : '')))
    .join('')
}

/** How many rows come before each band. */
export const rowsBefore = (bands: Band[], index: number) => bands.slice(0, index).reduce((sum, band) => sum + band.rows.length, 0)

export const YARN = { c: '#fdf0d9', a: '#f59e0b', r: '#c2541b', b: '#8fb4d9' } as const
export const PLAIN = { yarn: '#1b2740', gap: '#111a2e' } as const
