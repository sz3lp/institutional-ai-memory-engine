import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Privacy Memory — Mission Control',
  description: 'Browse MEMORY.md and memory roots safely (server-side read).',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          fontFamily:
            'ui-sans-serif, system-ui, Segoe UI, Roboto, Helvetica, Arial, sans-serif',
          background: '#0b0f14',
          color: '#e6edf3',
          minHeight: '100vh',
        }}
      >
        {children}
      </body>
    </html>
  )
}
