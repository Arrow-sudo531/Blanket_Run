export const deliveryKeys = {
  all: ['deliveries'] as const,
  available: ['deliveries', 'available'] as const,
  mine: ['deliveries', 'mine'] as const,
  one: (deliveryId: string) => ['deliveries', 'one', deliveryId] as const,
}
export const volunteerKey = ['volunteer'] as const
export const planKey = (planId: string) => ['plans', planId] as const
