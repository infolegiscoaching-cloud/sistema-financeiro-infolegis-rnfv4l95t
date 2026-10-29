import React from 'react'
import type { Recibo } from '@/types/financeiro'
import type { DadosEmitenteFormatados } from '@/contexts/ConfiguracoesContext'
import { formatarMoeda, formatarData } from '@/types/financeiro'
import { InfolegisLogo } from '@/components/InfolegisLogo'
import { valorPorExtenso } from '@/lib/pdfRecibo'
import { MapPin, Phone, Mail } from 'lucide-react'

export interface ReciboCardItemProps {
  recibo: Recibo
  emitente: DadosEmitenteFormatados
  /**
   * Quando true, aplica dimensões ampliadas com altura proporcional de ~91-93mm para ocupar
   * a folha A4 com 3 recibos por folha (297mm), preenchendo melhor a largura e altura.
   */
  compacto?: boolean
  className?: string
}

export function ReciboCardItem({
  recibo,
  emitente,
  compacto = true,
  className = '',
}: ReciboCardItemProps) {
  const isEntrada = recibo.natureza === 'Entrada'
  const termoAcao = isEntrada ? 'Recebemos de' : 'Pagamos a'
  const termoQuadro = isEntrada ? 'RECIBO DE RECEBIMENTO' : 'RECIBO DE PAGAMENTO'

  if (compacto) {
    return (
      <div
        className={`recibo-card-item w-full bg-white border-2 border-[#1F3864] rounded-lg p-3 sm:p-4 text-slate-800 font-sans box-border flex flex-col justify-between ${className}`}
        style={{
          boxSizing: 'border-box',
          minHeight: '89mm',
          maxHeight: '92.5mm',
          height: '92.5mm',
          pageBreakInside: 'avoid',
          breakInside: 'avoid',
        }}
      >
        {/* Topo: Logo + Emitente + Número e Valor */}
        <div className="border-b-2 border-[#1F3864] pb-2 mb-1.5 flex flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="bg-white p-1 rounded border border-slate-200 shrink-0 shadow-2xs">
              <InfolegisLogo
                variant="horizontal"
                alt="INFOLEGIS"
                className="h-10 sm:h-11 w-auto max-w-[150px] object-contain"
              />
            </div>
            <div className="text-[11px] text-slate-600 leading-tight min-w-0">
              <div className="flex items-baseline gap-1.5 truncate">
                <span className="font-black text-sm text-[#1F3864] tracking-tight">
                  {emitente.nomeFantasia}
                </span>
                <span className="text-[10.5px] font-semibold text-slate-700 hidden sm:inline">
                  &bull; {emitente.razaoSocial}
                </span>
              </div>
              <p className="font-bold text-slate-800 text-[10.5px] mt-0.5">
                CNPJ: <span className="font-mono">{emitente.cnpj}</span>
              </p>
              <p className="text-[9.5px] text-slate-500 truncate mt-0.5">
                Sidrolândia - MS • Tel: (67) 3272-5750 e (67) 99932-9516
              </p>
            </div>
          </div>

          {/* Destaque: Número e Valor */}
          <div className="text-right shrink-0">
            <div className="inline-block bg-[#0F4C81] text-white font-mono text-xs font-bold px-2.5 py-0.5 rounded">
              Nº {String(recibo.numero).padStart(5, '0')}
            </div>
            <div className="text-xl sm:text-2xl font-black text-[#1F3864] tracking-tight leading-tight mt-0.5">
              {formatarMoeda(recibo.valor)}
            </div>
            <span className="text-[8.5px] font-extrabold uppercase text-[#B5A419] tracking-wider block">
              {termoQuadro}
            </span>
          </div>
        </div>

        {/* Corpo: Declaração e Referência */}
        <div className="space-y-1.5 text-xs text-slate-700 leading-snug grow flex flex-col justify-around">
          <div className="p-2 bg-slate-50 rounded border border-slate-200 flex items-baseline justify-between gap-2">
            <span className="font-bold text-slate-500 uppercase text-[9px] tracking-wider shrink-0">
              Valor por Extenso:
            </span>
            <span className="font-extrabold text-slate-900 italic text-xs text-right truncate">
              ({valorPorExtenso(recibo.valor)})
            </span>
          </div>

          <p className="leading-snug text-[11.5px] sm:text-xs">
            <strong>{termoAcao}:</strong>{' '}
            <span className="font-bold text-slate-900 uppercase">{recibo.nome_pessoa}</span>
            {recibo.documento && (
              <span className="text-slate-600">
                {' '}
                &bull; CPF/CNPJ: <strong>{recibo.documento}</strong>
              </span>
            )}
            {recibo.endereco && (
              <span className="text-slate-500 block text-[10px] truncate mt-0.5">
                End: {recibo.endereco}
              </span>
            )}
          </p>

          <div className="bg-slate-50/80 p-2 rounded border border-slate-200/80 text-[11px] flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <div className="min-w-0 flex-1 truncate">
              <strong className="text-slate-800">Referente a:</strong>{' '}
              <span className="text-slate-900 font-medium">{recibo.descricao}</span>
            </div>
            {recibo.forma_pagamento && (
              <div className="text-slate-600 text-[10.5px] shrink-0">
                <strong>Forma:</strong> {recibo.forma_pagamento}
              </div>
            )}
          </div>

          {recibo.observacao && (
            <div className="text-[10px] text-slate-600 italic border-l-2 border-[#B5A419] pl-2 py-0.5 bg-amber-50/40 rounded-r truncate">
              <strong className="not-italic text-slate-800">Obs:</strong> {recibo.observacao}
            </div>
          )}

          <p className="text-[9.5px] text-slate-500 pt-0.5 leading-tight">
            Damos plena, geral e irrevogável quitação da quantia acima.
          </p>
        </div>

        {/* Rodapé: Local, Data e Assinatura */}
        <div className="pt-2 border-t border-slate-200 flex items-end justify-between gap-4 text-[10px] mt-1">
          <div className="text-slate-600 space-y-0.5 leading-tight">
            <p className="font-semibold text-slate-900 text-[10.5px]">
              {emitente.cidadeUf}, {formatarData(recibo.data)}
            </p>
            <p className="text-[8.5px] text-slate-400 font-mono">
              REF: #{recibo.id ? recibo.id.slice(0, 8) : 'OFICIAL'}
            </p>
          </div>

          <div className="text-center w-[200px] sm:w-[220px] shrink-0">
            <div className="border-t-2 border-slate-800 w-full mb-1" />
            <p className="text-[10.5px] font-extrabold text-[#1F3864] uppercase truncate">
              {isEntrada ? emitente.nomeFantasia : recibo.nome_pessoa}
            </p>
            <p className="text-[8.5px] text-slate-500">
              {isEntrada ? 'Assinatura do Emitente' : 'Assinatura do Recebedor'}
            </p>
          </div>
        </div>
      </div>
    )
  }

  // Versão cheia (caso usada isolada com espaçamento folgado)
  return (
    <div className={`border-2 border-[#1F3864] rounded-lg p-6 space-y-5 bg-white ${className}`}>
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row items-start justify-between gap-4 border-b-2 border-[#1F3864] pb-4">
        <div className="flex items-center gap-3">
          <div className="bg-white p-1 rounded border border-slate-200 shrink-0 shadow-2xs">
            <InfolegisLogo
              variant="horizontal"
              alt="INFOLEGIS"
              className="h-12 w-auto max-w-[170px]"
            />
          </div>
          <div className="space-y-0.5 text-xs text-slate-600">
            <div className="flex items-baseline gap-2">
              <span className="font-black text-sm text-[#1F3864] tracking-tight">
                {emitente.nomeFantasia}
              </span>
              <span className="text-[11px] font-medium text-slate-700">
                &bull; {emitente.razaoSocial}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-slate-800">
              <strong className="text-slate-900">CNPJ:</strong> {emitente.cnpj}
            </p>
            <p className="text-[10px] text-slate-600 flex items-start gap-1">
              <MapPin className="h-3 w-3 text-[#B5A419] shrink-0 mt-0.5" />
              <span>{emitente.endereco}</span>
            </p>
            <div className="flex items-center gap-3 text-[10px] text-slate-600">
              <span className="flex items-center gap-1">
                <Phone className="h-3 w-3 text-[#B5A419]" />
                (67) 3272-5750 e (67) 99932-9516
              </span>
              <span className="flex items-center gap-1">
                <Mail className="h-3 w-3 text-[#B5A419]" />
                {emitente.email}
              </span>
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="inline-block bg-slate-100 border border-slate-300 rounded px-2.5 py-0.5 font-mono text-xs font-bold text-[#1F3864]">
            Nº {String(recibo.numero).padStart(5, '0')}
          </div>
          <div className="mt-1 text-2xl font-black text-[#1F3864] tracking-tight">
            {formatarMoeda(recibo.valor)}
          </div>
          <span className="text-[10px] uppercase tracking-wider font-bold text-[#B5A419] block">
            {termoQuadro}
          </span>
        </div>
      </div>

      {/* Corpo */}
      <div className="space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
        <div className="p-3 bg-slate-50/80 rounded border border-slate-200">
          <span className="font-bold text-slate-500 uppercase text-[9px] tracking-wider block mb-0.5">
            Valor por Extenso
          </span>
          <span className="font-extrabold text-slate-900 italic text-sm">
            ({valorPorExtenso(recibo.valor)})
          </span>
        </div>

        <p>
          <strong>{termoAcao}:</strong>{' '}
          <span className="font-bold text-slate-900 uppercase">{recibo.nome_pessoa}</span>
          {recibo.documento && (
            <span className="text-slate-600">
              {' '}
              &bull; CPF/CNPJ: <strong>{recibo.documento}</strong>
            </span>
          )}
          {recibo.endereco && (
            <span className="text-slate-500 block text-xs mt-0.5">
              <strong>Endereço:</strong> {recibo.endereco}
            </span>
          )}
          , a importância supra discriminada de{' '}
          <strong className="text-slate-900">{formatarMoeda(recibo.valor)}</strong> (
          {valorPorExtenso(recibo.valor)}).
        </p>

        <div className="bg-white p-2.5 rounded border border-slate-200/80 space-y-1 text-xs">
          <div>
            <strong className="text-slate-800">Referente a:</strong>{' '}
            <span className="text-slate-900 font-medium">{recibo.descricao}</span>
          </div>
          {recibo.forma_pagamento && (
            <div className="text-slate-600">
              <strong className="text-slate-700">Forma de liquidação:</strong>{' '}
              {recibo.forma_pagamento}
            </div>
          )}
        </div>

        {recibo.observacao && (
          <div className="text-xs text-slate-600 italic border-l-2 border-[#B5A419] pl-3 py-1 bg-amber-50/40 rounded-r">
            <strong className="text-slate-800 not-italic">Observação:</strong> {recibo.observacao}
          </div>
        )}

        <p className="text-xs text-slate-600 pt-1 border-t border-slate-100">
          Damos plena, geral e irrevogável quitação da quantia acima.
        </p>
      </div>

      {/* Assinatura */}
      <div className="pt-4 border-t border-slate-200 flex items-end justify-between text-xs">
        <div className="text-slate-600 space-y-0.5">
          <p className="font-semibold text-slate-900">
            {emitente.cidadeUf}, {formatarData(recibo.data)}
          </p>
          <p className="text-[10px] text-slate-400">
            Emitente: {emitente.nomeFantasia} &bull; CNPJ {emitente.cnpj}
          </p>
        </div>

        <div className="text-center w-[220px]">
          <div className="border-t-2 border-slate-800 w-full mb-1" />
          <p className="text-xs font-extrabold text-[#1F3864] uppercase">
            {isEntrada ? emitente.nomeFantasia : recibo.nome_pessoa}
          </p>
          <p className="text-[10px] text-slate-500">
            {isEntrada ? 'Assinatura do Emitente' : 'Assinatura do Recebedor'}
          </p>
        </div>
      </div>
    </div>
  )
}
