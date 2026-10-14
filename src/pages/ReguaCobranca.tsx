import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  Play,
  Pause,
  CheckCircle2,
  Loader2,
  RefreshCw,
  PhoneCall,
  Mail,
  MessageSquare,
  Search,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Zap,
  Smartphone,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { useRealtime } from '@/hooks/use-realtime'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import {
  reguaCobrancaService,
  ETAPAS_REGUA,
  type ReguaCobranca,
  type ResultadoExecucaoRegua,
} from '@/services/reguaCobranca'
import { cobrancasHistoricoService } from '@/services/cobrancasHistorico'
import { formatarMoeda, formatarData } from '@/types/financeiro'
import { cn } from '@/lib/utils'

const ICONE_CANAL: Record<string, React.ReactNode> = {
  WhatsApp: <MessageSquare className="h-3.5 w-3.5" />,
  'E-mail': <Mail className="h-3.5 w-3.5" />,
  Ligação: <PhoneCall className="h-3.5 w-3.5" />,
  Nenhum: <AlertTriangle className="h-3.5 w-3.5" />,
}

export default function ReguaCobrancaPage() {
  const { toast } = useToast()
  const { obterNomeSetor, obterCorSetor } = useConfiguracoes()
  const [registros, setRegistros] = useState<ReguaCobranca[]>([])
  const [promessasAtivas, setPromessasAtivas] = useState<
    Record<string, { dataFormatada: string; dataIso: string; motivo: string }>
  >({})
  const [carregando, setCarregando] = useState(true)
  const [buscando, setBuscando] = useState('')
  const [executando, setExecutando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoExecucaoRegua | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [lista, historicos] = await Promise.all([
        reguaCobrancaService.listar({ sort: '-created' }),
        cobrancasHistoricoService.listar({ limit: 500 }),
      ])
      setRegistros(lista)

      // Mapeia promessas de pagamento / previsões futuras por devedor
      const hojeIso = new Date().toISOString().slice(0, 10)
      const mapaPromessas: Record<
        string,
        { dataFormatada: string; dataIso: string; motivo: string }
      > = {}

      for (const h of historicos) {
        if (!h.devedor || !h.data_proximo_contato) continue
        const dIso = h.data_proximo_contato.slice(0, 10)
        if (
          dIso > hojeIso &&
          (h.resultado === 'prometeu_pagar' ||
            h.resultado === 'pediu_prazo' ||
            h.resultado === 'contato_agendado' ||
            h.resultado === 'em_negociacao')
        ) {
          // Se ainda não anotou ou a data for mais recente
          if (!mapaPromessas[h.devedor] || mapaPromessas[h.devedor].dataIso < dIso) {
            mapaPromessas[h.devedor] = {
              dataIso: dIso,
              dataFormatada: formatarData(dIso),
              motivo:
                h.resultado === 'prometeu_pagar'
                  ? 'promessa de pagamento'
                  : h.resultado === 'pediu_prazo'
                    ? 'novo prazo solicitado'
                    : 'contato agendado',
            }
          }
        }
      }
      setPromessasAtivas(mapaPromessas)
    } catch {
      toast({ title: 'Erro ao carregar régua', variant: 'destructive' })
    } finally {
      setCarregando(false)
    }
  }, [toast])

  useEffect(() => {
    carregar()
  }, [carregar])

  // Realtime: recarrega quando algo muda na régua ou nos devedores
  useRealtime('regua_cobranca', () => {
    carregar()
  })

  const handleExecutarAgora = async () => {
    setExecutando(true)
    setResultado(null)
    try {
      const res = await reguaCobrancaService.executarAgora()
      setResultado(res)
      toast({
        title: 'Régua executada',
        description: `${res.enviados} contatos enviados de ${res.totalDevedores} devedores analisados.`,
      })
      await carregar()
    } catch (err) {
      toast({ title: 'Falha ao executar régua', description: String(err), variant: 'destructive' })
    } finally {
      setExecutando(false)
    }
  }

  const handlePausar = async (reg: ReguaCobranca) => {
    await reguaCobrancaService.pausar(reg.id, 'Pausada manualmente pelo operador.')
    toast({
      title: 'Régua pausada',
      description: `${reg.expand?.devedor?.nome || 'Devedor'} não será mais acionado.`,
    })
    await carregar()
  }

  const handleReativar = async (reg: ReguaCobranca) => {
    await reguaCobrancaService.reativar(reg.id)
    toast({
      title: 'Régua reativada',
      description: `${reg.expand?.devedor?.nome || 'Devedor'} voltou ao fluxo.`,
    })
    await carregar()
  }

  const handleConcluir = async (reg: ReguaCobranca) => {
    await reguaCobrancaService.concluir(reg.id)
    toast({ title: 'Régua concluída', description: 'Fluxo encerrado para este devedor.' })
    await carregar()
  }

  const filtrados = useMemo(() => {
    const termo = buscando.trim().toLowerCase()
    if (!termo) return registros
    return registros.filter(
      (r) =>
        r.expand?.devedor?.nome?.toLowerCase().includes(termo) ||
        r.expand?.devedor?.cpf_cnpj?.toLowerCase().includes(termo),
    )
  }, [registros, buscando])

  const resumo = useMemo(() => {
    const porEtapa: Record<string, number> = {}
    registros.forEach((r) => {
      porEtapa[r.etapa] = (porEtapa[r.etapa] || 0) + 1
    })
    return {
      total: registros.length,
      ativos: registros.filter((r) => r.ativo).length,
      pausados: registros.filter((r) => !r.ativo && r.etapa === 'pausada').length,
      concluidos: registros.filter((r) => r.etapa === 'concluida').length,
      semConsentimento: registros.filter(
        (r) => !r.expand?.devedor?.consentimento_whatsapp && r.canal === 'WhatsApp' && r.ativo,
      ).length,
    }
  }, [registros])

  const etapaInfo = (etapa: string) =>
    ETAPAS_REGUA.find((e) => e.value === etapa) || {
      label: etapa,
      cor: 'bg-slate-100 text-slate-600',
    }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Régua de Cobrança Automática</h1>
          <p className="text-sm text-slate-500">
            Acionamento automático por WhatsApp/e-mail: pré-vencimento → vencimento → pós-vencimento
            → proposta de acordo.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={handleExecutarAgora}
            disabled={executando}
            className="text-sky-300 bg-sky-500/15 border border-sky-500/30 hover:bg-sky-500/25 hover:text-sky-200 hover:shadow-[0_0_10px_rgba(56,189,248,0.35)] text-xs h-9 transition-all duration-150"
          >
            {' '}
            {executando ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1" />
            ) : (
              <Play className="h-4 w-4 mr-1" />
            )}
            Executar agora
          </Button>
          <Button
            onClick={carregar}
            variant="outline"
            disabled={carregando}
            className="text-xs h-9"
          >
            <RefreshCw className={cn('h-4 w-4 mr-1', carregando && 'animate-spin')} />
            Atualizar
          </Button>
          <Link to="/configuracoes?tab=whatsapp">
            <Button
              variant="outline"
              className="text-xs h-9 border-[#E5E9F0] text-slate-700 hover:bg-slate-100 flex items-center gap-1.5"
            >
              <Smartphone className="h-4 w-4 text-[#0F4C81]" />
              <span>Instâncias WhatsApp</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* Cards de resumo */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-slate-500">Total na régua</p>
            <p className="text-2xl font-bold text-slate-800">{resumo.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-slate-500">Ativos</p>
            <p className="text-2xl font-bold text-emerald-600">{resumo.ativos}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-slate-500">Pausados</p>
            <p className="text-2xl font-bold text-slate-500">{resumo.pausados}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-slate-500">Concluídos</p>
            <p className="text-2xl font-bold text-sky-300">{resumo.concluidos}</p>
          </CardContent>
        </Card>
        <Card className="border-amber-200 bg-amber-50/50">
          <CardContent className="pt-4">
            <p className="text-xs text-amber-600">Sem consentimento LGPD</p>
            <p className="text-2xl font-bold text-amber-600">{resumo.semConsentimento}</p>
          </CardContent>
        </Card>
      </div>

      {/* Resultado da última execução */}
      {resultado && (
        <Card className="border-emerald-200 bg-emerald-50/50">
          <CardContent className="pt-4 space-y-3">
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <span className="flex items-center gap-1 text-emerald-700 font-medium">
                <Zap className="h-4 w-4" /> Execução concluída
              </span>
              <span className="text-slate-600">
                {resultado.totalDevedores} analisados · {resultado.enviados} enviados
              </span>
              {resultado.pausados > 0 && (
                <span className="inline-flex items-center gap-1 text-indigo-700 font-medium">
                  <Clock className="h-3.5 w-3.5" /> {resultado.pausados} pausados (promessa de
                  pagamento)
                </span>
              )}
              <span className="text-slate-600">{resultado.semConsentimento} sem consentimento</span>
              <span className="text-slate-600">{resultado.concluidos} concluídos</span>
              {resultado.erros > 0 && (
                <span className="text-rose-600 font-medium">{resultado.erros} erros</span>
              )}
            </div>

            {resultado.detalhes && resultado.detalhes.length > 0 && (
              <div className="max-h-48 overflow-y-auto space-y-1 text-xs border rounded p-2 bg-white">
                {resultado.detalhes.map((det, i) => (
                  <div
                    key={i}
                    className={cn(
                      'flex items-center justify-between py-1 px-2 rounded',
                      det.motivo === 'pausado_promessa_pagamento'
                        ? 'bg-indigo-50/80 text-indigo-800'
                        : det.ok
                          ? 'bg-slate-50'
                          : 'bg-red-50 text-red-700',
                    )}
                  >
                    <span className="font-medium">{det.devedor}</span>
                    <span className="text-slate-500">
                      {det.motivo === 'pausado_promessa_pagamento'
                        ? `Pausado até ${det.pausadoAte ? formatarData(det.pausadoAte) : 'data prometida'} (promessa de pagamento)`
                        : `${det.etapa} • ${det.canal}${det.erro ? ` (${det.erro})` : ''}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Busca */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <Input
          placeholder="Buscar por nome ou CPF/CNPJ..."
          value={buscando}
          onChange={(e) => setBuscando(e.target.value)}
          className="pl-9 h-9 text-sm"
        />
      </div>

      {/* Tabela */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-slate-700">
            Devedores na régua ({filtrados.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {carregando ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-[#0F4C81]" />
            </div>
          ) : filtrados.length === 0 ? (
            <div className="text-center py-12 text-sm text-slate-400">
              Nenhum devedor na régua. Clique no botão &quot;Executar agora&quot; para processar os
              devedores.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                    <th className="px-4 py-2.5 font-medium">Devedor</th>
                    <th className="px-4 py-2.5 font-medium">Valor em aberto</th>
                    <th className="px-4 py-2.5 font-medium">Vencimento</th>
                    <th className="px-4 py-2.5 font-medium">Etapa</th>
                    <th className="px-4 py-2.5 font-medium">Canal</th>
                    <th className="px-4 py-2.5 font-medium">Contatos</th>
                    <th className="px-4 py-2.5 font-medium">Próx. contato</th>
                    <th className="px-4 py-2.5 font-medium">LGPD</th>
                    <th className="px-4 py-2.5 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((reg) => {
                    const dev = reg.expand?.devedor
                    const etapa = etapaInfo(reg.etapa)
                    const consentimento = dev?.consentimento_whatsapp
                    const promessa = dev?.id ? promessasAtivas[dev.id] : null
                    const estaPausadoPromessa = Boolean(
                      promessa ||
                      (reg.etapa === 'pausada' &&
                        reg.proxima_data &&
                        reg.proxima_data.slice(0, 10) > new Date().toISOString().slice(0, 10)),
                    )
                    const dataPausaExibicao =
                      promessa?.dataFormatada ||
                      (reg.proxima_data ? formatarData(reg.proxima_data) : '')
                    return (
                      <tr key={reg.id} className="border-b hover:bg-slate-50/60">
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-slate-800">{dev?.nome || '—'}</div>
                          {dev?.setor && (
                            <span className="text-xs text-slate-400">{dev.setor}</span>
                          )}
                          {estaPausadoPromessa && (
                            <div className="mt-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <Clock className="h-3 w-3 text-indigo-500" />
                                Pausado até {dataPausaExibicao} (
                                {promessa?.motivo || 'promessa de pagamento'})
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-700">
                          {formatarMoeda(dev?.valor_em_aberto ?? 0)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {dev?.data_vencimento ? formatarData(dev.data_vencimento) : '—'}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge
                            className={cn(
                              'text-[11px] font-medium',
                              estaPausadoPromessa
                                ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                                : etapa.cor,
                            )}
                          >
                            {estaPausadoPromessa ? 'Pausada (promessa)' : etapa.label}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="inline-flex items-center gap-1 text-slate-600">
                            {ICONE_CANAL[reg.canal] || null}
                            {reg.canal}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{reg.contatos_enviados || 0}</td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {reg.proxima_data ? formatarData(reg.proxima_data) : '—'}
                        </td>
                        <td className="px-4 py-2.5">
                          {consentimento ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 text-xs">
                              <ShieldCheck className="h-3.5 w-3.5" /> OK
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-500 text-xs">
                              <AlertTriangle className="h-3.5 w-3.5" /> Pendente
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="flex justify-end gap-1">
                            {reg.ativo ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 w-7 p-0"
                                  title="Pausar"
                                  onClick={() => handlePausar(reg)}
                                >
                                  <Pause className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 w-7 p-0 text-emerald-600"
                                  title="Concluir"
                                  onClick={() => handleConcluir(reg)}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 w-7 p-0 text-sky-300 border-sky-500/30 hover:bg-sky-500/15 hover:text-sky-200"
                                title="Reativar"
                                onClick={() => handleReativar(reg)}
                              >
                                <Play className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Aviso LGPD */}
      {resumo.semConsentimento > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <div>
            <strong>{resumo.semConsentimento} devedor(es)</strong> com WhatsApp não têm
            consentimento LGPD registrado e não serão acionados automaticamente. Confirme o
            consentimento no cadastro do devedor para liberar o disparo.
          </div>
        </div>
      )}
    </div>
  )
}
