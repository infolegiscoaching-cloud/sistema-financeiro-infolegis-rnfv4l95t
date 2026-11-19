import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Loader2, Handshake } from 'lucide-react'
import { formatarMoeda } from '@/types/financeiro'
import type { ContaReceber, AcordoRenegociacao } from '@/types/financeiro'
import { renegociacaoService } from '@/services/renegociacaoReceber'

interface ModalHistoricoRenegociacaoProps {
  aberto: boolean
  conta: ContaReceber | null
  onFechar: () => void
  onAbrirConta: (id: string) => void
}

/**
 * Aba/modal de Histórico de Renegociação de uma conta a receber.
 * - Conta original renegociada: mostra o acordo (data, valor original, valor
 *   atualizado, parcelas, descrição) e as novas contas geradas.
 * - Conta gerada pela renegociação: mostra que veio de renegociação, quais eram
 *   as contas originais e um atalho para abri-las.
 */
export function ModalHistoricoRenegociacao({
  aberto,
  conta,
  onFechar,
  onAbrirConta,
}: ModalHistoricoRenegociacaoProps) {
  const [acordo, setAcordo] = useState<AcordoRenegociacao | null>(null)
  const [carregando, setCarregando] = useState(false)

  useEffect(() => {
    if (aberto && conta) {
      setCarregando(true)
      setAcordo(null)
      renegociacaoService
        .buscarAcordoDaConta(conta)
        .then((a) => setAcordo(a))
        .finally(() => setCarregando(false))
    }
  }, [aberto, conta])

  if (!conta) return null

  const eOrigem = (conta.status || '') === 'renegociada'
  const origemJson = conta.renegociacao_origem || conta.origem_renegociacao
  let dadosOrigem: Record<string, unknown> | null = null
  if (origemJson) {
    try {
      dadosOrigem =
        typeof origemJson === 'string'
          ? JSON.parse(origemJson)
          : (origemJson as Record<string, unknown>)
    } catch {
      dadosOrigem = null
    }
  }

  const contasOriginaisIds: string[] = (() => {
    if (acordo?.contas_originais_ids) {
      try {
        const v =
          typeof acordo.contas_originais_ids === 'string'
            ? JSON.parse(acordo.contas_originais_ids as string)
            : acordo.contas_originais_ids
        if (Array.isArray(v)) return v as string[]
      } catch {
        /* ignora */
      }
    }
    if (dadosOrigem && Array.isArray(dadosOrigem.contas_originais_ids)) {
      return dadosOrigem.contas_originais_ids as string[]
    }
    return []
  })()

  const parcelasGeradas: Array<Record<string, unknown>> = (() => {
    if (acordo?.parcelas_geradas) {
      try {
        const v =
          typeof acordo.parcelas_geradas === 'string'
            ? JSON.parse(acordo.parcelas_geradas as string)
            : acordo.parcelas_geradas
        if (Array.isArray(v)) return v as Array<Record<string, unknown>>
      } catch {
        /* ignora */
      }
    }
    return []
  })()

  const dataAcordo =
    acordo?.data_acordo || (dadosOrigem?.data_acordo as string | undefined) || acordo?.created || ''
  const valorOriginal = Number(
    acordo?.valor_total_original ?? (dadosOrigem?.valor_total_original as number) ?? 0,
  )
  const valorRenegociado = Number(
    acordo?.valor_renegociado ?? (dadosOrigem?.valor_renegociado as number) ?? 0,
  )
  const qtdParcelas = Number(
    acordo?.numero_parcelas ?? (dadosOrigem?.quantidade_parcelas as number) ?? 0,
  )
  const descricao = acordo?.observacao || (dadosOrigem?.descricao as string | undefined) || ''
  const codigo = acordo?.codigo || (dadosOrigem?.acordo as string | undefined) || ''

  const formatarData = (iso: string) => {
    if (!iso) return '—'
    const d = new Date(iso)
    if (isNaN(d.getTime())) return '—'
    return d.toLocaleDateString('pt-BR')
  }

  return (
    <Dialog open={aberto} onOpenChange={(open) => !open && onFechar()}>
      <DialogContent className="max-w-xl bg-[#151821] border-[#222736] text-slate-100 max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-100">
            <Handshake className="h-5 w-5 text-[#D4AF37]" />
            Histórico de Renegociação
          </DialogTitle>
          <DialogDescription className="text-slate-400">
            {eOrigem
              ? 'Esta conta foi renegociada — os dados originais foram preservados.'
              : 'Esta conta foi gerada por uma renegociação.'}
          </DialogDescription>
        </DialogHeader>

        {carregando ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-[#D4AF37]" />
          </div>
        ) : !acordo && !dadosOrigem ? (
          <p className="text-sm text-slate-400 py-6 text-center">
            Nenhum histórico de renegociação encontrado para esta conta.
          </p>
        ) : (
          <div className="space-y-4">
            {/* Identificação do acordo */}
            <div className="rounded-lg border border-[#222736] bg-[#0F131C] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Acordo</span>
                <span className="font-semibold text-[#D4AF37]">{codigo || '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Data da renegociação</span>
                <span className="text-slate-200">{formatarData(dataAcordo)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Valor original da dívida</span>
                <span className="text-slate-200">{formatarMoeda(valorOriginal)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Valor atualizado negociado</span>
                <span className="font-semibold text-emerald-400">
                  {formatarMoeda(valorRenegociado)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Quantidade de parcelas</span>
                <span className="text-slate-200">{qtdParcelas || '—'}</span>
              </div>
              {descricao ? (
                <div>
                  <p className="text-slate-400 mb-1">Descrição / condições</p>
                  <p className="text-slate-200 whitespace-pre-wrap">{descricao}</p>
                </div>
              ) : null}
            </div>

            {/* Conta original renegociada: mostrar as novas contas geradas */}
            {eOrigem && (
              <div className="rounded-lg border border-[#222736] bg-[#0F131C] p-3">
                <p className="text-xs font-semibold text-slate-300 mb-2">
                  Novas contas geradas pelo acordo
                </p>
                {parcelasGeradas.length > 0 ? (
                  <div className="space-y-1">
                    {parcelasGeradas.map((p, i) => (
                      <div
                        key={String(p.id || i)}
                        className="flex items-center justify-between text-[11px] text-slate-400 gap-2"
                      >
                        <span className="truncate">
                          {String(p.descricao || '')}
                          {p.numero_documento ? (
                            <span className="text-slate-500"> — {String(p.numero_documento)}</span>
                          ) : null}
                          {p.data_vencimento ? (
                            <span className="text-slate-500">
                              {' '}
                              — venc. {formatarData(String(p.data_vencimento))}
                            </span>
                          ) : null}
                        </span>
                        <span className="font-semibold text-slate-200 shrink-0">
                          {formatarMoeda(Number(p.valor || 0))}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : qtdParcelas > 0 ? (
                  <p className="text-[11px] text-slate-500">
                    O acordo gerou {qtdParcelas} nova(s) parcela(s) no valor atualizado de{' '}
                    {formatarMoeda(valorRenegociado)}. Veja-as filtrando por cliente/descrição na
                    listagem.
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    As parcelas geradas estão na listagem com a descrição do acordo.
                  </p>
                )}
                {contasOriginaisIds.length > 1 && (
                  <p className="text-[11px] text-slate-500 mt-2">
                    Este acordo reuniu {contasOriginaisIds.length} contas originais, todas
                    vinculadas ao mesmo acordo.
                  </p>
                )}
              </div>
            )}

            {/* Conta gerada: mostrar as contas originais com atalho */}
            {!eOrigem && (
              <div className="rounded-lg border border-[#222736] bg-[#0F131C] p-3">
                <p className="text-xs font-semibold text-slate-300 mb-2">
                  Contas originais do acordo
                </p>
                {contasOriginaisIds.length > 0 ? (
                  <div className="space-y-1.5">
                    {contasOriginaisIds.map((id) => (
                      <button
                        key={id}
                        onClick={() => onAbrirConta(id)}
                        className="w-full flex items-center justify-between text-[11px] text-sky-400 hover:text-sky-300 hover:underline gap-2 text-left"
                      >
                        <span className="truncate">
                          Conta original {id.slice(0, 8)}… — abrir no módulo
                        </span>
                        <span className="shrink-0">→</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Vínculo com as contas originais não disponível.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onFechar}
            className="border-[#222736] text-slate-300 hover:bg-[#1B1F2B]"
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
