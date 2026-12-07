import { ImageResponse } from 'next/og'

import { siteConfig } from '@/lib/site'

export const alt = siteConfig.name
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 60,
          background: 'linear-gradient(135deg, #ede9fe 0%, #fce7f3 100%)',
          fontSize: 72,
          fontWeight: 800,
          color: '#1f1235',
        }}
      >
        <svg width="260" height="260" viewBox="0 0 120 120">
          <path d="M30 38 L24 12 L48 28 Z" fill="#a78bfa" />
          <path d="M90 38 L96 12 L72 28 Z" fill="#a78bfa" />
          <path d="M60 20c26 0 42 20 42 48s-14 38-42 38-42-10-42-38 16-48 42-48z" fill="#a78bfa" />
          <ellipse cx="45" cy="56" rx="6" ry="8" fill="#1f1235" />
          <ellipse cx="75" cy="56" rx="6" ry="8" fill="#1f1235" />
          <path d="M50 72 Q60 80 70 72" stroke="#1f1235" strokeWidth="3" fill="none" strokeLinecap="round" />
        </svg>
        <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 700 }}>
          <span>Tamagochi World</span>
          <span style={{ fontSize: 36, fontWeight: 500, marginTop: 16 }}>
            Create a virtual pet and care for it with friends
          </span>
        </div>
      </div>
    ),
    size
  )
}
