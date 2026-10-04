import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  FileText,
  Calendar,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  DollarSign,
  User,
  Building,
  Phone,
  Mail,
  Search,
  CheckCircle2,
  Clock,
  Layers,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatarMoeda, formatarData } from '@/types/financeiro'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import type { DevedorRankingItem, ItemTituloVencido } from '@/utils/rankingInadimplencia'
import { cn } from '@/lib/utils'

export interface ModalTitulosDevedorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  devedor: DevedorRankingItem | null
}

export function ModalTitulosDevedor({ open, onOpenChange, devedor }: ModalTitulosDevedorProps) {
  const { obterNomeSetor, obterCorSetor } = useConfiguracoes()
  const [busca, setBusca] = useState('')

  if (!devedor) return null

  const isPJ =
    devedor.tipoCliente === 'pj' ||
    (devedor.documento && devedor.documento.replace(/\D/g, '').length > 11)

  const titulosFiltrados = (devedor.titulosVencidos || []).filter((t: ItemTituloVencido) => {
    if (!busca.trim()) return true
    const termo = busca.toLowerCase()
    const desc = (t.descricao || '').toLowerCase()
    const setor = (t.setor || '').toLowerCase()
    const curso = (t.curso || '').toLowerCase()
    const id = (t.identificadorTitulo || '').toLowerCase()
    return (
      desc.includes(termo) || setor.includes(termo) || curso.includes(termo) || id.includes(termo)
    )
  })

  // URL para a tela de devedores com foco neste cliente
  const linkParaDevedores = `/devedores?busca=${encodeURIComponent(devedor.nome)}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col bg-white border-[#E5E9F0] p-0 overflow-hidden shadow-2xl">
        {/* Cabeçalho do modal */}
        <div className="p-4 sm:p-5 border-b border-[#E5E9F0] bg-slate-50/80">
          <DialogHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-700 border border-amber-300/40">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  Títulos em Atraso do Devedor
                </span>
                <Badge
                  variant="outline"
                  className={cn(
                    'text-[10px] font-semibold',
                    isPJ
                      ? 'bg-[#0F4C81]/10 text-[#0F4C81] border-[#0F4C81]/30'
                      : 'bg-[#00A3A1]/10 text-[#00A3A1] border-[#00A3A1]/30',
                  )}
                >
                  {isPJ ? (
                    <>
                      <Building className="h-3 w-3 mr-1" />
                      Empresa (PJ)
                    </>
                  ) : (
                    <>
                      <User className="h-3 w-3 mr-1" />
                      Pessoa Física (PF)
                    </>
                  )}
                </Badge>
              </div>

              <div className="flex items-center gap-2">
                <Link to={linkParaDevedores} onClick={() => onOpenChange(false)}>
                  <Button
                    size="sm"
                    className="h-8 text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold flex items-center gap-1.5 shadow-xs"
                  >
                    <span>Abrir na Tela de Devedores</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </div>

            <div>
              <DialogTitle className="text-xl sm:text-2xl font-black text-[#1F3864]">
                {devedor.nome}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
                Relação analítica dos títulos vencidos deste devedor, ordenados pelos mais antigos
                primeiro, com cálculo de dias de atraso e baixas parciais respeitadas.
              </DialogDescription>
            </div>

            {/* Metadados do devedor */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1">
              {devedor.documento && (
                <span className="font-mono bg-white px-2 py-0.5 rounded border border-slate-200">
                  Doc: {devedor.documento}
                </span>
              )}
              {(devedor.whatsapp || devedor.telefone) && (
                <span className="flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  {devedor.whatsapp || devedor.telefone}
                </span>
              )}
              {devedor.email && (
                <span className="flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  {devedor.email}
                </span>
              )}
            </div>
          </DialogHeader>
        </div>

        {/* Resumo financeiro rápido */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-4 bg-slate-100/70 border-b border-slate-200 text-xs">
          <div className="p-2.5 bg-white rounded-lg border border-slate-200">
            <span className="text-[10px] font-bold text-slate-500 uppercase block">
              Total Inadimplente
            </span>
            <span className="text-base font-black text-rose-600">
              {formatarMoeda(devedor.valorVencido)}
            </span>
          </div>

          <div className="p-2.5 bg-white rounded-lg border border-slate-200">
            <span className="text-[10px] font-bold text-slate-500 uppercase block">
              Títulos Vencidos
            </span>
            <span className="text-base font-black text-slate-800">
              {devedor.quantidadeTitulosVencidos}{' '}
              {devedor.quantidadeTitulosVencidos === 1 ? 'título' : 'títulos'}
            </span>
          </div>

          <div className="p-2.5 bg-white rounded-lg border border-slate-200">
            <span className="text-[10px] font-bold text-slate-500 uppercase block">
              Maior Atraso
            </span>
            <span className="text-base font-black text-amber-700">
              {devedor.maiorDiasAtraso} dias
            </span>
          </div>

          <div className="p-2.5 bg-white rounded-lg border border-slate-200">
            <span className="text-[10px] font-bold text-slate-500 uppercase block">
              Peso no Total Inadimplente
            </span>
            <span className="text-base font-black text-[#0F4C81]">
              {devedor.pesoPercentual}% do caixa
            </span>
          </div>
        </div>

        {/* Barra de busca interna dos títulos */}
        <div className="px-4 py-2.5 bg-white border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-slate-400" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar título por descrição, setor, curso..."
              className="h-8 pl-8 text-xs bg-slate-50 border-slate-200"
            />
          </div>

          <span className="text-xs text-slate-500 font-medium">
            Exibindo <strong>{titulosFiltrados.length}</strong> de{' '}
            <strong>{devedor.titulosVencidos.length}</strong> títulos
          </span>
        </div>

        {/* Tabela de títulos do devedor */}
        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50/90 text-slate-500 font-semibold border-b border-slate-200 sticky top-0 z-10">
              <tr>
                <th className="py-2.5 px-3.5 text-left">Título / Descrição</th>
                <th className="py-2.5 px-3 text-left">Setor / Curso</th>
                <th className="py-2.5 px-3 text-center">Vencimento</th>
                <th className="py-2.5 px-3 text-center">Dias em Atraso</th>
                <th className="py-2.5 px-3 text-right">Valor Original</th>
                <th className="py-2.5 px-3.5 text-right">Saldo Pendente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {titulosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Nenhum título localizado com o filtro aplicado.
                  </td>
                </tr>
              ) : (
                titulosFiltrados.map((titulo: ItemTituloVencido) => {
                  const corSetor = obterCorSetor(titulo.setor)
                  const nomeSetor = obterNomeSetor(titulo.setor)
                  const temBaixaParcial =
                    titulo.valorOriginal > titulo.valorPendente && titulo.valorPendente > 0

                  return (
                    <tr key={titulo.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Descrição */}
                      <td className="py-3 px-3.5">
                        <span className="font-semibold text-slate-800 block">
                          {titulo.descricao}
                        </span>
                        {titulo.identificadorTitulo && (
                          <span className="text-[10px] text-slate-400 font-mono">
                            Doc: {titulo.identificadorTitulo}
                          </span>
                        )}
                      </td>

                      {/* Setor */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 items-start">
                          <span
                            className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold"
                            style={{
                              backgroundColor: corSetor.corBg,
                              color: corSetor.cor,
                            }}
                          >
                            {nomeSetor}
                          </span>
                          {titulo.curso && (
                            <span className="text-[10px] text-slate-500 truncate max-w-[140px]">
                              {titulo.curso}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Vencimento */}
                      <td className="py-3 px-3 text-center whitespace-nowrap text-slate-700 font-medium">
                        {formatarData(titulo.dataVencimento)}
                      </td>

                      {/* Dias em atraso */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <Badge className="bg-rose-100 text-rose-800 border-rose-300 font-bold text-[10px]">
                          {titulo.diasAtraso} {titulo.diasAtraso === 1 ? 'dia' : 'dias'}
                        </Badge>
                      </td>

                      {/* Valor original */}
                      <td className="py-3 px-3 text-right whitespace-nowrap text-slate-500">
                        {formatarMoeda(titulo.valorOriginal)}
                      </td>

                      {/* Saldo pendente */}
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <span className="font-black text-rose-600 block">
                          {formatarMoeda(titulo.valorPendente)}
                        </span>
                        {temBaixaParcial && (
                          <span className="text-[9px] text-amber-700 font-semibold bg-amber-50 px-1 py-0.5 rounded">
                            Baixa parcial aplicada
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Rodapé do modal */}
        <div className="p-3 bg-slate-50 border-t border-[#E5E9F0] flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Título mais antigo em atraso desde:{' '}
              <strong className="text-slate-700">
                {devedor.dataTituloMaisAntigo ? formatarData(devedor.dataTituloMaisAntigo) : '-'}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 text-xs text-slate-600"
            >
              Fechar
            </Button>
            <Link to={linkParaDevedores} onClick={() => onOpenChange(false)}>
              <Button
                size="sm"
                className="h-8 text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold"
              >
                Cobrar no Módulo de Devedores
                <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </Link>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
export default ModalTitulosDevedor
