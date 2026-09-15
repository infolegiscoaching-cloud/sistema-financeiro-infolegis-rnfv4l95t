import { useState, useEffect, useMemo } from 'react'
import {
  FileClock,
  RotateCcw,
  Search,
  Filter,
  Loader2,
  User,
  Shield,
  Layers,
  Calendar,
  Info,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { auditService } from '@/services/audit'
import type { AuditLogItem } from '@/types/usuarios'
import { formatarDataHora } from '@/types/financeiro'
import { useToast } from '@/hooks/use-toast'

export function AuditoriaTab() {
  const { toast } = useToast()
  const [logs, setLogs] = useState<AuditLogItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [areaFiltro, setAreaFiltro] = useState<string>('todas')

  const carregarLogs = async () => {
    setLoading(true)
    try {
      const records = await auditService.listar(150)
      setLogs(records)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao carregar auditoria',
        description: error?.message || 'Falha ao buscar registros de auditoria.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    carregarLogs()
  }, [])

  // Lista de áreas únicas presentes nos logs para o filtro
  const areasDisponiveis = useMemo(() => {
    const set = new Set<string>()
    logs.forEach((l) => {
      if (l.area) set.add(l.area)
    })
    return Array.from(set).sort()
  }, [logs])

  // Filtros combinados
  const logsFiltrados = useMemo(() => {
    return logs.filter((item) => {
      if (areaFiltro !== 'todas' && item.area !== areaFiltro) return false
      const termo = busca.toLowerCase().trim()
      if (!termo) return true
      return (
        item.usuario_nome?.toLowerCase().includes(termo) ||
        item.usuario_email?.toLowerCase().includes(termo) ||
        item.acao?.toLowerCase().includes(termo) ||
        item.area?.toLowerCase().includes(termo) ||
        item.detalhe?.toLowerCase().includes(termo)
      )
    })
  }, [logs, busca, areaFiltro])

  const getCorAcao = (acao: string) => {
    const a = acao.toLowerCase()
    if (a.includes('exclusão') || a.includes('excluir') || a.includes('remover')) {
      return 'bg-rose-50 text-rose-700 border-rose-200'
    }
    if (
      a.includes('cadastro') ||
      a.includes('criar') ||
      a.includes('novo') ||
      a.includes('matrícula')
    ) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    }
    if (
      a.includes('edição') ||
      a.includes('editar') ||
      a.includes('alterar') ||
      a.includes('atualizar')
    ) {
      return 'bg-amber-50 text-amber-700 border-amber-200'
    }
    if (a.includes('login') || a.includes('logout') || a.includes('senha')) {
      return 'bg-blue-50 text-[#0F4C81] border-blue-200'
    }
    return 'bg-slate-50 text-slate-700 border-slate-200'
  }

  return (
    <div className="space-y-6">
      {/* Barra de Filtros */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-[#E5E9F0]">
        <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por usuário, ação, área ou detalhes..."
              className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0]"
            />
          </div>

          <div className="w-full sm:w-56">
            <Select value={areaFiltro} onValueChange={setAreaFiltro}>
              <SelectTrigger className="text-xs bg-slate-50/50 border-[#E5E9F0]">
                <SelectValue placeholder="Filtrar por Área" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as áreas</SelectItem>
                {areasDisponiveis.map((area) => (
                  <SelectItem key={area} value={area}>
                    {area}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={carregarLogs}
          disabled={loading}
          className="text-xs h-9 text-slate-600 border-[#E5E9F0] shrink-0"
        >
          <RotateCcw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar Histórico
        </Button>
      </div>

      {/* Informativo de Auditoria */}
      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 flex items-start gap-3">
        <Info className="h-4 w-4 text-[#0F4C81] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-semibold text-slate-800">Rastreabilidade e Conformidade Corporativa</p>
          <p className="text-[11.5px] text-slate-500 leading-relaxed">
            Todas as ações de login, cadastro, edição, exclusão e redefinição de senhas ficam
            registradas com o nome do usuário responsável, a data e a hora exata da operação.
            Registros de auditoria são imutáveis e não podem ser excluídos.
          </p>
        </div>
      </div>

      {/* Lista / Tabela Cronológica */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs overflow-hidden">
        <CardHeader className="pb-3 border-b border-slate-100">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-bold text-[#1F3864] flex items-center gap-2">
                <FileClock className="h-4 w-4 text-[#0F4C81]" />
                Histórico de Ações Registradas ({logsFiltrados.length})
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Visualização cronológica decrescente dos eventos realizados no sistema
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="flex flex-col items-center justify-center p-12">
              <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
              <p className="text-xs text-slate-500">Carregando trilha de auditoria...</p>
            </div>
          ) : logsFiltrados.length === 0 ? (
            <div className="p-8 text-center">
              <FileClock className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600">Nenhum registro encontrado</p>
              <p className="text-xs text-slate-400 mt-1">
                Ações realizadas no sistema começarão a aparecer aqui automaticamente.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">Data e Hora</th>
                    <th className="py-3 px-4">Usuário Responsável</th>
                    <th className="py-3 px-4">Ação</th>
                    <th className="py-3 px-4">Área</th>
                    <th className="py-3 px-4">Detalhes da Operação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logsFiltrados.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="h-3 w-3 text-slate-400 shrink-0" />
                          {formatarDataHora(item.created)}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="h-6 w-6 rounded-full bg-[#1F3864]/10 text-[#1F3864] flex items-center justify-center text-[10px] font-bold shrink-0">
                            {item.usuario_nome ? item.usuario_nome.charAt(0).toUpperCase() : 'U'}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-800 leading-tight">
                              {item.usuario_nome || 'Usuário'}
                            </p>
                            <p className="text-[10px] text-slate-400 font-mono">
                              {item.usuario_email || '—'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-semibold ${getCorAcao(item.acao)}`}
                        >
                          {item.acao}
                        </Badge>
                      </td>

                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                          <Layers className="h-3 w-3 text-slate-400" />
                          {item.area}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-slate-700 max-w-md">
                        <p className="line-clamp-2 leading-relaxed text-[11.5px]">
                          {item.detalhe || '—'}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
