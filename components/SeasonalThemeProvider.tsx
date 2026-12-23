'use client'

import { createContext, useContext, useState } from 'react'
import { isNewYearThemeEnabled } from '@/lib/seasonal-theme'

interface SeasonalThemeContextValue {
  newYearEnabled: boolean
  setNewYearEnabled: (value: boolean) => void
}

const SeasonalThemeContext = createContext<SeasonalThemeContextValue | null>(null)

export function SeasonalThemeProvider({
  initialNewYearEnabled,
  children,
}: {
  initialNewYearEnabled: boolean
  children: React.ReactNode
}) {
  const [newYearEnabled, setNewYearEnabled] = useState(initialNewYearEnabled)

  return (
    <SeasonalThemeContext.Provider value={{ newYearEnabled, setNewYearEnabled }}>
      {children}
    </SeasonalThemeContext.Provider>
  )
}

export function useSeasonalThemeControl(): SeasonalThemeContextValue {
  const ctx = useContext(SeasonalThemeContext)
  if (!ctx) {
    return {
      newYearEnabled: isNewYearThemeEnabled(),
      setNewYearEnabled: () => {},
    }
  }
  return ctx
}

export function useNewYearTheme(): boolean {
  const ctx = useContext(SeasonalThemeContext)
  if (!ctx) return isNewYearThemeEnabled()
  return ctx.newYearEnabled
}
