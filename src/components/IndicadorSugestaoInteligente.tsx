import React from 'react'
import { Sparkles, BrainCircuit, Check, Info } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { ResultadoSugestao } from '@/services/classificacaoInteligente'
import { COR_AZUL_SETOR_PADRAO, normalizarCorSetor } from '@/services/setores'
import { SETORES, type Setor } from '@/types/financeiro'

interface IndicadorSugestaoInteligenteProps {
  sugestao: ResultadoSugestao | null
  setorAtual: Setor
  cursoAtual?: string
  sugestaoAtiva?: boolean
  className?: string
}

export function IndicadorSugestaoInteligente({
  sugestao,
  setorAtual,
  cursoAtual,
  sugestaoAtiva = true,
  className = '',
}: IndicadorSugestaoInteligenteProps) {
  if (!sugestao || !sugestaoAtiva) return null

  const setorInfo = SETORES[sugestao.setor]
  const isMesmoSetor = sugestao.setor === setorAtual
  const isOrigemAprendida = sugestao.origemSugestao === 'aprendizado'

  return (
    <div
      className={`flex items-center gap-1.5 p-2 rounded-md border text-xs transition-all duration-200 ${
        isMesmoSetor
          ? isOrigemAprendida
            ? 'bg-purple-50/70 border-purple-200 text-purple-900'
            : 'bg-sky-50/70 border-sky-200 text-sky-900'
          : 'bg-amber-50/70 border-amber-200 text-amber-900'
      } ${className}`}
    >
      <div className="flex items-center gap-1 shrink-0">
        {isOrigemAprendida ? (
          <BrainCircuit className="h-3.5 w-3.5 text-purple-600 animate-pulse" />
        ) : (
          <Sparkles className="h-3.5 w-3.5 text-sky-600" />
        )}
      </div>

      <div className="flex-1 flex flex-wrap items-center gap-1.5 leading-snug">
        <span className="font-semibold">
          {isOrigemAprendida ? 'Aprendizado automático:' : 'Sugerido automaticamente:'}
        </span>

        <Badge
          variant="outline"
          className="text-[10px] font-bold px-1.5 py-0 border-0 text-white"
          style={{ backgroundColor: normalizarCorSetor(setorInfo?.cor || COR_AZUL_SETOR_PADRAO) }}
        >
          {setorInfo?.nome || sugestao.setor}
          {sugestao.curso && ` • ${sugestao.curso}`}
        </Badge>

        <span className="text-[11px] opacity-80">({sugestao.justificativa})</span>

        {!isMesmoSetor && (
          <span className="text-[11px] text-amber-700 font-medium ml-auto">
            (Você alterou para outro setor)
          </span>
        )}
      </div>
    </div>
  )
}
