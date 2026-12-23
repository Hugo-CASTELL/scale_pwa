import type { LucideIcon } from 'lucide-react'
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components'

const base = [
  'transition duration-150 outline-none',
  'data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent',
  'data-[disabled]:opacity-50',
].join(' ')

type Variant = 'primary' | 'secondary' | 'link'

const variants: Record<Variant, string> = {
  primary: [
    'rounded-lg bg-accent text-paper py-2 font-semibold',
    'data-[hovered]:bg-accent/90 data-[pressed]:scale-98',
  ].join(' '),
  secondary: 'rounded-lg border border-line px-3 py-1 data-[hovered]:bg-field',
  link: 'rounded-sm text-accent data-[hovered]:underline data-[disabled]:text-ink-2 data-[disabled]:opacity-100',
}

type ButtonProps = Omit<AriaButtonProps, 'className'> & {
  variant?: Variant
  className?: string
}

/** Text button. Not full width by default: pass `className="w-full"` where it should be. */
export function Button({ variant = 'primary', className, children, ...props }: ButtonProps) {
  return (
    <AriaButton {...props} className={`${base} ${variants[variant]} ${className ?? ''}`}>
      {children}
    </AriaButton>
  )
}

type CircleVariant = 'solid' | 'ghost'

const circleVariants: Record<CircleVariant, string> = {
  solid: 'bg-ink text-paper data-[pressed]:scale-95',
  ghost: 'text-ink data-[hovered]:bg-field',
}

type CircleButtonProps = Omit<AriaButtonProps, 'className' | 'children'> & {
  icon: LucideIcon
  /** What screen readers announce. */
  label: string
  variant?: CircleVariant
  className?: string
}

/** Round icon-only button. */
export function CircleButton({ icon: Icon, label, variant = 'solid', className, ...props }: CircleButtonProps) {
  return (
    <AriaButton
      {...props}
      aria-label={label}
      className={`${base} flex size-11 shrink-0 items-center justify-center rounded-full ${circleVariants[variant]} ${className ?? ''}`}
    >
      <Icon className="size-6" aria-hidden />
    </AriaButton>
  )
}
