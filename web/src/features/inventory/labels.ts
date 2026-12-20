import { env } from '@/config/env'
import type { DonationCondition, ItemType } from '@/types/api'

export const ITEM_LABELS: Record<ItemType, string> = {
  BLANKETS: 'Blankets',
  JACKETS: 'Jackets',
  SWEATERS: 'Sweaters',
  THERMAL_WEAR: 'Thermal wear',
  OTHER: 'Other winter supplies',
}
export const ITEM_TYPES = Object.keys(ITEM_LABELS) as ItemType[]

export const CONDITION_LABELS: Record<DonationCondition, string> = {
  NEW: 'New',
  LIKE_NEW: 'Like new',
  GOOD: 'Good',
  FAIR: 'Fair',
}
export const CONDITIONS = Object.keys(CONDITION_LABELS) as DonationCondition[]

export type StockLevel = 'IN_STOCK' | 'LOW' | 'OUT'

export const STOCK_LEVEL_LABELS: Record<StockLevel, string> = {
  IN_STOCK: 'In stock',
  LOW: 'Low stock',
  OUT: 'Out of stock',
}

export function stockLevel(available: number): StockLevel {
  if (available === 0) return 'OUT'
  return available <= env.lowStockThreshold ? 'LOW' : 'IN_STOCK'
}
