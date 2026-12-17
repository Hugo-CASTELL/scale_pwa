import { z } from 'zod'

export const emailField = z.string().trim().toLowerCase().pipe(z.email().max(254))

export const requestCodeInput = z.object({
  email: emailField,
})
export type RequestCodeInput = z.infer<typeof requestCodeInput>

export const verifyCodeInput = z.object({
  email: emailField,
  code: z.string().regex(/^\d{6}$/),
})
export type VerifyCodeInput = z.infer<typeof verifyCodeInput>

export const me = z.object({
  id: z.number().int(),
  email: z.string(),
})
export type Me = z.infer<typeof me>
