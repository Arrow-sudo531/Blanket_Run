import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState } from '@/components/common/States'
import { formatNumber } from '@/utils/format'

export interface RankedBar {
  name: string
  value: number
  /** A second line for the tooltip. */
  note?: string
}

interface RankedBarChartProps {
  bars: RankedBar[]
  /** Follows the value in the tooltip, such as "available". */
  unit: string
  /** Shown when every value is zero. */
  empty: string
  /** Where to find the bars that are left out. */
  overflow?: string
}

const ROW_HEIGHT = 36
const MAX_BARS = 8
const LABEL_CHARS = 28

export const shorten = (name: string) => (name.length > LABEL_CHARS ? `${name.slice(0, LABEL_CHARS - 1)}…` : name)

/** Largest first. One measure, so one colour; each bar is labelled with its value. */
export default function RankedBarChart({ bars, unit, empty, overflow }: RankedBarChartProps) {
  if (bars.every(({ value }) => value === 0)) {
    return <EmptyState title={empty} />
  }
  const data = bars.toSorted((a, b) => b.value - a.value).slice(0, MAX_BARS)
  return (
    <div className="p-4">
      <ResponsiveContainer width="100%" height={data.length * ROW_HEIGHT} initialDimension={{ width: 480, height: 200 }}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }}>
          <XAxis type="number" hide domain={[0, 'dataMax']} />
          <YAxis
            type="category"
            dataKey="name"
            width={190}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            tickFormatter={shorten}
            interval={0}
          />
          <Tooltip
            cursor={{ fill: 'var(--secondary)' }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as RankedBar | undefined
              return active && row ? (
                <div className="rounded-md border bg-card px-3 py-2 text-xs shadow-md">
                  <p className="font-medium">{row.name}</p>
                  <p className="mt-1 tabular-nums">
                    {formatNumber(row.value)} {unit}
                  </p>
                  {row.note && <p className="text-muted-foreground tabular-nums">{row.note}</p>}
                </div>
              ) : null
            }}
          />
          <Bar dataKey="value" fill="var(--chart-bar)" barSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="value" position="right" formatter={(value) => formatNumber(Number(value))} style={{ fill: 'var(--foreground)', fontSize: 12 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {bars.length > MAX_BARS && (
        <p className="mt-2 text-xs text-muted-foreground">
          Top {MAX_BARS} of {formatNumber(bars.length)}. {overflow}
        </p>
      )}
    </div>
  )
}
