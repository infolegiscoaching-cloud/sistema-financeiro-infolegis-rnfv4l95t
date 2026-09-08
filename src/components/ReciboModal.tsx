import { Printer, X, CheckCircle2, Phone, Mail, MapPin } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Recibo } from '@/types/financeiro'
import { formatarMoeda, formatarData } from '@/types/financeiro'
import { InfolegisLogo } from '@/components/InfolegisLogo'

// Dados oficiais do emitente exigidos
export const DADOS_EMITENTE = {
  nomeFantasia: 'INFOLEGIS',
  razaoSocial: 'Cleiton da Silva Frutuoso',
  cnpj: '22.587.394/0001-69',
  endereco: 'Rua Mato Grosso, 199, Loteamento Porto Seguro, Sidrolândia - MS, CEP 79.170-000',
  cidadeUf: 'Sidrolândia - MS',
  cep: '79.170-000',
  telefones: '67 3272-5750 e 67 9951-8883',
  email: 'infolegis.contabil@gmail.com',
}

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
      <DialogContent className="sm:max-w-3xl bg-white border-[#E5E9F0] p-0 overflow-hidden print:border-none print:shadow-none print:max-w-full">
        {/* Barra superior de ações (oculta na impressão) */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-[#E5E9F0] print:hidden">
          <DialogHeader className="p-0 space-y-0 text-left">
            <DialogTitle className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#1F3864]" />
              Visualização de Recibo Oficial &bull; Nº {String(recibo.numero).padStart(4, '0')}
            </DialogTitle>
          </DialogHeader>

          <div className="flex items-center gap-2">
            <Button
              onClick={handleImprimir}
              size="sm"
              className="bg-[#1F3864] hover:bg-[#16294a] text-white text-xs h-8 px-3 font-semibold shadow-xs"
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
        <div id="area-recibo-impressao" className="p-6 sm:p-10 font-sans text-slate-800 bg-white">
          {/* Moldura clássica do recibo */}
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
                      {DADOS_EMITENTE.nomeFantasia}
                    </span>
                    <span className="text-[11px] font-medium text-slate-700">
                      &bull; {DADOS_EMITENTE.razaoSocial}
                    </span>
                  </div>

                  <p className="text-[11px] font-semibold text-slate-800">
                    <strong className="text-slate-900">CNPJ:</strong> {DADOS_EMITENTE.cnpj}
                  </p>

                  <p className="text-[10.5px] text-slate-600 flex items-start gap-1 leading-tight">
                    <MapPin className="h-3 w-3 text-[#B5A419] shrink-0 mt-0.5" />
                    <span>{DADOS_EMITENTE.endereco}</span>
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] text-slate-600 pt-0.5">
                    <span className="flex items-center gap-1">
                      <Phone className="h-3 w-3 text-[#B5A419]" />
                      {DADOS_EMITENTE.telefones}
                    </span>
                    <span className="flex items-center gap-1">
                      <Mail className="h-3 w-3 text-[#B5A419]" />
                      {DADOS_EMITENTE.email}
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
                Para clareza e firmeza do que foi ajustado, firmamos o presente recibo dando plena,
                geral e irrevogável quitação da quantia acima discriminada.
              </p>
            </div>

            {/* Data e Assinatura */}
            <div className="pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 items-end">
              <div className="text-xs text-slate-600 space-y-1">
                <p>
                  <strong className="text-slate-800">Local e Data:</strong>
                </p>
                <p className="font-semibold text-slate-900">
                  Sidrolândia - MS, {formatarData(recibo.data)}
                </p>
                <p className="text-[10px] text-slate-400">
                  Emitente: {DADOS_EMITENTE.nomeFantasia} &bull; CNPJ {DADOS_EMITENTE.cnpj}
                </p>
              </div>

              <div className="text-center space-y-1">
                <div className="border-t-2 border-slate-800 w-4/5 mx-auto pt-2" />
                <p className="text-xs font-extrabold text-[#1F3864] uppercase tracking-wide">
                  {isEntrada
                    ? `${DADOS_EMITENTE.nomeFantasia} — ${DADOS_EMITENTE.razaoSocial}`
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
                REF: #{recibo.id.slice(0, 8)} &bull; {DADOS_EMITENTE.cidadeUf}
              </span>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
