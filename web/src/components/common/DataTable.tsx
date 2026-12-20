import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { formatNumber } from '@/utils/format'
import { NativeSelect } from './NativeSelect'
import { ErrorState, RowSkeletons } from './States'

interface Heading<T> {
  id: string
  header: string
  /** Makes the column sortable by this value. */
  sort?: (row: T) => string | number
}

export interface Column<T> extends Heading<T> {
  cell: (row: T) => ReactNode
  /** Further values in the same cell, each with a heading to sort by. */
  also?: Heading<T>[]
  numeric?: boolean
  className?: string
}

interface Sort {
  column: string
  descending: boolean
}

interface DataTableProps<T> {
  label: string
  columns: Column<T>[]
  /** Undefined until the first load finishes. */
  rows: T[] | undefined
  rowKey: (row: T) => string
  error: Error | null
  onRetry: () => void
  /** Shown instead of the table when there are no rows. */
  empty: ReactNode
  initialSort?: Sort
  /** Extra classes for rows that need attention; the reason must also be readable in a cell. */
  rowClassName?: (row: T) => string | false
}

const PAGE_SIZES = [10, 25, 50, 100]

/** Sorts and pages rows that are already loaded. Loading, error and empty states are built in. */
export function DataTable<T>({
  label,
  columns,
  rows,
  rowKey,
  error,
  onRetry,
  empty,
  initialSort,
  rowClassName,
}: DataTableProps<T>) {
  const [sort, setSort] = useState(initialSort)
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])
  const [requestedPage, setPage] = useState(0)

  const sorted = useMemo(() => {
    const value = columns.flatMap((column) => [column, ...(column.also ?? [])]).find(({ id }) => id === sort?.column)?.sort
    if (!rows || !sort || !value) return rows
    const direction = sort.descending ? -1 : 1
    return rows.toSorted((a, b) => {
      const [x, y] = [value(a), value(b)]
      return direction * (typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y) : Number(x) - Number(y))
    })
  }, [rows, columns, sort])

  // Old rows stay useful when only a background refresh failed.
  if (error && !rows) return <ErrorState error={error} onRetry={onRetry} />
  if (!sorted) return <RowSkeletons count={8} />
  if (sorted.length === 0) return empty

  const lastPage = Math.ceil(sorted.length / pageSize) - 1
  const page = Math.min(requestedPage, lastPage) // Filtering can leave the requested page behind.
  const start = page * pageSize
  const visible = sorted.slice(start, start + pageSize)

  const toggleSort = (column: string) => {
    setSort((current) => ({ column, descending: current?.column === column && !current.descending }))
    setPage(0)
  }

  return (
    <>
      <div className="relative overflow-x-auto">
        <table className="w-full" aria-label={label}>
          <thead>
            <tr className="border-b bg-slate-50 text-left text-xs text-muted-foreground">
              {columns.map((column) => {
                const headings = [column, ...(column.also ?? [])]
                const active = headings.some(({ id }) => id === sort?.column)
                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={active ? (sort?.descending ? 'descending' : 'ascending') : undefined}
                    className={cn('h-10 px-3 font-medium whitespace-nowrap first:pl-4 last:pr-4', column.numeric && 'text-right')}
                  >
                    <span className="inline-flex gap-2">
                      {headings.map((heading) => (
                        <SortHeading key={heading.id} heading={heading} sort={sort} onSort={toggleSort} />
                      ))}
                    </span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={rowKey(row)} className={cn('border-b last:border-0 hover:bg-slate-50', rowClassName?.(row))}>
                {columns.map((column) => (
                  <td
                    key={column.id}
                    className={cn('px-3 py-2.5 first:pl-4 last:pr-4', column.numeric && 'text-right tabular-nums', column.className)}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2 text-xs text-muted-foreground">
        <label className="flex items-center gap-2">
          Rows
          <NativeSelect value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))} className="w-18">
            {PAGE_SIZES.map((size) => (
              <option key={size}>{size}</option>
            ))}
          </NativeSelect>
        </label>
        <div className="flex items-center gap-2">
          <span className="tabular-nums" aria-live="polite">
            {formatNumber(start + 1)}–{formatNumber(start + visible.length)} of {formatNumber(sorted.length)}
          </span>
          <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={page === lastPage} onClick={() => setPage(page + 1)}>
            <ChevronRight />
          </Button>
        </div>
      </div>
    </>
  )
}

interface SortHeadingProps<T> {
  heading: Heading<T>
  sort: Sort | undefined
  onSort: (column: string) => void
}

function SortHeading<T>({ heading, sort, onSort }: SortHeadingProps<T>) {
  if (!heading.sort) return heading.header
  const active = sort?.column === heading.id
  const Icon = !active ? ChevronsUpDown : sort.descending ? ArrowDown : ArrowUp
  return (
    <button
      type="button"
      onClick={() => onSort(heading.id)}
      className={cn('inline-flex items-center gap-0.5 rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring', active && 'text-foreground')}
    >
      {heading.header}
      <Icon className={cn('size-3', !active && 'opacity-40')} aria-hidden />
    </button>
  )
}
