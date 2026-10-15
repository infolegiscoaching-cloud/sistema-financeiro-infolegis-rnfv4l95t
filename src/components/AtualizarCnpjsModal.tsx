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
      <DialogContent className="sm:max-w-xl bg-[#151821] border-[#222736] text-slate-100 max-h-[92vh] overflow-y-auto shadow-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2 text-[#D4AF37]">
            <RefreshCw className={`h-5 w-5 ${emExecucao ? 'animate-spin' : ''}`} />
            <DialogTitle className="text-base font-bold text-slate-100">
              Atualização Cadastral em Lote (CNPJs)
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-400">
            Consulta a Receita Federal via BrasilAPI para todos os clientes cadastrados com CNPJ,
            atualizando razão social, situação, endereço e CNAE, com preservação de CPF e dados de
            sócios.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-xs">
          {/* Card explicativo / Regras */}
          {!emExecucao && !resumoFinal && (
            <div className="p-3.5 bg-[#0B0C11] border border-[#222736] rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200 text-xs flex items-center gap-1.5">
                  <Building className="h-4 w-4 text-[#D4AF37]" />
                  Empresas aptas para consulta
                </span>
                <Badge
                  variant="outline"
                  className="font-mono bg-[#151821] text-[#D4AF37] border-[#D4AF37]/30"
                >
                  {totalCnpjs} CNPJs localizados
                </Badge>
              </div>

              <div className="text-[11px] text-slate-300 space-y-1.5 leading-relaxed">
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
            <div className="space-y-3.5 p-4 bg-[#0B0C11] border border-[#222736] rounded-xl">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#D4AF37] flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#D4AF37]" />
                  Processando {progresso.atual} de {progresso.total} CNPJs
                </span>
                <span className="font-mono font-bold text-slate-200">{progresso.percentual}%</span>
              </div>

              {/* Barra de Progresso */}
              <Progress value={progresso.percentual} className="h-2.5 bg-slate-800" />

              {/* Informação do cliente atual */}
              <div className="p-2.5 bg-[#151821] border border-[#222736] rounded-lg space-y-1">
                <div className="text-[11px] text-slate-400">Consultando agora:</div>
                <div className="font-semibold text-slate-100 text-xs truncate">
                  {progresso.clienteAtualNome}
                </div>
                {progresso.cnpjAtual && (
                  <div className="font-mono text-[11px] text-[#D4AF37]">
                    {formatarCnpj(progresso.cnpjAtual)}
                  </div>
                )}
              </div>

              {/* Indicadores rápidos */}
              <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-300">
                  <div className="font-bold text-base">{progresso.atualizados}</div>
                  <div>Atualizados</div>
                </div>
                <div className="p-2 bg-slate-800/60 border border-slate-700 rounded-lg text-slate-300">
                  <div className="font-bold text-base">{progresso.semMudanca}</div>
                  <div>Sem mudança</div>
                </div>
                <div className="p-2 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-300">
                  <div className="font-bold text-base">{progresso.erros}</div>
                  <div>Erros</div>
                </div>
              </div>

              {/* Tempo estimado */}
              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-[#222736]">
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  Tempo estimado restante:
                </span>
                <span className="font-medium text-slate-200">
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
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-[#0B0C11] border-[#222736] text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {resumoFinal.erros === 0 ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 text-amber-400" />
                  )}
                  <div>
                    <h4 className="font-bold text-xs text-slate-100">
                      {resumoFinal.cancelado
                        ? 'Atualização Interrompida'
                        : 'Atualização Concluída com Sucesso'}
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      {resumoFinal.processados} de {resumoFinal.total} CNPJs processados
                    </p>
                  </div>
                </div>
              </div>

              {/* Cards de Métricas */}
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-300">
                  <div className="font-bold text-lg">{resumoFinal.atualizados}</div>
                  <div className="text-[11px]">Atualizados</div>
                </div>
                <div className="p-2.5 bg-slate-800/60 border border-slate-700 rounded-lg text-slate-300">
                  <div className="font-bold text-lg">{resumoFinal.semMudanca}</div>
                  <div className="text-[11px]">Sem Mudança</div>
                </div>
                <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-300">
                  <div className="font-bold text-lg">{resumoFinal.erros}</div>
                  <div className="text-[11px]">Erros / Inaptos</div>
                </div>
              </div>

              {/* Lista dos Itens Processados com scroll */}
              <div className="space-y-1.5 pt-2">
                <span className="text-[11px] font-semibold text-slate-300 block">
                  Detalhamento das consultas ({resumoFinal.itens.length}):
                </span>
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {resumoFinal.itens.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2 bg-[#0B0C11] border border-[#222736] rounded-lg flex items-center justify-between text-[11px]"
                    >
                      <div className="space-y-0.5 truncate mr-2">
                        <div className="font-medium text-slate-200 truncate">
                          {item.nomeOriginal}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {formatarCnpj(item.cnpj)} {item.detalhe ? `• ${item.detalhe}` : ''}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={`text-[10px] shrink-0 font-medium ${
                          item.status === 'atualizado'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : item.status === 'sem_mudanca'
                              ? 'bg-slate-800 text-slate-400 border-slate-700'
                              : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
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

        <DialogFooter className="gap-2 pt-2 border-t border-[#222736]">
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
              className="text-xs bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold h-9"
            >
              Concluir
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleFechar}
                className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e] h-9"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleIniciar}
                disabled={totalCnpjs === 0}
                className="text-xs bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold h-9 shadow-xs"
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
