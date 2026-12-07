import { cn } from '@/lib/utils'

type Props = {
  color: string
  mood?: number
  className?: string
  title?: string
}

/** A small generated creature drawn in SVG; its face follows the mood. */
export function PetAvatar({ color, mood = 80, className, title }: Props) {
  // Mouth curve: smile when happy, frown when sad.
  const curve = Math.round(((mood - 50) / 50) * 8)
  return (
    <svg
      viewBox="0 0 120 120"
      role="img"
      aria-label={title ?? 'Тамагочі'}
      className={cn('pet-bob h-full w-full', className)}
    >
      <ellipse cx="60" cy="110" rx="34" ry="6" fill="currentColor" opacity="0.12" />
      {/* ears */}
      <path d="M30 38 L24 12 L48 28 Z" fill={color} />
      <path d="M90 38 L96 12 L72 28 Z" fill={color} />
      {/* body */}
      <path
        d="M60 20c26 0 42 20 42 48s-14 38-42 38-42-10-42-38 16-48 42-48z"
        fill={color}
      />
      <ellipse cx="60" cy="78" rx="24" ry="20" fill="white" opacity="0.35" />
      {/* eyes */}
      <g className="pet-eye">
        <ellipse cx="45" cy="56" rx="6" ry="8" fill="#1f1235" />
        <circle cx="47" cy="53" r="2" fill="white" />
      </g>
      <g className="pet-eye">
        <ellipse cx="75" cy="56" rx="6" ry="8" fill="#1f1235" />
        <circle cx="77" cy="53" r="2" fill="white" />
      </g>
      {/* cheeks */}
      <circle cx="36" cy="70" r="5" fill="#ff7aa8" opacity="0.5" />
      <circle cx="84" cy="70" r="5" fill="#ff7aa8" opacity="0.5" />
      {/* mouth */}
      <path
        d={`M50 72 Q60 ${72 + curve} 70 72`}
        stroke="#1f1235"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  )
}
