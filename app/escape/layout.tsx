import type { Metadata, Viewport } from 'next'
import { LangProvider } from '@/lib/escape/i18n'
import './escape.css'

export const metadata: Metadata = {
  title: 'The Lost Chamber · La Cámara Perdida',
  description: 'A cooperative escape room for 2 to 8 players inside an Egyptian pyramid. English and Español.',
}

export const viewport: Viewport = { themeColor: '#0a0603' }

export default function EscapeLayout({ children }: { children: React.ReactNode }) {
  return (
    <LangProvider>
      <div className="escape-root">{children}</div>
    </LangProvider>
  )
}
