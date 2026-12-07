import * as React from 'react'

import { cn } from '@/lib/utils'

type PushButtonProps = React.ComponentProps<'button'> & {
  /** Any CSS color; defaults to the theme primary. */
  color?: string
}

/**
 * 3D "pushable" button (Uiverse.io community pattern).
 * Styles live in globals.css under `.pushable`.
 */
export function PushButton({ className, color, style, children, ...props }: PushButtonProps) {
  return (
    <button
      className={cn('pushable', className)}
      style={{ ...style, ...(color ? { ['--btn-color' as string]: color } : null) }}
      {...props}
    >
      <span className="pushable-shadow" aria-hidden />
      <span className="pushable-edge" aria-hidden />
      <span className="pushable-front">{children}</span>
    </button>
  )
}
