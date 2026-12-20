import { useId, useMemo, useState } from 'react'
import { cn } from 'cn'
import { knitQuote, PLAIN, QUOTE_ROWS, QUOTES, rowsBefore, STITCH, STITCHES, stitches, YARN, type Band, type Design } from './chart'

const REPEAT = STITCHES * STITCH.width

interface KnitProps {
  design: Design
  scale: number
  /** Where the quote starts: a whole number of stitches from the left. */
  quoteClassName: string
  className?: string
}

/** Knitted fabric that fills its parent. The pattern starts at the top; plain knitting follows below it. */
export function Knit({ design, scale, quoteClassName, className }: KnitProps) {
  return (
    <div aria-hidden className={cn('knit-in relative overflow-hidden', className)}>
      <Fabric bands={design.bands} scale={scale} />
      <div className={cn('absolute', quoteClassName)} style={{ top: design.quoteAt * STITCH.height * scale }}>
        <Quotes scale={scale} />
      </div>
    </div>
  )
}

/** Knits one quote after another. Without animations, the first one stays. */
function Quotes({ scale }: { scale: number }) {
  const [index, setIndex] = useState(0)
  const rows = useMemo(() => knitQuote(QUOTES[index]), [index])
  const width = Math.max(...rows.map((row) => row.length)) * STITCH.width
  const height = (QUOTE_ROWS + 1) * STITCH.height
  return (
    <svg
      key={index}
      width={width * scale}
      height={height * scale}
      viewBox={`0 0 ${width} ${height}`}
      className="knit-quote block"
      onAnimationEnd={(event) => {
        event.stopPropagation()
        setIndex((index + 1) % QUOTES.length)
      }}
    >
      {Object.entries(YARN).map(([yarn, color]) => (
        <path key={yarn} d={stitches(rows, yarn)} fill={color} />
      ))}
    </svg>
  )
}

function Fabric({ bands, scale }: { bands: Band[]; scale: number }) {
  const id = useId()
  const layers = useMemo(
    () =>
      bands.map((band, index) => ({
        moving: band.moving,
        top: rowsBefore(bands, index) * STITCH.height,
        height: band.rows.length * STITCH.height,
        yarns: Object.entries(YARN).map(([yarn, color]) => ({ color, path: stitches(band.rows, yarn) })),
      })),
    [bands],
  )
  return (
    <svg width="100%" height="100%" className="block">
      <defs>
        <pattern id={`${id}plain`} width={STITCH.width} height={STITCH.height} patternUnits="userSpaceOnUse">
          {/* A stitch reaches into the row below, so the one above is drawn too. */}
          <path d={stitches(['p', 'p'], 'p')} transform={`translate(0 ${-STITCH.height})`} fill={PLAIN.yarn} />
        </pattern>
        {layers.map(({ height, yarns }, index) => (
          <pattern key={index} id={`${id}${index}`} width={REPEAT} height={height + STITCH.height} patternUnits="userSpaceOnUse">
            {yarns.map(({ color, path }) => (
              <path key={color} d={path} fill={color} />
            ))}
          </pattern>
        ))}
      </defs>
      <g transform={`scale(${scale})`}>
        <rect width={`${100 / scale}%`} height={`${100 / scale}%`} fill={PLAIN.gap} />
        <rect width={`${100 / scale}%`} height={`${100 / scale}%`} fill={`url(#${id}plain)`} />
        {layers.map(({ top, height, moving }, index) => (
          <g key={index} transform={`translate(0 ${top})`}>
            {/* One repeat wider on the left, for the moving band to bring in. */}
            <g className={moving ? 'knit-drive' : undefined}>
              <rect x={-REPEAT} width="400%" height={height + STITCH.height} fill={`url(#${id}${index})`} />
            </g>
          </g>
        ))}
      </g>
    </svg>
  )
}
