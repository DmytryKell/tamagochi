'use client'

import { useEffect } from 'react'

/** Errors in the root layout (e.g. the header). Renders its own document. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <html lang="uk">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          fontFamily: 'system-ui, sans-serif',
          textAlign: 'center',
          padding: 24,
        }}
      >
        <title>Щось пішло не так</title>
        <div>
          <h1 style={{ fontSize: 28, margin: '0 0 8px' }}>Щось пішло не так</h1>
          <p style={{ color: '#71717a', margin: '0 0 20px' }}>Спробуйте ще раз трохи пізніше.</p>
          <button
            onClick={() => retry()}
            style={{
              padding: '10px 20px',
              borderRadius: 12,
              border: 0,
              background: '#7c3aed',
              color: 'white',
              fontSize: 16,
              cursor: 'pointer',
            }}
          >
            Спробувати знову
          </button>
        </div>
      </body>
    </html>
  )
}
