import { Link } from 'react-router-dom'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../lib/cn'

type Variant = 'primary' | 'ghost' | 'outline'
type Size = 'sm' | 'md'

const base =
  'focus-ring inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-colors duration-200'
const variants: Record<Variant, string> = {
  primary: 'bg-lime text-midnight hover:bg-paper',
  outline: 'border border-line text-paper hover:border-lime hover:text-lime',
  ghost: 'text-paper hover:text-lime',
}
const sizes: Record<Size, string> = {
  sm: 'h-10 px-5 text-small',
  md: 'h-12 px-7 text-body',
}

type Common = { variant?: Variant; size?: Size; className?: string; children: ReactNode }
type AsLink = Common & { to: string } & Omit<ComponentProps<typeof Link>, 'to' | 'className'>
type AsAnchor = Common & { href: string } & Omit<ComponentProps<'a'>, 'className'>
type AsButton = Common & Omit<ComponentProps<'button'>, 'className'>

export default function Button(props: AsLink | AsAnchor | AsButton) {
  const { variant = 'primary', size = 'md', className, children, ...rest } = props as Common & Record<string, unknown>
  const cls = cn(base, variants[variant], sizes[size], className)
  if ('to' in rest) return <Link {...(rest as object)} to={rest.to as string} className={cls}>{children}</Link>
  if ('href' in rest) return <a {...(rest as object)} className={cls}>{children}</a>
  return <button type="button" {...(rest as object)} className={cls}>{children}</button>
}
