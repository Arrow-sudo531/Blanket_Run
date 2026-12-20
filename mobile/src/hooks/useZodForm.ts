import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, type DefaultValues, type FieldValues, type Path } from 'react-hook-form'
import type { z } from 'zod'
import type { ApiError } from '@/services/apiClient'

/**
 * A form that is checked by a schema. The server's messages about fields appear next to them too.
 *
 * @returns also `message`, for an error that belongs to no field of the form
 */
export function useZodForm<I extends FieldValues, O extends FieldValues>(
  schema: z.ZodType<O, I>,
  defaultValues: DefaultValues<I>,
  error: ApiError | null = null,
) {
  const form = useForm<I, unknown, O>({ resolver: zodResolver(schema), defaultValues })
  const { setError } = form
  const known = error ? Object.keys(error.fields).filter((name) => name in defaultValues) : []
  useEffect(() => {
    if (!error) return
    Object.entries(error.fields).forEach(([name, message]) => setError(name as Path<I>, { message }))
  }, [error, setError])
  return { ...form, unplacedError: known.length > 0 ? null : error }
}
