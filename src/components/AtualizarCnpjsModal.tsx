import { useState, useRef } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Building,
  Loader2,
  Clock,
  StopCircle,
} from 'lucide-react'
import {
  executarAtualizacaoLoteCnpjs,
  type ProgressoAtualizacaoLote,
  type ResumoAtualizacaoLote,
} from '@/services/atualizacaoCnpjLote'
import { formatarCnpj } from '@/services/cnpj'
import type { Cliente } from '@/types/financeiro'

export interface AtualizarCnpjsModalProps {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  clientes: Cliente[]
  onAtualizacaoConcluida: () => void
}

export function AtualizarCnpjsModal({
  aberto,
  onOpenChange,
  clientes,
  onAtualizacaoConcluida,
}: AtualizarCnpjsModalProps) {
  const [emExecucao, setEmExecucao] = useState(false)
  const [progresso, setProgresso] = useState<ProgressoAtualizacaoLote | null>(null)
  const [resumoFinal, setResumoFinal] = useState<ResumoAtualizacaoLote | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)

  // Clientes elegíveis (possuem CNPJ com 14 dígitos)
  const clientesComCnpj = clientes.filter((c) => {
    const raw = c.cnpj || (c.tipo === 'pj' ? c.cpf_cnpj : '')
    const digits = (raw || '').replace(/\D/g, '')
    return digits.length === 14
  })

  const totalCnpjs = clientesComCnpj.length

  const handleIniciar = async () => {
    setResumoFinal(null)
    setEmExecucao(true)
    const abortCtrl = new AbortController()
    abortControllerRef.current = abortCtrl

    try {
      const resultado = await executarAtualizacaoLoteCnpjs({
        clientesAlvo: clientesComCnpj,
        signal: abortCtrl.signal,
        onProgresso: (p) => {
          setProgresso(p)
        },
      })
      setResumoFinal(resultado)
      onAtualizacaoConcluida()
    } catch (err) {
      console.error('Erro na execução do lote de CNPJs:', err)
    } finally {
      setEmExecucao(false)
      abortControllerRef.current = null
    }
  }

  const handleCancelar = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
  }

  const handleFechar = () => {
    if (emExecucao) {
      // Confirmação para não interromper sem querer
      if (
        window.confirm(
          'A atualização em lote está em andamento em segundo plano. Deseja realmente interromper e fechar?',
        )
      ) {
        handleCancelar()
        onOpenChange(false)
      }
    } else {
      setProgresso(null)
      setResumoFinal(null)
      onOpenChange(false)
    }
  }

  // Formatador de segundos amigável
  const formatarTempo = (segundos?: number) => {
    if (segundos === undefined || segundos <= 0) return 'menos de 1 min'
    const min = Math.floor(segundos / 60)
    const seg = segundos % 60
    if (min > 0) {
      return `${min}m ${seg}s`
    }
    return `${seg}s`
  }

  return (
    <Dialog open={aberto} onOpenChange={handleFechar}>
      <DialogContent className="sm:max-w-xl bg-white border-[#E5E9F0] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 text-sky-400">
            <RefreshCw className={`h-5 w-5 ${emExecucao ? 'animate-spin' : ''}`} />
            <DialogTitle className="text-base font-bold text-slate-800">
              Atualização Cadastral em Lote (CNPJs)
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-500">
            Consulta a Receita Federal via BrasilAPI para todos os clientes cadastrados com CNPJ,
            atualizando razão social, situação, endereço e CNAE, com preservação de CPF e dados de
            sócios.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-xs">
          {/* Card explicativo / Regras */}
          {!emExecucao && !resumoFinal && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 text-xs flex items-center gap-1.5">
                  <Building className="h-4 w-4 text-sky-400" />
                  Empresas aptas para consulta
                </span>
                <Badge
                  variant="outline"
                  className="font-mono bg-white text-sky-400 border-sky-400/30"
                >
                  {totalCnpjs} CNPJs localizados
                </Badge>
              </div>

              <div className="text-[11px] text-slate-600 space-y-1.5 leading-relaxed">
                <p>
                  • <strong>Campos atualizados:</strong> Razão social, situação cadastral
                  (ATIVA/INAPTA/BAIXADA), endereço completo (logradouro, bairro, cidade, UF, CEP),
                  CNAE e capital social.
                </p>
                <p>
                  • <strong>Preservação rigorosa:</strong> Nome do sócio, CPF do sócio e endereço
                  residencial do sócio <em>nunca são alterados</em> pela busca.
                </p>
                <p>
                  • <strong>Limite BrasilAPI:</strong> Para respeitar o teto de 3 requisições por
                  minuto da BrasilAPI, o sistema aplica um intervalo de 20s entre chamadas. Você
                  pode acompanhar o progresso em tela ou cancelar quando quiser.
                </p>
              </div>

              {totalCnpjs === 0 ? (
                <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-200 text-[11px]">
                  Nenhum cliente com CNPJ válido encontrado na base.
                </div>
              ) : null}
            </div>
          )}

          {/* Painel de Execução em Andamento */}
          {emExecucao && progresso && (
            <div className="space-y-3.5 p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-sky-400 flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#00A3A1]" />
                  Processando {progresso.atual} de {progresso.total} CNPJs
                </span>
                <span className="font-mono font-bold text-slate-700">{progresso.percentual}%</span>
              </div>

              {/* Barra de Progresso */}
              <Progress value={progresso.percentual} className="h-2.5 bg-slate-200" />

              {/* Informação do cliente atual */}
              <div className="p-2.5 bg-white border border-slate-200 rounded-lg space-y-1">
                <div className="text-[11px] text-slate-400">Consultando agora:</div>
                <div className="font-semibold text-slate-800 text-xs truncate">
                  {progresso.clienteAtualNome}
                </div>
                {progresso.cnpjAtual && (
                  <div className="font-mono text-[11px] text-sky-400">
                    {formatarCnpj(progresso.cnpjAtual)}
                  </div>
                )}
              </div>

              {/* Indicadores rápidos */}
              <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800">
                  <div className="font-bold text-base">{progresso.atualizados}</div>
                  <div>Atualizados</div>
                </div>
                <div className="p-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-700">
                  <div className="font-bold text-base">{progresso.semMudanca}</div>
                  <div>Sem mudança</div>
                </div>
                <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg text-rose-800">
                  <div className="font-bold text-base">{progresso.erros}</div>
                  <div>Erros</div>
                </div>
              </div>

              {/* Tempo estimado */}
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  Tempo estimado restante:
                </span>
                <span className="font-medium text-slate-700">
                  {formatarTempo(progresso.tempoRestanteEstimadoSegundos)}
                </span>
              </div>
            </div>
          )}

          {/* Relatório / Resumo Final */}
          {resumoFinal && (
            <div className="space-y-3">
              <div
                className={`p-3.5 rounded-xl border flex items-center justify-between ${
                  resumoFinal.erros === 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  {resumoFinal.erros === 0 ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                  )}
                  <div>
                    <h4 className="font-bold text-xs">
                      {resumoFinal.cancelado
                        ? 'Atualização Interrompida'
                        : 'Atualização Concluída com Sucesso'}
                    </h4>
                    <p className="text-[11px] opacity-90">
                      {resumoFinal.processados} de {resumoFinal.total} CNPJs processados
                    </p>
                  </div>
                </div>
              </div>

              {/* Cards de Métricas */}
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800">
                  <div className="font-bold text-lg">{resumoFinal.atualizados}</div>
                  <div className="text-[11px]">Atualizados</div>
                </div>
                <div className="p-2.5 bg-slate-100 border border-slate-200 rounded-lg text-slate-700">
                  <div className="font-bold text-lg">{resumoFinal.semMudanca}</div>
                  <div className="text-[11px]">Sem Mudança</div>
                </div>
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800">
                  <div className="font-bold text-lg">{resumoFinal.erros}</div>
                  <div className="text-[11px]">Erros / Inaptos</div>
                </div>
              </div>

              {/* Lista dos Itens Processados com scroll */}
              <div className="space-y-1.5 pt-2">
                <span className="text-[11px] font-semibold text-slate-700 block">
                  Detalhamento das consultas ({resumoFinal.itens.length}):
                </span>
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {resumoFinal.itens.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2 bg-slate-50/70 border border-slate-200 rounded-lg flex items-center justify-between text-[11px]"
                    >
                      <div className="space-y-0.5 truncate mr-2">
                        <div className="font-medium text-slate-800 truncate">
                          {item.nomeOriginal}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {formatarCnpj(item.cnpj)} {item.detalhe ? `• ${item.detalhe}` : ''}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={`text-[10px] shrink-0 font-medium ${
                          item.status === 'atualizado'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : item.status === 'sem_mudanca'
                              ? 'bg-slate-100 text-slate-600 border-slate-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {item.status === 'atualizado'
                          ? 'Atualizado'
                          : item.status === 'sem_mudanca'
                            ? 'Inalterado'
                            : 'Erro'}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 pt-2 border-t border-slate-100">
          {emExecucao ? (
            <Button
              type="button"
              variant="destructive"
              onClick={handleCancelar}
              className="text-xs h-9"
            >
              <StopCircle className="h-4 w-4 mr-1.5" />
              Parar Atualização
            </Button>
          ) : resumoFinal ? (
            <Button
              type="button"
              onClick={handleFechar}
              className="text-xs bg-sky-500 hover:bg-sky-600 text-slate-950 font-semibold h-9"
            >
              Concluir
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleFechar}
                className="text-xs border-[#E5E9F0] h-9"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleIniciar}
                disabled={totalCnpjs === 0}
                className="text-xs bg-sky-500 hover:bg-sky-600 text-slate-950 font-semibold h-9 shadow-xs"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Iniciar Atualização ({totalCnpjs})
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
