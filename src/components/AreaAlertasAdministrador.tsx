import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bell,
  Clock,
  AlertTriangle,
  ArrowUpCircle,
  ArrowDownCircle,
  TrendingDown,
  TrendingUp,
  ExternalLink,
  ChevronRight,
  ShieldAlert,
  CheckCircle2,
  Sliders,
  Calendar,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatarData } from '@/types/financeiro'
import type { ResumoAlertasFinanceiros, ItemAlertaTitulo } from '@/utils/alertasFinanceiros'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'

interface AreaAlertasAdministradorProps {
  alertas: ResumoAlertasFinanceiros
  onAtualizar?: () => void
}

function formatarMoeda(val: number): string {
  return Number(val || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}

export function AreaAlertasAdministrador({ alertas }: AreaAlertasAdministradorProps) {
  const { obterNomeSetor, obterCorSetor } = useConfiguracoes()
  const [limiteItensVencendo, setLimiteItensVencendo] = useState(5)
  const [limiteItensAtraso, setLimiteItensAtraso] = useState(5)

  const { vencendo5Dias, emAtraso, caixaBaixo } = alertas

  const itensVencendoExibidos = vencendo5Dias.itens.slice(0, limiteItensVencendo)
  const itensAtrasoExibidos = emAtraso.itens.slice(0, limiteItensAtraso)

  return (
    <section className="space-y-4">
      {/* Cabeçalho da Seção de Alertas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#151821] p-4 sm:p-5 rounded-xl border border-[#222736]">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] flex items-center justify-center shrink-0 border border-[#D4AF37]/20">
            <Bell className="h-5 w-5 text-[#D4AF37]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base sm:text-lg font-bold text-slate-100">
                Alertas Automáticos do Administrador
              </h3>
              <Badge
                variant="outline"
                className={cn(
                  'text-[10px] font-bold px-2 py-0.5',
                  alertas.totalAlertasCriticos > 0
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                    : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
                )}
              >
                {alertas.totalAlertasCriticos > 0
                  ? `${alertas.totalAlertasCriticos} atenção necessária`
                  : 'Rotina em dia'}
              </Badge>
            </div>
            <p className="text-xs text-slate-400">
              Avisos da rotina financeira em tempo real: vencimentos em 5 dias, títulos em atraso e
              projeção semanal.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <Link to="/configuracoes?tab=emitente">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-8 text-slate-300 border-[#222736] bg-[#0B0C11] hover:bg-[#1B1F2B] hover:text-white gap-1.5"
            >
              <Sliders className="h-3.5 w-3.5 text-[#D4AF37]" />
              Configurar Valor Mínimo
            </Button>
          </Link>
        </div>
      </div>

      {/* Grid com os 3 Cards Principais de Alerta */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* ========================================================
            CARD 1: Vencendo nos Próximos 5 Dias
           ======================================================== */}
        <Card className="border-[#222736] shadow-sm bg-[#151821] overflow-hidden flex flex-col justify-between border-t-2 border-t-[#D4AF37]">
          <div>
            <CardHeader className="p-4 pb-3 border-b border-[#222736] bg-[#11131B]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] flex items-center justify-center shrink-0 border border-[#D4AF37]/20">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                      Vencendo em 5 Dias
                    </CardTitle>
                    <p className="text-[11px] text-slate-400">
                      Receitas e despesas com prazo imediato
                    </p>
                  </div>
                </div>

                <Badge
                  className={cn(
                    'text-[10px] font-bold px-2 py-0.5',
                    vencendo5Dias.qtdTotal > 0
                      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                      : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
                  )}
                >
                  {vencendo5Dias.qtdTotal} {vencendo5Dias.qtdTotal === 1 ? 'título' : 'títulos'}
                </Badge>
              </div>

              {/* Subtotal consolidado */}
              <div className="mt-3 pt-2 border-t border-[#222736] grid grid-cols-2 gap-2 text-[11px]">
                <div className="bg-[#0B0C11] p-2 rounded-lg border border-[#222736]">
                  <span className="text-[10px] font-bold text-emerald-400 uppercase flex items-center gap-1">
                    <ArrowUpCircle className="h-3 w-3 text-emerald-400" />
                    A Receber ({vencendo5Dias.qtdReceber})
                  </span>
                  <p className="text-xs font-black text-emerald-400 mt-0.5 tabular-nums">
                    {formatarMoeda(vencendo5Dias.totalReceber)}
                  </p>
                </div>
                <div className="bg-[#0B0C11] p-2 rounded-lg border border-[#222736]">
                  <span className="text-[10px] font-bold text-rose-400 uppercase flex items-center gap-1">
                    <ArrowDownCircle className="h-3 w-3 text-rose-400" />
                    A Pagar ({vencendo5Dias.qtdPagar})
                  </span>
                  <p className="text-xs font-black text-rose-400 mt-0.5 tabular-nums">
                    {formatarMoeda(vencendo5Dias.totalPagar)}
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-3 space-y-2">
              {vencendo5Dias.qtdTotal === 0 ? (
                <div className="p-6 text-center space-y-1.5">
                  <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
                  <p className="text-xs font-bold text-slate-200">
                    Nenhum vencimento nos próximos 5 dias
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Todas as contas imediatas estão controladas.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {itensVencendoExibidos.map((item) => (
                    <ItemAlertaCard
                      key={item.id}
                      item={item}
                      tipoBadgeLabel={
                        item.diasDiferenca === 0
                          ? 'Vence hoje!'
                          : item.diasDiferenca === 1
                            ? 'Vence amanhã'
                            : `Vence em ${item.diasDiferenca} dias`
                      }
                      tipoBadgeCor="bg-amber-500/15 text-amber-400 border-amber-500/30 font-bold"
                      obterNomeSetor={obterNomeSetor}
                      obterCorSetor={obterCorSetor}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </div>

          {/* Rodapé com controles de paginação/atalhos */}
          {vencendo5Dias.qtdTotal > 0 && (
            <div className="p-3 pt-0 border-t border-[#222736] flex items-center justify-between text-xs bg-[#11131B]">
              {vencendo5Dias.qtdTotal > limiteItensVencendo ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setLimiteItensVencendo((prev) => prev + 5)}
                  className="text-[11px] text-[#D4AF37] h-7 px-2 font-semibold hover:bg-[#151821]"
                >
                  Exibir mais (+5 de {vencendo5Dias.qtdTotal})
                </Button>
              ) : limiteItensVencendo > 5 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setLimiteItensVencendo(5)}
                  className="text-[11px] text-slate-400 h-7 px-2 font-medium"
                >
                  Recolher
                </Button>
              ) : (
                <span className="text-[11px] text-slate-500">
                  Exibindo {itensVencendoExibidos.length} de {vencendo5Dias.qtdTotal}
                </span>
              )}

              <div className="flex items-center gap-1.5">
                <Link
                  to="/contas-receber"
                  className="text-[11px] text-[#D4AF37] hover:underline font-semibold"
                >
                  Receber
                </Link>
                <span className="text-slate-600">&bull;</span>
                <Link
                  to="/contas-pagar"
                  className="text-[11px] text-rose-400 hover:underline font-semibold"
                >
                  Pagar
                </Link>
              </div>
            </div>
          )}
        </Card>

        {/* ========================================================
            CARD 2: Contas em Atraso (Mais Antigas Primeiro)
           ======================================================== */}
        <Card className="border-[#222736] shadow-sm bg-[#151821] overflow-hidden flex flex-col justify-between border-t-2 border-t-rose-500">
          <div>
            <CardHeader className="p-4 pb-3 border-b border-[#222736] bg-[#11131B]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30">
                    <ShieldAlert className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                      Contas em Atraso
                    </CardTitle>
                    <p className="text-[11px] text-slate-400">
                      Prioridade para as pendências mais antigas
                    </p>
                  </div>
                </div>

                <Badge
                  className={cn(
                    'text-[10px] font-bold px-2 py-0.5',
                    emAtraso.qtdTotal > 0
                      ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                      : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
                  )}
                >
                  {emAtraso.qtdTotal} {emAtraso.qtdTotal === 1 ? 'pendência' : 'pendências'}
                </Badge>
              </div>

              {/* Subtotal consolidado */}
              <div className="mt-3 pt-2 border-t border-[#222736] grid grid-cols-2 gap-2 text-[11px]">
                <div className="bg-[#0B0C11] p-2 rounded-lg border border-[#222736]">
                  <span className="text-[10px] font-bold text-amber-400 uppercase flex items-center gap-1">
                    <ArrowUpCircle className="h-3 w-3 text-amber-400" />
                    Receber em Atraso ({emAtraso.qtdReceber})
                  </span>
                  <p className="text-xs font-black text-amber-400 mt-0.5 tabular-nums">
                    {formatarMoeda(emAtraso.totalReceber)}
                  </p>
                </div>
                <div className="bg-[#0B0C11] p-2 rounded-lg border border-[#222736]">
                  <span className="text-[10px] font-bold text-rose-400 uppercase flex items-center gap-1">
                    <ArrowDownCircle className="h-3 w-3 text-rose-400" />
                    Pagar em Atraso ({emAtraso.qtdPagar})
                  </span>
                  <p className="text-xs font-black text-rose-400 mt-0.5 tabular-nums">
                    {formatarMoeda(emAtraso.totalPagar)}
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-3 space-y-2">
              {emAtraso.qtdTotal === 0 ? (
                <div className="p-6 text-center space-y-1.5">
                  <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
                  <p className="text-xs font-bold text-slate-200">Nenhuma conta em atraso</p>
                  <p className="text-[11px] text-slate-500">
                    Parabéns! Todas as contas a receber e a pagar estão em dia.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {itensAtrasoExibidos.map((item) => (
                    <ItemAlertaCard
                      key={item.id}
                      item={item}
                      tipoBadgeLabel={`Atrasada há ${item.diasDiferenca} ${item.diasDiferenca === 1 ? 'dia' : 'dias'}`}
                      tipoBadgeCor="bg-rose-500 text-white font-bold"
                      destaqueAtraso
                      obterNomeSetor={obterNomeSetor}
                      obterCorSetor={obterCorSetor}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </div>

          {/* Rodapé com atalhos */}
          {emAtraso.qtdTotal > 0 && (
            <div className="p-3 pt-0 border-t border-[#222736] flex items-center justify-between text-xs bg-[#11131B]">
              {emAtraso.qtdTotal > limiteItensAtraso ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setLimiteItensAtraso((prev) => prev + 5)}
                  className="text-[11px] text-rose-400 h-7 px-2 font-semibold hover:bg-[#151821]"
                >
                  Exibir mais (+5 de {emAtraso.qtdTotal})
                </Button>
              ) : limiteItensAtraso > 5 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setLimiteItensAtraso(5)}
                  className="text-[11px] text-slate-400 h-7 px-2 font-medium"
                >
                  Recolher
                </Button>
              ) : (
                <span className="text-[11px] text-slate-500">
                  Exibindo {itensAtrasoExibidos.length} de {emAtraso.qtdTotal}
                </span>
              )}

              <div className="flex items-center gap-1.5">
                <Link
                  to="/devedores"
                  className="text-[11px] text-amber-400 hover:underline font-semibold"
                >
                  Cobranças
                </Link>
                <span className="text-slate-600">&bull;</span>
                <Link
                  to="/contas-em-atraso"
                  className="text-[11px] text-rose-400 hover:underline font-semibold"
                >
                  Ver todas
                </Link>
              </div>
            </div>
          )}
        </Card>

        {/* ========================================================
            CARD 3: Aviso de Caixa Baixo (Projeção 7 Dias)
           ======================================================== */}
        <Card
          className={cn(
            'border shadow-sm bg-[#151821] overflow-hidden flex flex-col justify-between border-t-2',
            caixaBaixo.disparado
              ? 'border-t-rose-500 border-[#222736]'
              : caixaBaixo.configurado
                ? 'border-t-emerald-500 border-[#222736]'
                : 'border-t-slate-500 border-[#222736]',
          )}
        >
          <div>
            <CardHeader className="p-4 pb-3 border-b border-[#222736] bg-[#11131B]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      'h-8 w-8 rounded-lg flex items-center justify-center shrink-0 border',
                      caixaBaixo.disparado
                        ? 'bg-rose-500/15 text-rose-400 border-rose-500/30 animate-pulse'
                        : caixaBaixo.configurado
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          : 'bg-slate-500/15 text-slate-400 border-slate-500/30',
                    )}
                  >
                    {caixaBaixo.disparado ? (
                      <AlertTriangle className="h-4 w-4 text-rose-400" />
                    ) : (
                      <TrendingUp className="h-4 w-4 text-emerald-400" />
                    )}
                  </div>
                  <div>
                    <CardTitle className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                      Projeção de Caixa (7 Dias)
                    </CardTitle>
                    <p className="text-[11px] text-slate-400">
                      Saldo líquido previsto para a semana
                    </p>
                  </div>
                </div>

                <Badge
                  className={cn(
                    'text-[10px] font-bold px-2 py-0.5',
                    caixaBaixo.disparado
                      ? 'bg-rose-500 text-white animate-pulse'
                      : caixaBaixo.configurado
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : 'bg-slate-500/15 text-slate-400 border-slate-500/30',
                  )}
                >
                  {caixaBaixo.disparado
                    ? 'Alerta: Caixa Baixo'
                    : caixaBaixo.configurado
                      ? 'Caixa Saudável'
                      : 'Informativo'}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-4 space-y-3.5">
              {/* Valor do saldo projetado */}
              <div
                className={cn(
                  'p-3.5 rounded-xl border',
                  caixaBaixo.disparado
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                    : caixaBaixo.saldoProjetado7d >= 0
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-300',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1">
                    {caixaBaixo.saldoProjetado7d >= 0 ? (
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
                    )}
                    Saldo Projetado (7 Dias)
                  </span>
                  <span className="text-[10px] font-medium text-slate-400">Entradas − Saídas</span>
                </div>
                <p
                  className={cn(
                    'text-2xl font-black mt-1 tabular-nums',
                    caixaBaixo.disparado
                      ? 'text-rose-400'
                      : caixaBaixo.saldoProjetado7d >= 0
                        ? 'text-emerald-400'
                        : 'text-amber-400',
                  )}
                >
                  {formatarMoeda(caixaBaixo.saldoProjetado7d)}
                </p>

                {caixaBaixo.disparado && (
                  <p className="text-[11px] text-rose-400 font-medium mt-1">
                    Faltam <strong>{formatarMoeda(Math.abs(caixaBaixo.diferenca))}</strong> para
                    atingir o mínimo estipulado.
                  </p>
                )}
              </div>

              {/* Detalhes do fluxo dos 7 dias */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-[#0B0C11] border border-[#222736]">
                  <span className="text-[10px] text-slate-400 block font-medium">
                    Entradas Previstas (7d)
                  </span>
                  <span className="font-extrabold text-emerald-400 text-xs tabular-nums">
                    +{formatarMoeda(caixaBaixo.entradasPrevistas7d)}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-[#0B0C11] border border-[#222736]">
                  <span className="text-[10px] text-slate-400 block font-medium">
                    Saídas Previstas (7d)
                  </span>
                  <span className="font-extrabold text-rose-400 text-xs tabular-nums">
                    -{formatarMoeda(caixaBaixo.saidasPrevistas7d)}
                  </span>
                </div>
              </div>

              {/* Parâmetro de configuração do valor mínimo */}
              <div className="p-2.5 rounded-lg bg-[#0B0C11] border border-[#222736] text-[11px] flex items-center justify-between">
                <div>
                  <span className="text-slate-400 block">Mínimo definido pelo Admin:</span>
                  <span className="font-bold text-slate-200 text-xs tabular-nums">
                    {caixaBaixo.configurado
                      ? formatarMoeda(caixaBaixo.valorMinimo)
                      : 'Não configurado (R$ 0,00)'}
                  </span>
                </div>
                <Link to="/configuracoes?tab=emitente">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[11px] text-[#D4AF37] hover:bg-[#151821] font-semibold"
                  >
                    Ajustar
                    <ChevronRight className="h-3 w-3 ml-0.5" />
                  </Button>
                </Link>
              </div>

              {/* Mensagem explicativa */}
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {caixaBaixo.disparado ? (
                  <span className="text-rose-400 font-semibold">
                    Atenção: O fluxo de caixa dos próximos 7 dias está abaixo da reserva mínima
                    necessária definida pela administração. Antecipe recebimentos ou renegocie
                    prazos de saída.
                  </span>
                ) : caixaBaixo.configurado ? (
                  <span>
                    O caixa projetado para os próximos 7 dias permanece seguro e acima do valor
                    mínimo estabelecido.
                  </span>
                ) : (
                  <span>
                    Defina um valor mínimo de caixa nas Configurações do Emitente para ativar este
                    aviso preventivo automático.
                  </span>
                )}
              </p>
            </CardContent>
          </div>

          <div className="p-3 pt-0 border-t border-[#222736] flex items-center justify-between text-xs bg-[#11131B]">
            <span className="text-[11px] text-slate-500">Horizonte de 7 dias corridos</span>
            <Link
              to="/painel"
              className="text-[11px] text-[#D4AF37] hover:underline font-semibold flex items-center gap-1"
            >
              Abrir Fluxo de Caixa
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </Card>
      </div>
    </section>
  )
}

/**
 * Subcomponente de Card Individual de Alerta de Título (Receber ou Pagar)
 */
function ItemAlertaCard({
  item,
  tipoBadgeLabel,
  tipoBadgeCor,
  destaqueAtraso = false,
  obterNomeSetor,
  obterCorSetor,
}: {
  item: ItemAlertaTitulo
  tipoBadgeLabel: string
  tipoBadgeCor: string
  destaqueAtraso?: boolean
  obterNomeSetor: (key: string) => string
  obterCorSetor: (key: string) => { cor: string; corBg: string; corBadge: string }
}) {
  const ehReceber = item.tipoOperacao === 'receber'
  const corSetor = item.setor ? obterCorSetor(item.setor) : null
  const nomeSetor = item.setor ? obterNomeSetor(item.setor) : null

  return (
    <div
      className={cn(
        'p-2.5 rounded-lg border transition-all flex flex-col justify-between gap-1.5',
        destaqueAtraso
          ? 'bg-[#151821] border-rose-500/30 hover:border-rose-500/50'
          : 'bg-[#0B0C11] border-[#222736] hover:border-[#353C50]',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge
              className={cn(
                'text-[9px] font-bold px-1.5 py-0 h-4',
                ehReceber
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-400 border-rose-500/30',
              )}
            >
              {ehReceber ? 'Receber' : 'Pagar'}
            </Badge>

            <Badge className={cn('text-[9px] font-bold px-1.5 py-0 h-4', tipoBadgeCor)}>
              {tipoBadgeLabel}
            </Badge>

            {nomeSetor && corSetor && (
              <span
                className="text-[9px] font-semibold px-1 py-0 rounded border border-[#222736]"
                style={{
                  backgroundColor: 'rgba(21, 24, 33, 0.8)',
                  color: corSetor.cor,
                }}
              >
                {nomeSetor}
              </span>
            )}
          </div>

          <h4
            className="text-xs font-bold text-slate-100 truncate block mt-1"
            title={item.descricao}
          >
            {item.descricao}
          </h4>

          <p className="text-[11px] text-slate-400 truncate block" title={item.entidadeNome}>
            <span className="text-slate-500 font-medium">
              {ehReceber ? 'Cliente:' : 'Fornecedor:'}
            </span>{' '}
            <strong className="text-slate-300">{item.entidadeNome}</strong>
          </p>
        </div>

        <div className="text-right shrink-0">
          <span
            className={cn(
              'font-black text-xs block tabular-nums',
              ehReceber ? 'text-emerald-400' : 'text-rose-400',
            )}
          >
            {ehReceber ? '+' : '-'}
            {formatarMoeda(item.valor)}
          </span>
          <span className="text-[10px] text-slate-400 flex items-center justify-end gap-1 mt-0.5">
            <Calendar className="h-2.5 w-2.5 text-slate-500" />
            {formatarData(item.dataVencimento)}
          </span>
        </div>
      </div>

      <div className="pt-1 border-t border-[#222736] flex items-center justify-between text-[10px]">
        <span className="text-slate-400 font-medium">
          Vencimento:{' '}
          <strong className="text-slate-300">{formatarData(item.dataVencimento)}</strong>
        </span>
        <Link
          to={item.linkDestino}
          className="text-[#D4AF37] hover:underline font-bold flex items-center gap-0.5"
        >
          Visualizar título
          <ChevronRight className="h-3 w-3" />
        </Link>
      </div>
    </div>
  )
}
