import { useState } from 'react'
import {
  Printer,
  X,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
  Download,
  Loader2,
  FileText,
  CreditCard,
  Scissors,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Recibo } from '@/types/financeiro'
import { formatarMoeda, formatarData } from '@/types/financeiro'
import { InfolegisLogo } from '@/components/InfolegisLogo'
import { useConfiguracoes, EMITENTE_FALLBACK } from '@/contexts/ConfiguracoesContext'
import {
  baixarPdfRecibo,
  getNomeArquivoRecibo,
  valorPorExtenso,
  VIAS_CARNE,
  type LayoutRecibo,
  type ViaCarneInfo,
} from '@/lib/pdfRecibo'
import { useToast } from '@/hooks/use-toast'

// Dados oficiais do emitente (exportado para compatibilidade retroativa como fallback)
export const DADOS_EMITENTE = EMITENTE_FALLBACK

export { valorPorExtenso }

interface ReciboModalProps {
  recibo: Recibo | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ReciboModal({ recibo, open, onOpenChange }: ReciboModalProps) {
  const { emitente } = useConfiguracoes()
  const { toast } = useToast()
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const [layout, setLayout] = useState<LayoutRecibo>('a4')

  if (!recibo) return null

  const handleImprimir = () => {
    window.print()
  }

  const handleBaixarPdf = async () => {
    if (gerandoPdf) return
    setGerandoPdf(true)
    try {
      const nomeArquivo =
        layout === 'carne'
          ? getNomeArquivoRecibo(recibo).replace('.pdf', '-Carne.pdf')
          : getNomeArquivoRecibo(recibo)
      await baixarPdfRecibo(recibo, emitente, layout)
      toast({
        title: 'PDF gerado com sucesso!',
        description: `O arquivo "${nomeArquivo}" foi baixado no formato ${
          layout === 'carne' ? 'Carnê (3 vias)' : 'A4 Vertical'
        }.`,
      })
    } catch (err) {
      console.error('Erro ao gerar PDF do recibo:', err)
      toast({
        title: 'Erro ao gerar PDF',
        description:
          'Não foi possível baixar o recibo em formato PDF. Tente novamente ou use a impressão.',
        variant: 'destructive',
      })
    } finally {
      setGerandoPdf(false)
    }
  }

  const isEntrada = recibo.natureza === 'Entrada'
  const termoAcao = isEntrada ? 'Recebemos de' : 'Pagamos a'
  const termoQuadro = isEntrada ? 'RECIBO DE RECEBIMENTO' : 'RECIBO DE PAGAMENTO'

  const renderViaCarne = (via: ViaCarneInfo, idx: number) => {
    return (
      <div
        key={idx}
        className="w-[90mm] min-w-[280px] max-w-[320px] bg-white border-2 border-[#1F3864] rounded-md p-3 flex flex-col justify-between shrink-0 shadow-xs print:shadow-none print:border-[#1F3864] text-slate-800"
        style={{ minHeight: '198mm' }}
      >
        {/* Identificador da Via */}
        <div className="bg-[#1F3864] text-white text-[10.5px] font-bold uppercase tracking-wider text-center py-1 px-2 rounded mb-2">
          {via.destinatarioVia}
        </div>

        {/* Topo: Logo + Identificação Compacta */}
        <div className="border-b-2 border-[#1F3864] pb-2 mb-2 text-center">
          <div className="flex justify-center items-center mb-1.5">
            <InfolegisLogo
              variant="horizontal"
              alt="INFOLEGIS"
              className="h-9 w-auto max-w-[160px] object-contain"
            />
          </div>
          <div className="font-black text-xs text-[#1F3864] leading-tight">
            {emitente.nomeFantasia}
          </div>
          <div className="text-[9.5px] text-slate-700 font-semibold mt-0.5">
            CNPJ: {emitente.cnpj}
          </div>
          <div className="text-[8.5px] text-slate-500 leading-tight mt-0.5">
            {emitente.cidadeUf} &bull; Tel: {emitente.telefones}
          </div>

          {/* Faixa Número e Valor */}
          <div className="mt-2 pt-2 border-t border-dashed border-slate-300 flex items-center justify-between">
            <div className="text-left">
              <span className="inline-block bg-[#0F4C81] text-white font-mono text-[10px] font-bold px-1.5 py-0.5 rounded">
                Nº {String(recibo.numero).padStart(5, '0')}
              </span>
              <span className="block text-[8px] font-bold text-[#B5A419] uppercase mt-0.5">
                {termoQuadro}
              </span>
            </div>
            <div className="text-right text-base font-black text-[#1F3864] tracking-tight">
              {formatarMoeda(recibo.valor)}
            </div>
          </div>
        </div>

        {/* Corpo do Recibo Carnê */}
        <div className="space-y-2 text-[10px] text-slate-700 leading-snug grow">
          <div className="p-1.5 bg-slate-50 rounded border border-slate-200">
            <span className="font-bold text-slate-500 uppercase text-[8px] tracking-wide block">
              Valor por Extenso
            </span>
            <span className="font-extrabold text-slate-900 italic text-[10px]">
              ({valorPorExtenso(recibo.valor)})
            </span>
          </div>

          <p className="leading-tight">
            <strong>{termoAcao}:</strong>{' '}
            <span className="font-bold text-slate-900 uppercase">{recibo.nome_pessoa}</span>
            {recibo.documento && (
              <span className="text-slate-600 block text-[9.5px]">
                CPF/CNPJ: <strong>{recibo.documento}</strong>
              </span>
            )}
            {recibo.endereco && (
              <span className="text-slate-500 block text-[8.5px] mt-0.5 leading-tight">
                End: {recibo.endereco}
              </span>
            )}
          </p>

          <div className="bg-slate-50/80 p-2 rounded border border-slate-200/80 text-[9.5px] space-y-0.5">
            <div>
              <strong className="text-slate-800">Referente a:</strong>{' '}
              <span className="text-slate-900">{recibo.descricao}</span>
            </div>
            {recibo.forma_pagamento && (
              <div className="text-slate-600 text-[8.5px]">
                <strong>Forma:</strong> {recibo.forma_pagamento}
              </div>
            )}
          </div>

          {recibo.observacao && (
            <div className="text-[8.5px] text-slate-600 italic border-l-2 border-[#B5A419] pl-2 py-0.5 bg-amber-50/50 rounded-r">
              <strong className="not-italic text-slate-800">Obs:</strong> {recibo.observacao}
            </div>
          )}

          <p className="text-[8px] text-slate-500 pt-1 leading-tight border-t border-slate-100">
            Damos plena, geral e irrevogável quitação da quantia acima.
          </p>
        </div>

        {/* Data e Assinatura */}
        <div className="pt-2 border-t border-slate-200 text-[9px] space-y-2 mt-auto">
          <div className="text-center text-slate-600 text-[8.5px]">
            <strong>{emitente.cidadeUf}</strong>, {formatarData(recibo.data)}
          </div>

          <div className="text-center space-y-0.5 w-[85%] mx-auto">
            <div className="border-t border-slate-800 w-full pt-1" />
            <p className="text-[9px] font-extrabold text-[#1F3864] uppercase truncate">
              {isEntrada ? emitente.nomeFantasia : recibo.nome_pessoa}
            </p>
            <p className="text-[7.5px] text-slate-500">
              {isEntrada ? 'Assinatura do Emitente' : 'Assinatura do Recebedor'}
            </p>
          </div>

          <div className="pt-1 border-t border-dotted border-slate-300 flex items-center justify-between text-[7.5px] text-slate-400">
            <span>INFOLEGIS &bull; 9x20cm</span>
            <span className="font-mono">#{recibo.id.slice(0, 6)}</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`bg-[#151821] border-[#222736] text-slate-100 p-0 overflow-hidden shadow-2xl print:border-none print:shadow-none print:max-w-full print:bg-white print:text-slate-900 transition-all ${
          layout === 'carne' ? 'sm:max-w-5xl' : 'sm:max-w-3xl'
        }`}
      >
        {/* Barra superior de ações e Seletor de Layout (oculta na impressão) */}
        <div className="px-6 py-3.5 bg-[#0B0C11]/90 border-b border-[#222736] space-y-3 print:hidden">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <DialogHeader className="p-0 space-y-0 text-left">
              <DialogTitle className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#D4AF37]" />
                Visualização de Recibo Oficial &bull; Nº {String(recibo.numero).padStart(4, '0')}
              </DialogTitle>
            </DialogHeader>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                onClick={handleBaixarPdf}
                disabled={gerandoPdf}
                size="sm"
                variant="outline"
                className="border-[#D4AF37]/30 text-[#D4AF37] hover:bg-[#D4AF37]/10 bg-[#151821] text-xs h-8 px-3 font-semibold shadow-2xs"
              >
                {gerandoPdf ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin text-[#D4AF37]" />
                    Gerando PDF...
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5 mr-1.5 text-[#D4AF37]" />
                    Baixar PDF ({layout === 'carne' ? 'Carnê' : 'A4'})
                  </>
                )}
              </Button>

              <Button
                onClick={handleImprimir}
                size="sm"
                className="bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-bold text-xs h-8 px-3 shadow-xs"
              >
                <Printer className="h-3.5 w-3.5 mr-1.5" />
                Imprimir Recibo
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="h-8 text-xs border-[#222736] bg-[#151821] text-slate-300 hover:bg-[#1a1f2e]"
              >
                <X className="h-3.5 w-3.5 mr-1" />
                Fechar
              </Button>
            </div>
          </div>

          {/* Seletor de Formato do Recibo (A4 Vertical vs. Carnê 9x20cm) */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pt-2 border-t border-[#222736] text-xs">
            <span className="text-slate-400 font-medium">
              Escolha o formato de exibição e impressão:
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLayout('a4')}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  layout === 'a4'
                    ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/40 shadow-xs'
                    : 'bg-[#151821] text-slate-400 border-[#222736] hover:text-slate-200'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                A4 vertical (1 via cheia)
              </button>

              <button
                type="button"
                onClick={() => setLayout('carne')}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  layout === 'carne'
                    ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/40 shadow-xs'
                    : 'bg-[#151821] text-slate-400 border-[#222736] hover:text-slate-200'
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" />
                Carnê 9×20 cm (3 vias por folha)
              </button>
            </div>
          </div>
        </div>

        {/* ÁREA IMPRIMÍVEL DO RECIBO */}
        <div
          id="area-recibo-impressao"
          className="p-4 sm:p-8 font-sans text-slate-800 bg-white overflow-x-auto"
        >
          {layout === 'a4' ? (
            /* Moldura clássica do recibo */
            <div className="border-2 border-[#1F3864] rounded-lg p-6 sm:p-8 space-y-6 relative bg-white">
              {/* Cabeçalho Oficial Infolegis */}
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 border-b-2 border-[#1F3864] pb-6">
                {/* Logotipo e Dados do Emitente */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 flex-1 min-w-0">
                  <div className="bg-white p-1 rounded-md border border-slate-200 shrink-0 shadow-2xs">
                    <InfolegisLogo
                      variant="horizontal"
                      alt="INFOLEGIS"
                      className="h-14 sm:h-16 w-auto max-w-[200px]"
                    />
                  </div>

                  <div className="space-y-0.5 text-xs text-slate-600 border-l-0 sm:border-l sm:border-slate-200 sm:pl-4">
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

                    <p className="text-[10.5px] text-slate-600 flex items-start gap-1 leading-tight">
                      <MapPin className="h-3 w-3 text-[#B5A419] shrink-0 mt-0.5" />
                      <span>{emitente.endereco}</span>
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] text-slate-600 pt-0.5">
                      <span className="flex items-center gap-1">
                        <Phone className="h-3 w-3 text-[#B5A419]" />
                        {emitente.telefones}
                      </span>
                      <span className="flex items-center gap-1">
                        <Mail className="h-3 w-3 text-[#B5A419]" />
                        {emitente.email}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bloco de Destaque: Número, Valor e Natureza */}
                <div className="text-left md:text-right border-t md:border-t-0 md:border-l-2 md:border-[#1F3864] pt-3 md:pt-0 md:pl-6 shrink-0 min-w-[170px]">
                  <div className="inline-block bg-slate-100 border border-slate-300 rounded px-3 py-1 font-mono text-xs font-bold text-[#1F3864]">
                    Nº {String(recibo.numero).padStart(5, '0')}
                  </div>
                  <div className="mt-2 text-2xl font-black text-[#1F3864] tracking-tight">
                    {formatarMoeda(recibo.valor)}
                  </div>
                  <span className="text-[10px] uppercase tracking-wider font-bold text-[#B5A419] block mt-0.5">
                    {termoQuadro}
                  </span>
                </div>
              </div>

              {/* Corpo do Recibo */}
              <div className="space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
                <div className="p-3.5 bg-slate-50/80 rounded-md border border-slate-200">
                  <span className="font-bold text-slate-500 uppercase text-[10px] tracking-wider block mb-0.5">
                    Valor por Extenso
                  </span>
                  <span className="font-extrabold text-slate-900 italic text-sm">
                    ({valorPorExtenso(recibo.valor)})
                  </span>
                </div>

                <p className="leading-relaxed">
                  <strong>{termoAcao}:</strong>{' '}
                  <span className="font-bold text-slate-900 uppercase">{recibo.nome_pessoa}</span>
                  {recibo.documento && (
                    <span className="text-slate-600">
                      {' '}
                      &bull; CPF/CNPJ: <strong>{recibo.documento}</strong>
                    </span>
                  )}
                  {recibo.endereco && (
                    <span className="text-slate-500 block text-xs mt-1">
                      <strong>Endereço:</strong> {recibo.endereco}
                    </span>
                  )}
                  , a importância supra discriminada de{' '}
                  <strong className="text-slate-900">{formatarMoeda(recibo.valor)}</strong> (
                  {valorPorExtenso(recibo.valor)}).
                </p>
                <div className="bg-white p-3 rounded border border-slate-200/80 space-y-1">
                  <div>
                    <strong className="text-slate-800">Referente a:</strong>{' '}
                    <span className="text-slate-900 font-medium">{recibo.descricao}</span>
                  </div>
                  {recibo.forma_pagamento && (
                    <div className="text-slate-600 text-xs">
                      <strong className="text-slate-700">Forma de liquidação:</strong>{' '}
                      {recibo.forma_pagamento}
                    </div>
                  )}
                  {recibo.origem && (
                    <div className="text-slate-500 text-[11px]">
                      <strong>Modalidade / Origem:</strong> {recibo.origem}{' '}
                      {recibo.tipo === 'Vinculado' && '(Lançamento vinculado ao módulo financeiro)'}
                    </div>
                  )}
                </div>

                {recibo.observacao && (
                  <div className="text-xs text-slate-600 italic border-l-2 border-[#B5A419] pl-3 py-1 bg-amber-50/40 rounded-r">
                    <strong className="text-slate-800 not-italic">Observação:</strong>{' '}
                    {recibo.observacao}
                  </div>
                )}

                <p className="text-xs text-slate-600 pt-2 border-t border-slate-100">
                  Para clareza e firmeza do que foi ajustado, firmamos o presente recibo dando
                  plena, geral e irrevogável quitação da quantia acima discriminada.
                </p>
              </div>

              {/* Data e Assinatura */}
              <div className="pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 items-end">
                <div className="text-xs text-slate-600 space-y-1">
                  <p>
                    <strong className="text-slate-800">Local e Data:</strong>
                  </p>
                  <p className="font-semibold text-slate-900">
                    {emitente.cidadeUf}, {formatarData(recibo.data)}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Emitente: {emitente.nomeFantasia} &bull; CNPJ {emitente.cnpj}
                  </p>
                </div>

                <div className="text-center space-y-1">
                  <div className="border-t-2 border-slate-800 w-4/5 mx-auto pt-2" />
                  <p className="text-xs font-extrabold text-[#1F3864] uppercase tracking-wide">
                    {isEntrada
                      ? `${emitente.nomeFantasia} — ${emitente.razaoSocial}`
                      : recibo.nome_pessoa}
                  </p>
                  <p className="text-[10px] text-slate-500 font-medium">
                    {isEntrada ? 'Assinatura do Emitente / Responsável' : 'Assinatura do Recebedor'}
                  </p>
                </div>
              </div>

              {/* Rodapé de autenticação */}
              <div className="pt-4 border-t border-dotted border-slate-300 flex flex-col sm:flex-row items-center justify-between gap-1 text-[10px] text-slate-400">
                <span>Recibo emitido eletronicamente via Sistema Financeiro Infolegis</span>
                <span className="font-mono font-medium text-slate-500">
                  REF: #{recibo.id.slice(0, 8)} &bull; {emitente.cidadeUf}
                </span>
              </div>
            </div>
          ) : (
            /* ==========================================================
               LAYOUT CARNÊ (90 mm x 200 mm — EXATAMENTE 3 VIAS POR FOLHA A4)
               ========================================================== */
            <div className="max-w-[210mm] mx-auto bg-white">
              {/* Legenda explicativa no modal */}
              <div className="mb-3 text-[11px] text-slate-500 flex items-center justify-between bg-slate-50 p-2 rounded border border-slate-200 print:hidden">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <Scissors className="h-3.5 w-3.5 text-[#B5A419]" />
                  Layout Carnê: 3 vias de 90 mm × 200 mm lado a lado na folha A4 com guias de corte.
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  1 folha = Pagador + Emitente + Arquivo
                </span>
              </div>

              {/* As 3 vias com guias de corte verticais intermediárias */}
              <div className="flex flex-row items-stretch justify-center gap-2 print:gap-1">
                {/* 1ª Via: Pagador */}
                {renderViaCarne(VIAS_CARNE[0], 0)}

                {/* Guia de corte tracejada 1 */}
                <div className="linha-corte-impressao flex flex-col items-center justify-between px-1 text-slate-400 text-xs select-none">
                  <Scissors className="h-3 w-3 -rotate-90 text-slate-400" />
                  <span className="text-[8px] uppercase tracking-widest [writing-mode:vertical-lr] font-mono py-2">
                    linha de corte
                  </span>
                  <Scissors className="h-3 w-3 -rotate-90 text-slate-400" />
                </div>

                {/* 2ª Via: Emitente */}
                {renderViaCarne(VIAS_CARNE[1], 1)}

                {/* Guia de corte tracejada 2 */}
                <div className="linha-corte-impressao flex flex-col items-center justify-between px-1 text-slate-400 text-xs select-none">
                  <Scissors className="h-3 w-3 -rotate-90 text-slate-400" />
                  <span className="text-[8px] uppercase tracking-widest [writing-mode:vertical-lr] font-mono py-2">
                    linha de corte
                  </span>
                  <Scissors className="h-3 w-3 -rotate-90 text-slate-400" />
                </div>

                {/* 3ª Via: Arquivo */}
                {renderViaCarne(VIAS_CARNE[2], 2)}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
