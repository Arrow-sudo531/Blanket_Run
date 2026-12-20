import { NativeSelect } from './NativeSelect'

interface FilterSelectProps {
  label: string
  /** The option that turns the filter off. */
  all: string
  options: Record<string, string>
  value: string
  onChange: (value: string) => void
  className?: string
}

export function FilterSelect({ label, all, options, value, onChange, className = 'w-full sm:w-44' }: FilterSelectProps) {
  return (
    <NativeSelect aria-label={label} className={className} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{all}</option>
      {Object.entries(options).map(([key, name]) => (
        <option key={key} value={key}>
          {name}
        </option>
      ))}
    </NativeSelect>
  )
}
