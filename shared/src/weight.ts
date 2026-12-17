import { z } from 'zod'

export const weightInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weightKg: z.number().positive().max(500),
})
export type WeightInput = z.infer<typeof weightInput>