'use client'

import { sendGAEvent } from '@next/third-parties/google'

/** Sends a GA4 event; does nothing when Google Analytics is not configured. */
export function track(event: string, params: Record<string, string | number> = {}) {
  if (!process.env.NEXT_PUBLIC_GA_ID) return
  sendGAEvent('event', event, params)
}
