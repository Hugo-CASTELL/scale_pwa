import type { ReactNode } from 'react'
import { Trans } from 'react-i18next'
import { SOURCES } from '../lib/legal'

const link = 'rounded-sm text-accent underline outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

function External({ href, children }: { href: string; children?: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={link}>
      {children}
    </a>
  )
}

/**
 * Where the nutrition data comes from. Open Food Facts' database is under the ODbL, which
 * requires this attribution wherever its data is shown.
 */
export default function DataSources({ className }: { className?: string }) {
  return (
    <p className={className}>
      <Trans
        i18nKey="legal.sources"
        components={{
          usda: <External href={SOURCES.usda} />,
          off: <External href={SOURCES.openFoodFacts} />,
          odbl: <External href={SOURCES.odbl} />,
        }}
      />
    </p>
  )
}
