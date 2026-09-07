import { createContext, useContext, useState, useMemo, type ReactNode } from 'react'

export interface MonthOption {
  year: number
  month: number // 1 to 12
  value: string // '2026-09'
  label: string // 'Setembro 2026'
}

interface MonthFilterContextType {
  selectedMonth: string
  setSelectedMonth: (val: string) => void
  currentOption: MonthOption
  options: MonthOption[]
}

const MonthFilterContext = createContext<MonthFilterContextType | undefined>(undefined)

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

export function MonthFilterProvider({ children }: { children: ReactNode }) {
  const options = useMemo<MonthOption[]>(() => {
    const list: MonthOption[] = []
    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth() + 1 // 1-12

    // Gerar opções cobrindo últimos 6 meses até próximos 6 meses
    for (let offset = -6; offset <= 6; offset++) {
      let targetMonth = currentMonth + offset
      let targetYear = currentYear
      while (targetMonth < 1) {
        targetMonth += 12
        targetYear -= 1
      }
      while (targetMonth > 12) {
        targetMonth -= 12
        targetYear += 1
      }
      const val = `${targetYear}-${String(targetMonth).padStart(2, '0')}`
      list.push({
        year: targetYear,
        month: targetMonth,
        value: val,
        label: `${MESES[targetMonth - 1]} ${targetYear}`,
      })
    }
    return list
  }, [])

  const defaultMonthValue = useMemo(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  }, [])

  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonthValue)

  const currentOption = useMemo(() => {
    const found = options.find((opt) => opt.value === selectedMonth)
    if (found) return found
    const [y, m] = selectedMonth.split('-').map(Number)
    return {
      year: y,
      month: m,
      value: selectedMonth,
      label: `${MESES[(m || 1) - 1]} ${y}`,
    }
  }, [options, selectedMonth])

  return (
    <MonthFilterContext.Provider
      value={{
        selectedMonth,
        setSelectedMonth,
        currentOption,
        options,
      }}
    >
      {children}
    </MonthFilterContext.Provider>
  )
}

export function useMonthFilter() {
  const ctx = useContext(MonthFilterContext)
  if (!ctx) {
    throw new Error('useMonthFilter deve ser usado dentro de MonthFilterProvider')
  }
  return ctx
}
