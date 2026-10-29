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
        <div
          className="border-b-2 pb-2 mb-1.5 flex flex-row items-center justify-between gap-3"
          style={{ borderColor: '#1F3864' }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="p-1 rounded border shrink-0 shadow-2xs"
              style={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0' }}
            >
              <InfolegisLogo
                variant="horizontal"
                alt="INFOLEGIS"
                className="h-10 sm:h-11 w-auto max-w-[150px] object-contain"
              />
            </div>
            <div className="text-[11px] leading-tight min-w-0" style={{ color: '#475569' }}>
              <div className="flex items-baseline gap-1.5 truncate">
                <span className="font-black text-sm tracking-tight" style={{ color: '#1F3864' }}>
                  {emitente.nomeFantasia}
                </span>
                <span
                  className="text-[10.5px] font-semibold hidden sm:inline"
                  style={{ color: '#475569' }}
                >
                  &bull; {emitente.razaoSocial}
                </span>
              </div>
              <p className="font-bold text-[10.5px] mt-0.5" style={{ color: '#1e293b' }}>
                CNPJ: <span className="font-mono">{emitente.cnpj}</span>
              </p>
              <p className="text-[9.5px] truncate mt-0.5" style={{ color: '#64748b' }}>
                Sidrolândia - MS • Tel: (67) 3272-5750 e (67) 99932-9516
              </p>
            </div>
          </div>

          {/* Destaque: Número e Valor */}
          <div className="text-right shrink-0">
            <div
              className="inline-block font-mono text-xs font-bold px-2.5 py-0.5 rounded"
              style={{ backgroundColor: '#0F4C81', color: '#ffffff' }}
            >
              Nº {String(recibo.numero).padStart(5, '0')}
            </div>
            <div
              className="text-xl sm:text-2xl font-black tracking-tight leading-tight mt-0.5"
              style={{ color: '#1F3864' }}
            >
              {formatarMoeda(recibo.valor)}
            </div>
            <span
              className="text-[8.5px] font-extrabold uppercase tracking-wider block"
              style={{ color: '#B5A419' }}
            >
              {termoQuadro}
            </span>
          </div>
        </div>

        {/* Corpo: Declaração e Referência */}
        <div className="space-y-1.5 text-xs text-[#334155] leading-snug grow flex flex-col justify-around">
          <div
            className="p-2 rounded border flex items-baseline justify-between gap-2"
            style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }}
          >
            <span
              className="font-bold uppercase text-[9px] tracking-wider shrink-0"
              style={{ color: '#64748b' }}
            >
              Valor por Extenso:
            </span>
            <span
              className="font-extrabold italic text-xs text-right truncate"
              style={{ color: '#0f172a' }}
            >
              ({valorPorExtenso(recibo.valor)})
            </span>
          </div>

          <p className="leading-snug text-[11.5px] sm:text-xs" style={{ color: '#334155' }}>
            <strong style={{ color: '#334155' }}>{termoAcao}:</strong>{' '}
            <span className="font-bold uppercase" style={{ color: '#0f172a' }}>
              {recibo.nome_pessoa}
            </span>
            {recibo.documento && (
              <span style={{ color: '#475569' }}>
                {' '}
                &bull; CPF/CNPJ: <strong style={{ color: '#0f172a' }}>{recibo.documento}</strong>
              </span>
            )}
            {recibo.endereco && (
              <span className="block text-[10px] truncate mt-0.5" style={{ color: '#64748b' }}>
                End: {recibo.endereco}
              </span>
            )}
          </p>

          <div
            className="p-2 rounded border text-[11px] flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
            style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }}
          >
            <div className="min-w-0 flex-1 truncate">
              <strong style={{ color: '#334155' }}>Referente a:</strong>{' '}
              <span className="font-medium" style={{ color: '#0f172a' }}>
                {recibo.descricao}
              </span>
            </div>
            {recibo.forma_pagamento && (
              <div className="text-[10.5px] shrink-0" style={{ color: '#475569' }}>
                <strong style={{ color: '#334155' }}>Forma:</strong> {recibo.forma_pagamento}
              </div>
            )}
          </div>

          {recibo.observacao && (
            <div
              className="text-[10px] italic border-l-2 border-[#B5A419] pl-2 py-0.5 rounded-r truncate"
              style={{ backgroundColor: '#fefce8', color: '#475569' }}
            >
              <strong className="not-italic" style={{ color: '#1e293b' }}>
                Obs:
              </strong>{' '}
              {recibo.observacao}
            </div>
          )}

          <p className="text-[9.5px] pt-0.5 leading-tight" style={{ color: '#64748b' }}>
            Damos plena, geral e irrevogável quitação da quantia acima.
          </p>
        </div>

        {/* Rodapé: Local, Data e Assinatura */}
        <div
          className="pt-2 border-t flex items-end justify-between gap-4 text-[10px] mt-1"
          style={{ borderColor: '#e2e8f0' }}
        >
          <div className="space-y-0.5 leading-tight" style={{ color: '#64748b' }}>
            <p className="font-semibold text-[10.5px]" style={{ color: '#0f172a' }}>
              {emitente.cidadeUf}, {formatarData(recibo.data)}
            </p>
            <p className="text-[8.5px] font-mono" style={{ color: '#94a3b8' }}>
              REF: #{recibo.id ? recibo.id.slice(0, 8) : 'OFICIAL'}
            </p>
          </div>

          <div className="text-center w-[200px] sm:w-[220px] shrink-0">
            <div
              className="border-t-2 border-slate-800 w-full mb-1"
              style={{ borderColor: '#1e293b' }}
            />
            <p
              className="text-[10.5px] font-extrabold uppercase truncate"
              style={{ color: '#1F3864' }}
            >
              {isEntrada ? emitente.nomeFantasia : recibo.nome_pessoa}
            </p>
            <p className="text-[8.5px]" style={{ color: '#64748b' }}>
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
      <div
        className="flex flex-col sm:flex-row items-start justify-between gap-4 border-b-2 pb-4"
        style={{ borderColor: '#1F3864' }}
      >
        <div className="flex items-center gap-3">
          <div
            className="p-1 rounded border shrink-0 shadow-2xs"
            style={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0' }}
          >
            <InfolegisLogo
              variant="horizontal"
              alt="INFOLEGIS"
              className="h-12 w-auto max-w-[170px]"
            />
          </div>
          <div className="space-y-0.5 text-xs" style={{ color: '#475569' }}>
            <div className="flex items-baseline gap-2">
              <span className="font-black text-sm tracking-tight" style={{ color: '#1F3864' }}>
                {emitente.nomeFantasia}
              </span>
              <span className="text-[11px] font-medium" style={{ color: '#475569' }}>
                &bull; {emitente.razaoSocial}
              </span>
            </div>
            <p className="text-[11px] font-semibold" style={{ color: '#1e293b' }}>
              <strong style={{ color: '#0f172a' }}>CNPJ:</strong> {emitente.cnpj}
            </p>
            <p className="text-[10px] flex items-start gap-1" style={{ color: '#475569' }}>
              <MapPin className="h-3 w-3 text-[#B5A419] shrink-0 mt-0.5" />
              <span>{emitente.endereco}</span>
            </p>
            <div className="flex items-center gap-3 text-[10px]" style={{ color: '#475569' }}>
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
          <div
            className="inline-block border rounded px-2.5 py-0.5 font-mono text-xs font-bold"
            style={{ backgroundColor: '#f1f5f9', borderColor: '#cbd5e1', color: '#1F3864' }}
          >
            Nº {String(recibo.numero).padStart(5, '0')}
          </div>
          <div className="mt-1 text-2xl font-black tracking-tight" style={{ color: '#1F3864' }}>
            {formatarMoeda(recibo.valor)}
          </div>
          <span
            className="text-[10px] uppercase tracking-wider font-bold block"
            style={{ color: '#B5A419' }}
          >
            {termoQuadro}
          </span>
        </div>
      </div>

      {/* Corpo */}
      <div className="space-y-3 text-xs sm:text-sm leading-relaxed" style={{ color: '#334155' }}>
        <div
          className="p-3 rounded border"
          style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }}
        >
          <span
            className="font-bold uppercase text-[9px] tracking-wider block mb-0.5"
            style={{ color: '#64748b' }}
          >
            Valor por Extenso
          </span>
          <span className="font-extrabold italic text-sm" style={{ color: '#0f172a' }}>
            ({valorPorExtenso(recibo.valor)})
          </span>
        </div>

        <p style={{ color: '#334155' }}>
          <strong style={{ color: '#334155' }}>{termoAcao}:</strong>{' '}
          <span className="font-bold uppercase" style={{ color: '#0f172a' }}>
            {recibo.nome_pessoa}
          </span>
          {recibo.documento && (
            <span style={{ color: '#475569' }}>
              {' '}
              &bull; CPF/CNPJ: <strong style={{ color: '#0f172a' }}>{recibo.documento}</strong>
            </span>
          )}
          {recibo.endereco && (
            <span className="block text-xs mt-0.5" style={{ color: '#64748b' }}>
              <strong style={{ color: '#475569' }}>Endereço:</strong> {recibo.endereco}
            </span>
          )}
          , a importância supra discriminada de{' '}
          <strong style={{ color: '#0f172a' }}>{formatarMoeda(recibo.valor)}</strong> (
          {valorPorExtenso(recibo.valor)}).
        </p>

        <div
          className="p-2.5 rounded border space-y-1 text-xs"
          style={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0' }}
        >
          <div>
            <strong style={{ color: '#334155' }}>Referente a:</strong>{' '}
            <span className="font-medium" style={{ color: '#0f172a' }}>
              {recibo.descricao}
            </span>
          </div>
          {recibo.forma_pagamento && (
            <div style={{ color: '#475569' }}>
              <strong style={{ color: '#334155' }}>Forma de liquidação:</strong>{' '}
              {recibo.forma_pagamento}
            </div>
          )}
        </div>

        {recibo.observacao && (
          <div
            className="text-xs italic border-l-2 border-[#B5A419] pl-3 py-1 rounded-r"
            style={{ backgroundColor: '#fefce8', color: '#475569' }}
          >
            <strong className="not-italic" style={{ color: '#1e293b' }}>
              Observação:
            </strong>{' '}
            {recibo.observacao}
          </div>
        )}

        <p className="text-xs pt-1 border-t" style={{ borderColor: '#f1f5f9', color: '#64748b' }}>
          Damos plena, geral e irrevogável quitação da quantia acima.
        </p>
      </div>

      {/* Assinatura */}
      <div
        className="pt-4 border-t flex items-end justify-between text-xs"
        style={{ borderColor: '#e2e8f0' }}
      >
        <div className="space-y-0.5" style={{ color: '#64748b' }}>
          <p className="font-semibold" style={{ color: '#0f172a' }}>
            {emitente.cidadeUf}, {formatarData(recibo.data)}
          </p>
          <p className="text-[10px]" style={{ color: '#94a3b8' }}>
            Emitente: {emitente.nomeFantasia} &bull; CNPJ {emitente.cnpj}
          </p>
        </div>

        <div className="text-center w-[220px]">
          <div className="border-t-2 w-full mb-1" style={{ borderColor: '#1e293b' }} />
          <p className="text-xs font-extrabold uppercase" style={{ color: '#1F3864' }}>
            {isEntrada ? emitente.nomeFantasia : recibo.nome_pessoa}
          </p>
          <p className="text-[10px]" style={{ color: '#64748b' }}>
            {isEntrada ? 'Assinatura do Emitente' : 'Assinatura do Recebedor'}
          </p>
        </div>
      </div>
    </div>
  )
}
