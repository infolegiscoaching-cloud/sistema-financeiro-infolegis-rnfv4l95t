import { useState, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { FileText, BellRing, Users, GraduationCap } from 'lucide-react'
import type { ContaReceber } from '@/types/financeiro'
import type { GrupoContratante } from '@/services/cobrancasContratantes'

export interface DetalheContratanteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  grupo: GrupoContratante | null
  onAbrirCobrancaWhatsApp: (contaPrincipal: ContaReceber, todasContas: ContaReceber[]) => void
  onAbrirGerarDocumento: () => void
}

function formatarMoeda(val: number): string {
  return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatarDataBr(iso?: string): string {
  if (!iso) return '—'
  const partes = iso.split('T')[0].split('-')
  if (partes.length < 3) return iso
  return `${partes[2]}/${partes[1]}/${partes[0]}`
}

export function DetalheContratanteModal({
  open,
  onOpenChange,
  grupo,
  onAbrirCobrancaWhatsApp,
  onAbrirGerarDocumento,
}: DetalheContratanteModalProps) {
  const [filtroSituacaoInterno, setFiltroSituacaoInterno] = useState<string>('todas')
  const [filtroAlunoInterno, setFiltroAlunoInterno] = useState<string>('todos')
  const [buscaInterna, setBuscaInterna] = useState<string>('')

  // Filtragem das cobranças exibidas no modal
  const cobrancasExibidas = useMemo(() => {
    if (!grupo) return []
    return grupo.cobrancas.filter((item) => {
      // Filtro de aluno
      if (filtroAlunoInterno !== 'todos' && item.alunoId !== filtroAlunoInterno) {
        return false
      }

      // Filtro de situação
      if (filtroSituacaoInterno === 'em_aberto' && item.conta.status === 'recebido') {
        return false
      }
      if (filtroSituacaoInterno === 'vencidas' && !item.isVencida) {
        return false
      }
      if (
        filtroSituacaoInterno === 'pagas' &&
        item.conta.status !== 'recebido' &&
        item.valorPagoEfetivo <= 0
      ) {
        return false
      }

      // Busca por descrição ou identificador
      if (buscaInterna.trim()) {
        const termo = buscaInterna.toLowerCase()
        const desc = (item.conta.descricao || '').toLowerCase()
        const ident = (item.conta.identificador_titulo || '').toLowerCase()
        const rotulo = item.beneficiarioRotulo.toLowerCase()
        if (!desc.includes(termo) && !ident.includes(termo) && !rotulo.includes(termo)) {
          return false
        }
      }

      return true
    })
  }, [grupo, filtroSituacaoInterno, filtroAlunoInterno, buscaInterna])

  // Contas do responsável para disparo de cobrança
  const todasContasDoResponsavel = useMemo(() => {
    if (!grupo) return []
    return grupo.cobrancas.map((c) => c.conta)
  }, [grupo])

  const contasEmAbertoOuVencidas = useMemo(() => {
    if (!grupo) return []
    return grupo.cobrancas
      .filter((c) => c.conta.status !== 'recebido' && c.saldoEfetivo > 0)
      .map((c) => c.conta)
  }, [grupo])

  if (!grupo) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col bg-zinc-900 border-zinc-800 text-zinc-100 p-0 overflow-hidden">
        {/* Cabeçalho */}
        <div className="p-6 border-b border-zinc-800 bg-zinc-950/60">
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <DialogTitle className="text-2xl font-bold text-zinc-100">
                    {grupo.nomeContratante}
                  </DialogTitle>
                  <Badge
                    variant="outline"
                    className={
                      grupo.tipoContratante === 'responsavel'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                        : 'border-blue-500/40 bg-blue-500/10 text-blue-300'
                    }
                  >
                    {grupo.tipoContratante === 'responsavel'
                      ? 'Responsável Financeiro'
                      : 'Próprio Aluno (Maior)'}
                  </Badge>
                </div>
                <DialogDescription className="text-zinc-400 mt-1 flex flex-wrap items-center gap-3 text-xs">
                  <span>
                    CPF:{' '}
                    <strong className="text-zinc-200 font-mono">
                      {grupo.cpfContratante || '—'}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Telefone:{' '}
                    <strong className="text-zinc-200">{grupo.telefoneContratante || '—'}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Email:{' '}
                    <strong className="text-zinc-200">{grupo.emailContratante || '—'}</strong>
                  </span>
                </DialogDescription>
              </div>

              {/* Ações principais */}
              <div className="flex items-center gap-2">
                <Button
                  onClick={onAbrirGerarDocumento}
                  variant="outline"
                  size="sm"
                  className="border-amber-500/40 text-amber-300 hover:bg-amber-500/10 gap-1.5"
                >
                  <FileText className="w-4 h-4" />
                  Gerar Carnê / Contrato
                </Button>
                {contasEmAbertoOuVencidas.length > 0 && (
                  <Button
                    onClick={() =>
                      onAbrirCobrancaWhatsApp(contasEmAbertoOuVencidas[0], contasEmAbertoOuVencidas)
                    }
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1.5"
                  >
                    <BellRing className="w-4 h-4" />
                    Cobrar no WhatsApp
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>

          {/* Cards de Métricas do Contratante */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
            <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
              <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block">
                Total em Aberto
              </span>
              <span className="text-lg font-bold text-amber-400 mt-0.5 block">
                {formatarMoeda(grupo.totalEmAberto)}
              </span>
              <span className="text-[11px] text-zinc-500">
                {grupo.qtdTitulosEmAberto} título(s) pendente(s)
              </span>
            </div>

            <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
              <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block">
                Total Vencido
              </span>
              <span className="text-lg font-bold text-rose-400 mt-0.5 block">
                {formatarMoeda(grupo.totalVencido)}
              </span>
              <span className="text-[11px] text-zinc-500">
                {grupo.qtdTitulosVencidos} título(s) em atraso
              </span>
            </div>

            <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
              <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block">
                Total Pago
              </span>
              <span className="text-lg font-bold text-emerald-400 mt-0.5 block">
                {formatarMoeda(grupo.totalPagoPeriodo)}
              </span>
              <span className="text-[11px] text-zinc-500">
                {grupo.qtdTitulosPagos} recebimento(s)
              </span>
            </div>

            <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
              <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block">
                Alunos Vinculados
              </span>
              <span className="text-lg font-bold text-zinc-100 mt-0.5 block">
                {grupo.totalAlunosVinculados}
              </span>
              <span className="text-[11px] text-zinc-500 truncate block">
                {grupo.alunos.map((a) => a.nome.split(' ')[0]).join(', ')}
              </span>
            </div>
          </div>

          {/* Lista de Alunos Beneficiários Vinculados */}
          <div className="mt-4 pt-3 border-t border-zinc-800/80">
            <span className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5 mb-2">
              <Users className="w-3.5 h-3.5 text-amber-400" />
              Alunos Beneficiários ({grupo.alunos.length}):
            </span>
            <div className="flex flex-wrap gap-2">
              {grupo.alunos.map((aluno) => (
                <div
                  key={aluno.id}
                  className="px-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs flex items-center gap-2"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-zinc-400" />
                  <div>
                    <strong className="text-zinc-200">{aluno.nome}</strong>
                    <span className="text-zinc-500 ml-1.5">
                      • {aluno.cursoNome || 'Curso'} ({aluno.turmaNome || 'Turma'})
                    </span>
                  </div>
                  {aluno.menorOuDependente && (
                    <Badge
                      variant="outline"
                      className="text-[10px] py-0 px-1 border-amber-500/30 text-amber-400"
                    >
                      Dependente
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Filtros Internos da Tabela */}
        <div className="p-4 border-b border-zinc-800 bg-zinc-900/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
            <Input
              placeholder="Buscar título, descrição ou aluno..."
              value={buscaInterna}
              onChange={(e) => setBuscaInterna(e.target.value)}
              className="bg-zinc-950 border-zinc-800 text-zinc-100 max-w-xs h-8 text-xs"
            />

            {grupo.alunos.length > 1 && (
              <Select value={filtroAlunoInterno} onValueChange={setFiltroAlunoInterno}>
                <SelectTrigger className="w-[180px] bg-zinc-950 border-zinc-800 text-zinc-100 h-8 text-xs">
                  <SelectValue placeholder="Filtrar por aluno" />
                </SelectTrigger>
                <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-100">
                  <SelectItem value="todos">Todos os Alunos</SelectItem>
                  {grupo.alunos.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={filtroSituacaoInterno} onValueChange={setFiltroSituacaoInterno}>
              <SelectTrigger className="w-[140px] bg-zinc-950 border-zinc-800 text-zinc-100 h-8 text-xs">
                <SelectValue placeholder="Situação" />
              </SelectTrigger>
              <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-100">
                <SelectItem value="todas">Todas</SelectItem>
                <SelectItem value="em_aberto">Em Aberto</SelectItem>
                <SelectItem value="vencidas">Vencidas</SelectItem>
                <SelectItem value="pagas">Pagas</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <span className="text-xs text-zinc-400">
            Mostrando <strong>{cobrancasExibidas.length}</strong> de{' '}
            <strong>{grupo.cobrancas.length}</strong> cobranças
          </span>
        </div>

        {/* Tabela de Cobranças */}
        <div className="flex-1 overflow-y-auto p-4">
          {cobrancasExibidas.length === 0 ? (
            <div className="py-12 text-center text-zinc-500 text-sm">
              Nenhuma cobrança encontrada com os filtros selecionados.
            </div>
          ) : (
            <div className="rounded-lg border border-zinc-800 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-950 text-zinc-400 uppercase tracking-wider text-[11px] border-b border-zinc-800">
                  <tr>
                    <th className="p-3">Vencimento</th>
                    <th className="p-3">Aluno Beneficiário</th>
                    <th className="p-3">Descrição / Parcela</th>
                    <th className="p-3 text-right">Valor</th>
                    <th className="p-3 text-right">Saldo</th>
                    <th className="p-3 text-center">Situação</th>
                    <th className="p-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 bg-zinc-900/40">
                  {cobrancasExibidas.map((item) => {
                    const c = item.conta
                    const statusPago = c.status === 'recebido'
                    const statusVencido = item.isVencida

                    return (
                      <tr key={c.id} className="hover:bg-zinc-800/40 transition-colors">
                        <td className="p-3 font-mono text-zinc-200 whitespace-nowrap">
                          {formatarDataBr(c.data_vencimento)}
                          {statusVencido && (
                            <span className="block text-[10px] text-rose-400 font-sans font-medium">
                              {item.diasAtraso} dia(s) em atraso
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <span className="font-semibold text-zinc-100 block">
                            {item.beneficiarioRotulo}
                          </span>
                          <span className="text-[11px] text-zinc-500 block">
                            {item.cursoNome || 'Curso'}
                          </span>
                        </td>
                        <td className="p-3 max-w-[260px]">
                          <span className="text-zinc-200 block truncate" title={c.descricao}>
                            {c.descricao}
                          </span>
                          {c.identificador_titulo && (
                            <span className="text-[10px] font-mono text-amber-400/90 block">
                              Título: {c.identificador_titulo}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono text-zinc-200 whitespace-nowrap">
                          {formatarMoeda(Number(c.valor || 0))}
                        </td>
                        <td className="p-3 text-right font-mono font-bold whitespace-nowrap">
                          {statusPago ? (
                            <span className="text-emerald-400">R$ 0,00</span>
                          ) : (
                            <span className={statusVencido ? 'text-rose-400' : 'text-amber-400'}>
                              {formatarMoeda(item.saldoEfetivo)}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center whitespace-nowrap">
                          {statusPago ? (
                            <Badge className="bg-emerald-500/10 text-emerald-300 border-emerald-500/30">
                              Pago
                            </Badge>
                          ) : statusVencido ? (
                            <Badge className="bg-rose-500/10 text-rose-300 border-rose-500/30">
                              Vencido
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-500/10 text-amber-300 border-amber-500/30">
                              A Vencer
                            </Badge>
                          )}
                        </td>
                        <td className="p-3 text-right whitespace-nowrap">
                          {!statusPago && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => onAbrirCobrancaWhatsApp(c, todasContasDoResponsavel)}
                              className="h-7 text-xs text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
                            >
                              Cobrar
                            </Button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="p-4 border-t border-zinc-800 bg-zinc-950 flex items-center justify-between text-xs text-zinc-400">
          <span>
            Identificador do responsável: <strong className="text-zinc-200">{grupo.chave}</strong>
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-zinc-400 hover:text-zinc-100"
          >
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
