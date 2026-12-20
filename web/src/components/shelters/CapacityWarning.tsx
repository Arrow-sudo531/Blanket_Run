/** Over-occupancy is a fact to record, not a mistake to prevent. */
export function CapacityWarning({ occupants, capacity }: { occupants: string; capacity: number }) {
  return Number(occupants) > capacity && capacity > 0 ? (
    <p role="status" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950">
      This is more than the shelter's capacity. You can save it if the number is right.
    </p>
  ) : null
}
