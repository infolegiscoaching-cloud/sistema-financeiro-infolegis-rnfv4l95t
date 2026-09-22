import { useState, useEffect } from 'react'
import { Calendar, ChevronDown, Check, X, CalendarDays, SlidersHorizontal } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { cn } from '@/lib/utils'

export type ModoPeriodo = 'mes' | 'intervalo'

export interface PeriodoFilterValue {
  modo: ModoPeriodo
  mes: string // formato 'YYYY-MM'
  dataInicio: string // formato 'YYYY-MM-DD'
  dataFim: string // formato 'YYYY-MM-DD'
  apenasMes: boolean // no modo mês, se filtra apenas o mês ou 'todos'
}

export interface PeriodoFilterPopoverProps {
  modo: ModoPeriodo
  onModoChange: (novoModo: ModoPeriodo) => void
  mes: string
  onMesChange?: (novoMes: string) => void
  dataInicio: string
  onDataInicioChange: (data: string) => void
  dataFim: string
  onDataFimChange: (data: string) => void
  apenasMes?: boolean
  onApenasMesChange?: (apenas: boolean) => void
  onAplicar?: (valores: {
    modo: ModoPeriodo
    mes: string
    dataInicio: string
    dataFim: string
    apenasMes: boolean
  }) => void
  className?: string
  align?: 'start' | 'center' | 'end'
}

function formatarDataIsoBr(dataIso: string): string {
  if (!dataIso) return ''
  const partes = dataIso.split('-')
  if (partes.length !== 3) return dataIso
  return `${partes[2]}/${partes[1]}/${partes[0]}`
}

export function PeriodoFilterPopover({
  modo,
  onModoChange,
  mes,
  onMesChange,
  dataInicio,
  onDataInicioChange,
  dataFim,
  onDataFimChange,
  apenasMes = true,
  onApenasMesChange,
  onAplicar,
  className,
  align = 'end',
}: PeriodoFilterPopoverProps) {
  const { options, currentOption, setSelectedMonth } = useMonthFilter()
  const [aberto, setAberto] = useState(false)

  // Estado temporário (draft) para permitir que o usuário altere as opções no popover
  // e confirme no botão "Aplicar", ou feche sem salvar
  const [tempModo, setTempModo] = useState<ModoPeriodo>(modo)
  const [tempMes, setTempMes] = useState<string>(mes)
  const [tempDataInicio, setTempDataInicio] = useState<string>(dataInicio)
  const [tempDataFim, setTempDataFim] = useState<string>(dataFim)
  const [tempApenasMes, setTempApenasMes] = useState<boolean>(apenasMes)

  // Sincroniza o estado temporário ao abrir o popover ou quando as props mudarem
  useEffect(() => {
    if (aberto) {
      setTempModo(modo)
      setTempMes(mes)
      setTempDataInicio(dataInicio)
      setTempDataFim(dataFim)
      setTempApenasMes(apenasMes)
    }
  }, [aberto, modo, mes, dataInicio, dataFim, apenasMes])

  // Rótulo exibido no botão azul principal
  const labelBotao = (() => {
    if (modo === 'intervalo') {
      if (dataInicio && dataFim) {
        return `${formatarDataIsoBr(dataInicio)} – ${formatarDataIsoBr(dataFim)}`
      }
      if (dataInicio) {
        return `A partir de ${formatarDataIsoBr(dataInicio)}`
      }
      if (dataFim) {
        return `Até ${formatarDataIsoBr(dataFim)}`
      }
      return 'Intervalo (Todas as datas)'
    }

    // Modo Mês
    if (!apenasMes) {
      return 'Todos os Meses'
    }
    const opt = options.find((o) => o.value === mes)
    return opt ? opt.label : currentOption.label
  })()

  const handleLimparIntervalo = () => {
    setTempDataInicio('')
    setTempDataFim('')
  }

  const handleAplicar = () => {
    onModoChange(tempModo)
    if (onMesChange) {
      onMesChange(tempMes)
    } else {
      setSelectedMonth(tempMes)
    }
    onDataInicioChange(tempDataInicio)
    onDataFimChange(tempDataFim)
    if (onApenasMesChange) {
      onApenasMesChange(tempApenasMes)
    }

    if (onAplicar) {
      onAplicar({
        modo: tempModo,
        mes: tempMes,
        dataInicio: tempDataInicio,
        dataFim: tempDataFim,
        apenasMes: tempApenasMes,
      })
    }
    setAberto(false)
  }

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="default"
          className={cn(
            'bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold text-xs sm:text-xs h-9 px-3.5 shadow-sm inline-flex items-center gap-2 rounded-lg transition-colors border border-transparent shrink-0',
            className,
          )}
          title="Filtrar por período"
        >
          <Calendar className="h-4 w-4 text-white shrink-0" />
          <span className="truncate max-w-[210px] sm:max-w-[260px]">{labelBotao}</span>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 text-white/80 shrink-0 transition-transform duration-200',
              aberto && 'rotate-180',
            )}
          />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align={align}
        sideOffset={6}
        className="w-[320px] sm:w-[350px] p-0 bg-white border-[#E5E9F0] shadow-xl rounded-xl z-50 text-slate-800"
      >
        {/* Cabeçalho do Popover */}
        <div className="p-3.5 border-b border-[#E5E9F0] bg-slate-50/70 rounded-t-xl flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <CalendarDays className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-800 leading-none">Filtro de Período</h4>
              <p className="text-[10px] text-slate-500 mt-0.5">Selecione o recorte temporal</p>
            </div>
          </div>
          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[#0F4C81]/10 text-[#0F4C81]">
            {tempModo === 'mes' ? 'Mensal' : 'Intervalo'}
          </span>
        </div>

        {/* Corpo do Popover */}
        <div className="p-3.5 space-y-3.5">
          {/* Alternância de Modo (Abas / Segmented control) */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-semibold text-slate-600">Modo de seleção</Label>
            <div className="grid grid-cols-2 rounded-lg border border-[#E5E9F0] bg-slate-100/80 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTempModo('mes')}
                className={cn(
                  'py-1.5 px-3 rounded-md font-medium text-xs transition-all flex items-center justify-center gap-1.5',
                  tempModo === 'mes'
                    ? 'bg-white text-[#0F4C81] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                <Calendar className="h-3.5 w-3.5" />
                Mês específico
              </button>
              <button
                type="button"
                onClick={() => setTempModo('intervalo')}
                className={cn(
                  'py-1.5 px-3 rounded-md font-medium text-xs transition-all flex items-center justify-center gap-1.5',
                  tempModo === 'intervalo'
                    ? 'bg-white text-[#0F4C81] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Intervalo de datas
              </button>
            </div>
          </div>

          {/* Conteúdo específico: Modo Mês */}
          {tempModo === 'mes' && (
            <div className="space-y-2.5 pt-1">
              <div className="space-y-1.5">
                <Label
                  htmlFor="popover-seletor-mes"
                  className="text-[11px] font-semibold text-slate-700"
                >
                  Mês de referência
                </Label>
                <Select value={tempMes} onValueChange={setTempMes}>
                  <SelectTrigger
                    id="popover-seletor-mes"
                    className="h-9 text-xs bg-slate-50 border-[#E5E9F0] focus:ring-[#0F4C81]"
                  >
                    <SelectValue placeholder="Selecione o mês" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-[#E5E9F0] max-h-56">
                    {options.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} className="text-xs">
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Opção para alternar entre "Apenas o mês selecionado" e "Ver todos os meses" */}
              <div className="pt-1">
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-[#E5E9F0]">
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold text-slate-800">
                      Restringir apenas a este mês
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {tempApenasMes
                        ? 'Exibindo lançamentos com vencimento no mês'
                        : 'Exibindo todos os meses sem restrição'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTempApenasMes(!tempApenasMes)}
                    className={cn(
                      'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:ring-offset-2',
                      tempApenasMes ? 'bg-[#0F4C81]' : 'bg-slate-300',
                    )}
                    role="switch"
                    aria-checked={tempApenasMes}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out',
                        tempApenasMes ? 'translate-x-4' : 'translate-x-0',
                      )}
                    />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Conteúdo específico: Modo Intervalo de Datas */}
          {tempModo === 'intervalo' && (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label
                    htmlFor="popover-data-inicio"
                    className="text-[11px] font-semibold text-slate-700"
                  >
                    Data início (De)
                  </Label>
                  <Input
                    id="popover-data-inicio"
                    type="date"
                    value={tempDataInicio}
                    onChange={(e) => setTempDataInicio(e.target.value)}
                    className="h-8 text-xs bg-slate-50 border-[#E5E9F0] px-2"
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="popover-data-fim"
                    className="text-[11px] font-semibold text-slate-700"
                  >
                    Data fim (Até)
                  </Label>
                  <Input
                    id="popover-data-fim"
                    type="date"
                    value={tempDataFim}
                    onChange={(e) => setTempDataFim(e.target.value)}
                    className="h-8 text-xs bg-slate-50 border-[#E5E9F0] px-2"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] text-slate-500">
                  {tempDataInicio && tempDataFim
                    ? 'Intervalo customizado definido'
                    : 'Deixe em branco para todas as datas'}
                </span>
                {(tempDataInicio || tempDataFim) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleLimparIntervalo}
                    className="h-6 px-2 text-[11px] text-rose-600 hover:text-rose-700 hover:bg-rose-50 flex items-center gap-1"
                  >
                    <X className="h-3 w-3" />
                    Limpar datas
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Rodapé com Ações */}
        <div className="p-3 bg-slate-50 border-t border-[#E5E9F0] rounded-b-xl flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setAberto(false)}
            className="h-8 text-xs text-slate-600 hover:bg-slate-200/60"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleAplicar}
            className="h-8 text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold px-4 shadow-sm flex items-center gap-1.5"
          >
            <Check className="h-3.5 w-3.5" />
            Aplicar
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export default PeriodoFilterPopover
