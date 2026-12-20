import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

/** Keeps a page's filters in the URL, so that they survive a reload and can be linked to. */
export function useFilters<K extends string>(...names: K[]) {
  const [params, setParams] = useSearchParams()
  const joined = names.join()

  const filters = useMemo(
    () => Object.fromEntries(joined.split(',').map((name) => [name, params.get(name) ?? ''])) as Record<K, string>,
    [joined, params],
  )
  const setFilter = useCallback(
    (name: K, value: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          if (value) next.set(name, value)
          else next.delete(name)
          return next
        },
        { replace: true },
      ),
    [setParams],
  )
  const clearFilters = useCallback(() => setParams({}, { replace: true }), [setParams])
  return { filters, setFilter, clearFilters, active: names.some((name) => filters[name] !== '') }
}
