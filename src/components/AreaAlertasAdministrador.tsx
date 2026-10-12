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

      {/* 3 CARDS HORIZONTAIS DE ALERTA (ESTILO NEXAFIN COM TINTAS TRANSLÚCIDAS E SETA CLICÁVEL) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* BANNER 1: Vencendo em 5 dias (Âmbar/Dourado) */}
        <div
          className="relative rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 border transition-all hover:scale-[1.01] overflow-hidden"
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.12)',
            borderColor: 'rgba(245, 158, 11, 0.35)',
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Chip de Ícone à esquerda */}
            <div
              className="h-12 w-12 rounded-xl flex items-center justify-center shrink-0 border shadow-inner"
              style={{
                backgroundColor: 'rgba(245, 158, 11, 0.22)',
                borderColor: 'rgba(245, 158, 11, 0.45)',
              }}
            >
              <Calendar className="h-6 w-6 text-amber-300" />
            </div>

            <div className="min-w-0 space-y-0.5">
              <span className="text-xs font-semibold text-amber-300 block truncate">
                Vencendo em 5 dias
              </span>
              <p className="text-xl sm:text-2xl font-black text-white tracking-tight tabular-nums font-mono">
                {formatarMoeda(vencendo5Dias.totalReceber + vencendo5Dias.totalPagar)}
              </p>
              <p className="text-[11px] text-slate-300 truncate">
                {vencendo5Dias.qtdTotal} títulos (
                <span className="text-emerald-300 font-medium">
                  +{formatarMoeda(vencendo5Dias.totalReceber)}
                </span>
                {' / '}
                <span className="text-rose-300 font-medium">
                  -{formatarMoeda(vencendo5Dias.totalPagar)}
                </span>
                )
              </p>
            </div>
          </div>

          <Link
            to="/contas-receber"
            className="h-9 w-9 rounded-full flex items-center justify-center shrink-0 border transition-all hover:scale-105"
            style={{
              backgroundColor: 'rgba(245, 158, 11, 0.25)',
              borderColor: 'rgba(245, 158, 11, 0.45)',
            }}
            title="Ver títulos a vencer"
          >
            <ChevronRight className="h-5 w-5 text-amber-200" />
          </Link>
        </div>

        {/* BANNER 2: Inadimplência / Atrasados (Vermelho Coral) */}
        <div
          className="relative rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 border transition-all hover:scale-[1.01] overflow-hidden"
          style={{
            backgroundColor: 'rgba(239, 68, 68, 0.12)',
            borderColor: 'rgba(239, 68, 68, 0.35)',
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Chip de Ícone à esquerda */}
            <div
              className="h-12 w-12 rounded-xl flex items-center justify-center shrink-0 border shadow-inner"
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.22)',
                borderColor: 'rgba(239, 68, 68, 0.45)',
              }}
            >
              <AlertTriangle className="h-6 w-6 text-rose-300" />
            </div>

            <div className="min-w-0 space-y-0.5">
              <span className="text-xs font-semibold text-rose-300 block truncate">
                Inadimplência
              </span>
              <p className="text-xl sm:text-2xl font-black text-white tracking-tight tabular-nums font-mono">
                {formatarMoeda(emAtraso.totalReceber)}
              </p>
              <p className="text-[11px] text-slate-300 truncate">
                {emAtraso.qtdReceber} títulos de clientes em atraso
              </p>
            </div>
          </div>

          <Link
            to="/devedores"
            className="h-9 w-9 rounded-full flex items-center justify-center shrink-0 border transition-all hover:scale-105"
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.25)',
              borderColor: 'rgba(239, 68, 68, 0.45)',
            }}
            title="Ver lista de inadimplência"
          >
            <ChevronRight className="h-5 w-5 text-rose-200" />
          </Link>
        </div>

        {/* BANNER 3: Projeção Semanal (Azul Royal) */}
        <div
          className="relative rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 border transition-all hover:scale-[1.01] overflow-hidden"
          style={{
            backgroundColor: 'rgba(2, 132, 199, 0.12)',
            borderColor: 'rgba(2, 132, 199, 0.35)',
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Chip de Ícone à esquerda */}
            <div
              className="h-12 w-12 rounded-xl flex items-center justify-center shrink-0 border shadow-inner"
              style={{
                backgroundColor: 'rgba(2, 132, 199, 0.22)',
                borderColor: 'rgba(2, 132, 199, 0.45)',
              }}
            >
              <TrendingUp className="h-6 w-6 text-sky-300" />
            </div>

            <div className="min-w-0 space-y-0.5">
              <span className="text-xs font-semibold text-sky-300 block truncate">
                Projeção semanal (7 dias)
              </span>
              <p className="text-xl sm:text-2xl font-black text-white tracking-tight tabular-nums font-mono">
                {formatarMoeda(caixaBaixo.entradasPrevistas7d)}
              </p>
              <p className="text-[11px] text-slate-300 truncate">
                Entradas previstas &bull; Saldo líq: {formatarMoeda(caixaBaixo.saldoProjetado7d)}
              </p>
            </div>
          </div>

          <Link
            to="/painel"
            className="h-9 w-9 rounded-full flex items-center justify-center shrink-0 border transition-all hover:scale-105"
            style={{
              backgroundColor: 'rgba(2, 132, 199, 0.25)',
              borderColor: 'rgba(2, 132, 199, 0.45)',
            }}
            title="Abrir fluxo de caixa projetado"
          >
            <ChevronRight className="h-5 w-5 text-sky-200" />
          </Link>
        </div>
      </div>

      {/* Grid com o Detalhamento dos Títulos dos Alertas (Accordion/Expansível) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* ========================================================
            DETALHE 1: Próximos Vencimentos (5 Dias)
           ======================================================== */}
        <Card className="border-[#222736] shadow-sm bg-[#151821] overflow-hidden flex flex-col justify-between">
          <div>
            <CardHeader className="p-4 pb-3 border-b border-[#222736] bg-[#11131B]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                      Vencendo em 5 Dias &bull; Títulos Imediatos
                    </CardTitle>
                    <p className="text-[11px] text-slate-400">
                      Receitas e despesas com prazo imediato de liquidação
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
            DETALHE 2: Contas em Atraso (Mais Antigas Primeiro)
           ======================================================== */}
        <Card className="border-[#222736] shadow-sm bg-[#151821] overflow-hidden flex flex-col justify-between">
          <div>
            <CardHeader className="p-4 pb-3 border-b border-[#222736] bg-[#11131B]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30">
                    <ShieldAlert className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                      Contas em Atraso &bull; Prioridade Antigas
                    </CardTitle>
                    <p className="text-[11px] text-slate-400">
                      Pendências mais antigas ordenadas por tempo de atraso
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
