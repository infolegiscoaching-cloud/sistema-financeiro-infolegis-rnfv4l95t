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
      <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col bg-[#151821] border-[#222736] text-slate-100 p-0 overflow-hidden shadow-2xl">
        {/* Cabeçalho do modal */}
        <div className="p-4 sm:p-5 border-b border-[#222736] bg-[#11131B]">
          <DialogHeader className="space-y-2 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  Títulos em Atraso do Devedor
                </span>
                <Badge
                  variant="outline"
                  className={cn(
                    'text-[10px] font-semibold bg-[#151821] border-[#222736]',
                    isPJ
                      ? 'text-sky-400 border-sky-500/30'
                      : 'text-emerald-400 border-emerald-500/30',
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
                    className="h-8 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold flex items-center gap-1.5 shadow-xs"
                  >
                    <span>Abrir na Tela de Devedores</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </div>

            <div>
              <DialogTitle className="text-xl sm:text-2xl font-black text-slate-100">
                {devedor.nome}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400 mt-0.5">
                Relação analítica dos títulos vencidos deste devedor, ordenados pelos mais antigos
                primeiro, com cálculo de dias de atraso e baixas parciais respeitadas.
              </DialogDescription>
            </div>

            {/* Metadados do devedor */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 pt-1">
              {devedor.documento && (
                <span className="font-mono bg-[#0B0C11] px-2 py-0.5 rounded border border-[#222736] text-slate-200">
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
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-4 bg-[#0B0C11] border-b border-[#222736] text-xs">
          <div className="p-2.5 bg-[#151821] rounded-xl border border-[#222736]">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Total Inadimplente
            </span>
            <span className="text-base font-black text-rose-400 font-mono tabular-nums">
              {formatarMoeda(devedor.valorVencido)}
            </span>
          </div>

          <div className="p-2.5 bg-[#151821] rounded-xl border border-[#222736]">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Títulos Vencidos
            </span>
            <span className="text-base font-black text-slate-100 font-mono tabular-nums">
              {devedor.quantidadeTitulosVencidos}{' '}
              {devedor.quantidadeTitulosVencidos === 1 ? 'título' : 'títulos'}
            </span>
          </div>

          <div className="p-2.5 bg-[#151821] rounded-xl border border-[#222736]">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Maior Atraso
            </span>
            <span className="text-base font-black text-amber-300 font-mono tabular-nums">
              {devedor.maiorDiasAtraso} dias
            </span>
          </div>

          <div className="p-2.5 bg-[#151821] rounded-xl border border-[#222736]">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Peso no Total Inadimplente
            </span>
            <span className="text-base font-black text-[#D4AF37] font-mono tabular-nums">
              {devedor.pesoPercentual}% do caixa
            </span>
          </div>
        </div>

        {/* Barra de busca interna dos títulos */}
        <div className="px-4 py-2.5 bg-[#151821] border-b border-[#222736] flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-slate-400" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar título por descrição, setor, curso..."
              className="h-8 pl-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <span className="text-xs text-slate-400 font-medium">
            Exibindo <strong className="text-slate-200">{titulosFiltrados.length}</strong> de{' '}
            <strong className="text-slate-200">{devedor.titulosVencidos.length}</strong> títulos
          </span>
        </div>

        {/* Tabela de títulos do devedor */}
        <div className="flex-1 overflow-y-auto bg-[#0B0C11]">
          <table className="w-full text-xs">
            <thead className="bg-[#11131B] text-slate-400 font-semibold border-b border-[#222736] sticky top-0 z-10">
              <tr>
                <th className="py-2.5 px-3.5 text-left">Título / Descrição</th>
                <th className="py-2.5 px-3 text-left">Setor / Curso</th>
                <th className="py-2.5 px-3 text-center">Vencimento</th>
                <th className="py-2.5 px-3 text-center">Dias em Atraso</th>
                <th className="py-2.5 px-3 text-right">Valor Original</th>
                <th className="py-2.5 px-3.5 text-right">Saldo Pendente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222736]">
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
                    <tr key={titulo.id} className="hover:bg-[#151821] transition-colors">
                      {/* Descrição */}
                      <td className="py-3 px-3.5">
                        <span className="font-semibold text-slate-200 block">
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
                            <span className="text-[10px] text-slate-400 truncate max-w-[140px]">
                              {titulo.curso}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Vencimento */}
                      <td className="py-3 px-3 text-center whitespace-nowrap text-slate-300 font-medium">
                        {formatarData(titulo.dataVencimento)}
                      </td>

                      {/* Dias em atraso */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <Badge className="bg-rose-500/15 text-rose-400 border border-rose-500/30 font-bold text-[10px]">
                          {titulo.diasAtraso} {titulo.diasAtraso === 1 ? 'dia' : 'dias'}
                        </Badge>
                      </td>

                      {/* Valor original */}
                      <td className="py-3 px-3 text-right whitespace-nowrap text-slate-400 font-mono tabular-nums">
                        {formatarMoeda(titulo.valorOriginal)}
                      </td>

                      {/* Saldo pendente */}
                      <td className="py-3 px-3.5 text-right whitespace-nowrap font-mono tabular-nums">
                        <span className="font-black text-rose-400 block">
                          {formatarMoeda(titulo.valorPendente)}
                        </span>
                        {temBaixaParcial && (
                          <span className="text-[9px] text-amber-300 font-semibold bg-amber-500/10 border border-amber-500/20 px-1 py-0.5 rounded">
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
        <div className="p-3 bg-[#11131B] border-t border-[#222736] flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Título mais antigo em atraso desde:{' '}
              <strong className="text-slate-200">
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
              className="h-8 text-xs text-slate-300 bg-[#0B0C11] border-[#222736] hover:bg-[#151821]"
            >
              Fechar
            </Button>
            <Link to={linkParaDevedores} onClick={() => onOpenChange(false)}>
              <Button
                size="sm"
                className="h-8 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold"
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
