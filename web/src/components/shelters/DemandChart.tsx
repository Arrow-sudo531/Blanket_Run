import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState } from '@/components/common/States'
import { ITEM_LABELS } from '@/features/inventory/labels'
import type { DemandOverview } from '@/types/api'
import { formatNumber } from '@/utils/format'

const ROW_HEIGHT = 56
const SERIES = [
  { key: 'availableStock', name: 'Available at active centres', fill: 'var(--chart-bar)' },
  { key: 'outstandingDemand', name: 'Outstanding demand', fill: 'var(--chart-demand)' },
] as const

type Row = DemandOverview['items'][number] & { name: string }

/** Stock and demand share one scale, so the longer bar shows which of them is larger. */
export default function DemandChart({ items }: { items: DemandOverview['items'] }) {
  if (items.every((item) => item.availableStock === 0 && item.outstandingDemand === 0)) {
    return <EmptyState title="No available stock and no outstanding demand" />
  }
  const data: Row[] = items.map((item) => ({ ...item, name: ITEM_LABELS[item.itemType] }))
  return (
    <div className="p-4">
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        {SERIES.map(({ key, name, fill }) => (
          <li key={key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: fill }} aria-hidden />
            {name}
          </li>
        ))}
      </ul>
      <ResponsiveContainer width="100%" height={data.length * ROW_HEIGHT} initialDimension={{ width: 480, height: 280 }}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} barGap={2}>
          <XAxis type="number" hide domain={[0, 'dataMax']} />
          <YAxis
            type="category"
            dataKey="name"
            width={140}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            interval={0}
          />
          <Tooltip
            cursor={{ fill: 'var(--secondary)' }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as Row | undefined
              return active && row ? (
                <div className="rounded-md border bg-card px-3 py-2 text-xs tabular-nums shadow-md">
                  <p className="font-medium">{row.name}</p>
                  <p className="mt-1">{formatNumber(row.availableStock)} available at active centres</p>
                  <p>{formatNumber(row.outstandingDemand)} outstanding demand</p>
                </div>
              ) : null
            }}
          />
          {SERIES.map(({ key, fill }) => (
            <Bar key={key} dataKey={key} fill={fill} barSize={16} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              <LabelList dataKey={key} position="right" formatter={(value) => formatNumber(Number(value))} style={{ fill: 'var(--foreground)', fontSize: 12 }} />
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
