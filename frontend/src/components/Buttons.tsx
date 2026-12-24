import type { LucideIcon } from 'lucide-react'
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components'

const base = [
  'transition duration-150 outline-none',
  'data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent',
  'data-[disabled]:opacity-50',
].join(' ')

type Variant = 'primary' | 'danger' | 'secondary' | 'link'

const variants: Record<Variant, string> = {
  primary: [
    'rounded-full bg-accent text-paper py-2 font-semibold',
    'data-[hovered]:bg-accent/90 data-[pressed]:scale-98',
  ].join(' '),
  /** For what can't be undone, like deleting the account. */
  danger: [
    'rounded-full bg-alert text-paper py-2 font-semibold',
    'data-[hovered]:bg-alert/90 data-[pressed]:scale-98',
  ].join(' '),
  secondary: 'rounded-full border border-line px-4 py-1 data-[hovered]:bg-field',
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

type CircleVariant = 'solid' | 'ghost' | 'discrete'

const circleVariants: Record<CircleVariant, string> = {
  solid: 'bg-ink text-paper data-[pressed]:scale-95',
  ghost: 'text-ink data-[hovered]:bg-field',
  /** Seen without standing out: a thin border on a background a shade off the page's. */
  discrete: 'border border-line bg-field text-ink data-[hovered]:bg-line/40 data-[pressed]:scale-95',
}

type CircleSize = 'sm' | 'md' | 'lg'

/** The circle, then its icon. md (44px) is the smallest comfortable touch target. */
const circleSizes: Record<CircleSize, [string, string]> = {
  sm: ['size-8', 'size-4'],
  md: ['size-11', 'size-6'],
  lg: ['size-14', 'size-7'],
}

type CircleButtonProps = Omit<AriaButtonProps, 'className' | 'children'> & {
  icon: LucideIcon
  /** What screen readers announce. */
  label: string
  variant?: CircleVariant
  size?: CircleSize
  className?: string
}

/** Round icon-only button. */
export function CircleButton({ icon: Icon, label, variant = 'solid', size = 'md', className, ...props }: CircleButtonProps) {
  const [circle, icon] = circleSizes[size]
  return (
    <AriaButton
      {...props}
      aria-label={label}
      className={`${base} flex ${circle} shrink-0 items-center justify-center rounded-full ${circleVariants[variant]} ${className ?? ''}`}
    >
      <Icon className={icon} aria-hidden />
    </AriaButton>
  )
}
