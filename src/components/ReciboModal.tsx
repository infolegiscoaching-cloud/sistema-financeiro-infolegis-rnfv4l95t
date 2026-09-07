import { Printer, X, Building2, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Recibo } from '@/types/financeiro'
import { formatarMoeda, formatarData } from '@/types/financeiro'

interface ReciboModalProps {
  recibo: Recibo | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Converte um número em reais para extenso (pt-BR) simplificado e robusto
 */
function valorPorExtenso(valor: number): string {
  if (isNaN(valor) || valor <= 0) return 'zero reais'

  const unidades = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove']
  const especiais = [
    'dez',
    'onze',
    'doze',
    'treze',
    'quatorze',
    'quinze',
    'dezesseis',
    'dezessete',
    'dezoito',
    'dezenove',
  ]
  const dezenas = [
    '',
    '',
    'vinte',
    'trinta',
    'quarenta',
    'cinquenta',
    'sessenta',
    'setenta',
    'oitenta',
    'noventa',
  ]
  const centenas = [
    '',
    'cento',
    'duzentos',
    'trezentos',
    'quatrocentos',
    'quinhentos',
    'seiscentos',
    'setecentos',
    'oitocentos',
    'novecentos',
  ]

  const converteCentena = (num: number): string => {
    if (num === 0) return ''
    if (num === 100) return 'cem'

    const c = Math.floor(num / 100)
    const d = Math.floor((num % 100) / 10)
    const u = num % 10

    const partes: string[] = []
    if (c > 0) partes.push(centenas[c])

    if (d === 1) {
      partes.push(especiais[u])
    } else {
      if (d > 1) partes.push(dezenas[d])
      if (u > 0) partes.push(unidades[u])
    }

    return partes.join(' e ')
  }

  const inteiro = Math.floor(valor)
  const centavos = Math.round((valor - inteiro) * 100)

  const partesTexto: string[] = []

  if (inteiro > 0) {
    const milhares = Math.floor(inteiro / 1000)
    const resto = inteiro % 1000

    if (milhares > 0) {
      if (milhares === 1) {
        partesTexto.push('um mil')
      } else {
        partesTexto.push(`${converteCentena(milhares)} mil`)
      }
    }

    if (resto > 0) {
      partesTexto.push(converteCentena(resto))
    }

    partesTexto.push(inteiro === 1 ? 'real' : 'reais')
  }

  if (centavos > 0) {
    if (partesTexto.length > 0) partesTexto.push('e')
    partesTexto.push(converteCentena(centavos))
    partesTexto.push(centavos === 1 ? 'centavo' : 'centavos')
  }

  const texto = partesTexto.join(' ')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export function ReciboModal({ recibo, open, onOpenChange }: ReciboModalProps) {
  if (!recibo) return null

  const handleImprimir = () => {
    window.print()
  }

  const isEntrada = recibo.natureza === 'Entrada'
  const termoAcao = isEntrada ? 'Recebemos de' : 'Pagamos a'
  const termoQuadro = isEntrada ? 'RECIBO DE RECEBIMENTO' : 'RECIBO DE PAGAMENTO'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl bg-white border-[#E5E9F0] p-0 overflow-hidden print:border-none print:shadow-none print:max-w-full">
        {/* Barra superior de ações (oculta na impressão) */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-[#E5E9F0] print:hidden">
          <DialogHeader className="p-0 space-y-0 text-left">
            <DialogTitle className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#0F4C81]" />
              Visualização de Recibo Oficial &bull; Nº {String(recibo.numero).padStart(4, '0')}
            </DialogTitle>
          </DialogHeader>

          <div className="flex items-center gap-2">
            <Button
              onClick={handleImprimir}
              size="sm"
              className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-8 px-3 font-semibold shadow-xs"
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              Imprimir Recibo
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 text-xs border-slate-200"
            >
              <X className="h-3.5 w-3.5 mr-1" />
              Fechar
            </Button>
          </div>
        </div>

        {/* ÁREA IMPRIMÍVEL DO RECIBO */}
        <div id="area-recibo-impressao" className="p-8 sm:p-10 font-sans text-slate-800 bg-white">
          {/* Moldura clássica do recibo */}
          <div className="border-2 border-slate-800 rounded-lg p-6 sm:p-8 space-y-6 relative bg-white">
            {/* Cabeçalho */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-slate-800 pb-5">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-xl bg-[#0F4C81] text-white flex items-center justify-center font-bold shadow-xs">
                  <Building2 className="h-7 w-7 text-white" />
                </div>
                <div>
                  <h1 className="text-xl font-extrabold text-[#0F4C81] tracking-tight">
                    INFOLEGIS
                  </h1>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Contabilidade, Marketing e Treinamentos
                  </p>
                  <p className="text-[10px] text-slate-400">
                    CNPJ: 12.345.678/0001-90 &bull; Brasília - DF
                  </p>
                </div>
              </div>

              <div className="text-right border-t sm:border-t-0 sm:border-l-2 sm:border-slate-800 pt-3 sm:pt-0 sm:pl-6">
                <div className="inline-block bg-slate-100 border border-slate-300 rounded px-3 py-1 font-mono text-xs font-bold text-slate-700">
                  Nº {String(recibo.numero).padStart(5, '0')}
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-900 tracking-tight">
                  {formatarMoeda(recibo.valor)}
                </div>
                <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">
                  {termoQuadro}
                </span>
              </div>
            </div>

            {/* Corpo do Recibo */}
            <div className="space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
              <div className="p-3 bg-slate-50 rounded border border-slate-200">
                <span className="font-semibold text-slate-500 uppercase text-[10px] block mb-0.5">
                  Valor por Extenso
                </span>
                <span className="font-bold text-slate-900 italic">
                  ({valorPorExtenso(recibo.valor)})
                </span>
              </div>

              <p>
                <strong>{termoAcao}:</strong>{' '}
                <span className="font-semibold text-slate-900 uppercase">{recibo.nome_pessoa}</span>
                {recibo.documento && (
                  <span className="text-slate-600"> &bull; CPF/CNPJ: {recibo.documento}</span>
                )}
                , a importância supra de{' '}
                <strong className="text-slate-900">{formatarMoeda(recibo.valor)}</strong>.
              </p>

              <div>
                <strong>Referente a:</strong>{' '}
                <span className="text-slate-900 font-medium">{recibo.descricao}</span>
                {recibo.forma_pagamento && (
                  <span className="text-slate-600 block mt-1">
                    <strong>Forma de liquidação:</strong> {recibo.forma_pagamento}
                  </span>
                )}
                {recibo.origem && (
                  <span className="text-slate-500 text-xs block mt-0.5">
                    <strong>Modalidade / Origem:</strong> {recibo.origem}{' '}
                    {recibo.tipo === 'Vinculado' && '(Lançamento vinculado ao sistema)'}
                  </span>
                )}
              </div>

              {recibo.observacao && (
                <div className="text-xs text-slate-500 italic border-l-2 border-slate-300 pl-3 py-0.5">
                  <strong>Observação:</strong> {recibo.observacao}
                </div>
              )}

              <p className="text-xs text-slate-600 pt-2">
                Para clareza e firmeza do que foi ajustado, firmamos o presente recibo dando plena,
                geral e irrevogável quitação da quantia discriminada.
              </p>
            </div>

            {/* Data e Assinatura */}
            <div className="pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 items-end">
              <div className="text-xs text-slate-600 space-y-1">
                <p>
                  <strong>Local e Data:</strong>
                </p>
                <p className="font-medium text-slate-800">
                  Brasília - DF, {formatarData(recibo.data)}
                </p>
              </div>

              <div className="text-center space-y-1">
                <div className="border-t border-slate-800 w-4/5 mx-auto pt-2" />
                <p className="text-xs font-bold text-slate-800 uppercase">
                  {isEntrada ? 'INFOLEGIS SISTEMA FINANCEIRO' : recibo.nome_pessoa}
                </p>
                <p className="text-[10px] text-slate-500">
                  {isEntrada ? 'Assinatura do Responsável' : 'Assinatura do Recebedor'}
                </p>
              </div>
            </div>

            {/* Rodapé de autenticação */}
            <div className="pt-4 border-t border-dotted border-slate-300 flex items-center justify-between text-[10px] text-slate-400">
              <span>Recibo emitido eletronicamente via Sistema Financeiro Infolegis</span>
              <span className="font-mono">REF: #{recibo.id.slice(0, 8)}</span>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
