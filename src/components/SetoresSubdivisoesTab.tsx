import { useState } from 'react'
import {
  Layers,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  Check,
  X,
  AlertCircle,
  Loader2,
  FolderTree,
  Sparkles,
  ShieldAlert,
  Edit3,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import type { Setor } from '@/types/financeiro'
import { SETORES } from '@/types/financeiro'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { formatarMensagemErroPt } from '@/lib/pocketbase/errors'

export function SetoresSubdivisoesTab() {
  const { toast } = useToast()
  const {
    setores,
    setoresLista,
    loadingSetores,
    criarSetor,
    renomearSetor,
    removerSetor,
    adicionarSubdivisao,
    renomearSubdivisao,
    removerSubdivisao,
    restaurarPadraoSetores,
    verificarImpactoRemocao,
  } = useConfiguracoes()

  // Estados de adição de nova subdivisão por setor
  const [novoInputPorSetor, setNovoInputPorSetor] = useState<Record<string, string>>({})
  const [salvandoPorSetor, setSalvandoPorSetor] = useState<Record<string, boolean>>({})

  // Estados de edição inline de subdivisão
  const [editandoChave, setEditandoChave] = useState<string | null>(null)
  const [valorEdicao, setValorEdicao] = useState('')

  // Ações de confirmação de exclusão de subdivisão
  const [subdivisaoParaExcluir, setSubdivisaoParaExcluir] = useState<{
    setor: string
    nome: string
  } | null>(null)

  // Restaurar padrão de um setor
  const [restaurandoSetor, setRestaurandoSetor] = useState<string | null>(null)

  // Modal Novo Setor
  const [modalNovoSetorAberto, setModalNovoSetorAberto] = useState(false)
  const [novoSetorNome, setNovoSetorNome] = useState('')
  const [novoSetorSubsTexto, setNovoSetorSubsTexto] = useState('')
  const [salvandoNovoSetor, setSalvandoNovoSetor] = useState(false)
  const [confirmarDescarteNovoSetor, setConfirmarDescarteNovoSetor] = useState(false)

  // Modal Renomear Setor
  const [modalRenomearSetor, setModalRenomearSetor] = useState<{
    setorKey: string
    nomeAtual: string
  } | null>(null)
  const [novoNomeSetorInput, setNovoNomeSetorInput] = useState('')
  const [salvandoRenomeacaoSetor, setSalvandoRenomeacaoSetor] = useState(false)
  const [confirmarDescarteRenomear, setConfirmarDescarteRenomear] = useState(false)

  // Modal Excluir/Inativar Setor com Verificação de Impacto
  const [modalRemoverSetor, setModalRemoverSetor] = useState<{
    setorKey: string
    nome: string
    ehFixo: boolean
  } | null>(null)
  const [carregandoImpacto, setCarregandoImpacto] = useState(false)
  const [impactoSetor, setImpactoSetor] = useState<{
    contasReceber: number
    contasPagar: number
    devedores: number
    classificacoes: number
    podeExcluirDireto: boolean
  } | null>(null)
  const [confirmouImpactoCheckbox, setConfirmouImpactoCheckbox] = useState(false)
  const [salvandoRemocaoSetor, setSalvandoRemocaoSetor] = useState(false)

  // --- SUBDIVISÕES INLINE ---
  const handleIniciarEdicao = (setor: string, sub: string) => {
    setEditandoChave(`${setor}::${sub}`)
    setValorEdicao(sub)
  }

  const handleCancelarEdicao = () => {
    setEditandoChave(null)
    setValorEdicao('')
  }

  const handleSalvarEdicao = async (setor: string, nomeAntigo: string) => {
    const limpo = valorEdicao.trim()
    if (!limpo) {
      toast({
        title: 'Nome obrigatório',
        description: 'O nome da subdivisão não pode ficar vazio.',
        variant: 'destructive',
      })
      return
    }

    if (limpo.toLowerCase() === nomeAntigo.toLowerCase()) {
      handleCancelarEdicao()
      return
    }

    setSalvandoPorSetor((prev) => ({ ...prev, [setor]: true }))
    try {
      await renomearSubdivisao(setor, nomeAntigo, limpo)
      toast({
        title: 'Subdivisão renomeada!',
        description: `"${nomeAntigo}" foi alterada para "${limpo}".`,
      })
      handleCancelarEdicao()
    } catch (err: unknown) {
      const mensagemAmigavel = formatarMensagemErroPt(err, 'atualizar subdivisão')
      toast({
        title: 'Erro ao renomear subdivisão',
        description: mensagemAmigavel,
        variant: 'destructive',
      })
    } finally {
      setSalvandoPorSetor((prev) => ({ ...prev, [setor]: false }))
    }
  }

  const handleAdicionarSub = async (setor: string) => {
    const texto = (novoInputPorSetor[setor] || '').trim()
    if (!texto) {
      toast({
        title: 'Nome obrigatório',
        description: 'Digite o nome da nova subdivisão.',
        variant: 'destructive',
      })
      return
    }

    setSalvandoPorSetor((prev) => ({ ...prev, [setor]: true }))
    try {
      await adicionarSubdivisao(setor, texto)
      setNovoInputPorSetor((prev) => ({ ...prev, [setor]: '' }))
      toast({
        title: 'Subdivisão cadastrada!',
        description: `"${texto}" foi adicionada com sucesso ao setor.`,
      })
    } catch (err: unknown) {
      const mensagemAmigavel = formatarMensagemErroPt(err, 'cadastrar subdivisão')
      toast({
        title: 'Erro ao cadastrar subdivisão',
        description: mensagemAmigavel,
        variant: 'destructive',
      })
    } finally {
      setSalvandoPorSetor((prev) => ({ ...prev, [setor]: false }))
    }
  }

  const handleTentarRemoverSub = (setorKey: string, subNome: string, totalSubdivisoes: number) => {
    if (totalSubdivisoes <= 1) {
      toast({
        title: 'Operação não permitida',
        description:
          'O setor precisa ter pelo menos uma subdivisão. Cadastre outra antes de remover esta.',
        variant: 'destructive',
      })
      return
    }
    setSubdivisaoParaExcluir({ setor: setorKey, nome: subNome })
  }

  const handleConfirmarExclusaoSub = async () => {
    if (!subdivisaoParaExcluir) return
    const { setor, nome } = subdivisaoParaExcluir
    const totalSubsAtuais = setores[setor]?.subdivisoes?.length ?? 1

    if (totalSubsAtuais <= 1) {
      toast({
        title: 'Operação não permitida',
        description:
          'O setor precisa ter pelo menos uma subdivisão. Cadastre outra antes de remover esta.',
        variant: 'destructive',
      })
      setSubdivisaoParaExcluir(null)
      return
    }

    setSalvandoPorSetor((prev) => ({ ...prev, [setor]: true }))
    try {
      await removerSubdivisao(setor, nome)
      toast({
        title: 'Subdivisão removida',
        description: `"${nome}" foi removida da lista deste setor. Lançamentos históricos continuarão exibindo esse nome normalmente.`,
      })
      setSubdivisaoParaExcluir(null)
    } catch (err: unknown) {
      const mensagemAmigavel = formatarMensagemErroPt(err, 'remover subdivisão')
      toast({
        title: 'Erro ao remover subdivisão',
        description: mensagemAmigavel,
        variant: 'destructive',
      })
    } finally {
      setSalvandoPorSetor((prev) => ({ ...prev, [setor]: false }))
    }
  }

  const handleRestaurarPadrao = async (setor: string) => {
    setRestaurandoSetor(setor)
    try {
      await restaurarPadraoSetores(setor)
      toast({
        title: 'Padrão restaurado!',
        description: `As subdivisões originais do setor ${setores[setor]?.nome || setor} foram restabelecidas.`,
      })
    } catch (err: unknown) {
      const mensagemAmigavel = formatarMensagemErroPt(err, 'restaurar padrões')
      toast({
        title: 'Erro ao restaurar padrões',
        description: mensagemAmigavel,
        variant: 'destructive',
      })
    } finally {
      setRestaurandoSetor(null)
    }
  }

  // --- GERENCIAMENTO DO SETOR (CRIAR, RENOMEAR, REMOVER) ---
  const handleAbrirNovoSetor = () => {
    setNovoSetorNome('')
    setNovoSetorSubsTexto('')
    setModalNovoSetorAberto(true)
  }

  const handleCriarSetor = async (e: React.FormEvent) => {
    e.preventDefault()
    const nomeLimpo = novoSetorNome.trim()
    if (!nomeLimpo) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome do novo setor.',
        variant: 'destructive',
      })
      return
    }

    const subdivisoes = novoSetorSubsTexto
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)

    setSalvandoNovoSetor(true)
    try {
      await criarSetor({
        nome: nomeLimpo,
        subdivisoes: subdivisoes.length > 0 ? subdivisoes : [nomeLimpo],
      })
      toast({
        title: 'Setor criado com sucesso!',
        description: `O setor "${nomeLimpo}" foi adicionado e já está disponível em todo o sistema.`,
      })
      setModalNovoSetorAberto(false)
      setNovoSetorNome('')
      setNovoSetorSubsTexto('')
    } catch (err: unknown) {
      const mensagemAmigavel = formatarMensagemErroPt(err, 'criar novo setor')
      toast({
        title: 'Erro ao criar setor',
        description: mensagemAmigavel,
        variant: 'destructive',
      })
    } finally {
      setSalvandoNovoSetor(false)
    }
  }

  const handleAbrirRenomearSetor = (setorKey: string, nomeAtual: string) => {
    setModalRenomearSetor({ setorKey, nomeAtual })
    setNovoNomeSetorInput(nomeAtual)
  }

  const handleSalvarRenomearSetor = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!modalRenomearSetor) return

    const nomeLimpo = novoNomeSetorInput.trim()
    if (!nomeLimpo) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe a nova nomenclatura do setor.',
        variant: 'destructive',
      })
      return
    }

    setSalvandoRenomeacaoSetor(true)
    try {
      await renomearSetor(modalRenomearSetor.setorKey, nomeLimpo)
      toast({
        title: 'Nomenclatura do setor atualizada!',
        description: `Setor renomeado para "${nomeLimpo}". O novo nome é refletido em tempo real em todas as telas.`,
      })
      setModalRenomearSetor(null)
    } catch (err: unknown) {
      const mensagemAmigavel = formatarMensagemErroPt(err, 'renomear o setor')
      toast({
        title: 'Erro ao renomear setor',
        description: mensagemAmigavel,
        variant: 'destructive',
      })
    } finally {
      setSalvandoRenomeacaoSetor(false)
    }
  }

  const handleAbrirRemoverSetor = async (setorKey: string, nome: string) => {
    const ehFixo = Boolean((SETORES as Record<string, unknown>)[setorKey])
    setModalRemoverSetor({ setorKey, nome, ehFixo })
    setConfirmouImpactoCheckbox(false)
    setImpactoSetor(null)
    setCarregandoImpacto(true)

    try {
      const impacto = await verificarImpactoRemocao(setorKey)
      setImpactoSetor(impacto)
    } catch (err) {
      console.warn('Erro ao verificar impacto de remoção do setor:', err)
      setImpactoSetor({
        contasReceber: 0,
        contasPagar: 0,
        devedores: 0,
        classificacoes: 0,
        podeExcluirDireto: true,
      })
    } finally {
      setCarregandoImpacto(false)
    }
  }

  const handleConfirmarRemocaoSetor = async () => {
    if (!modalRemoverSetor) return
    const { setorKey, nome } = modalRemoverSetor

    const totalVinculados =
      (impactoSetor?.contasReceber || 0) +
      (impactoSetor?.contasPagar || 0) +
      (impactoSetor?.devedores || 0)

    if (totalVinculados > 0 && !confirmouImpactoCheckbox) {
      toast({
        title: 'Confirmação necessária',
        description: 'Marque a caixa confirmando ciência dos registros vinculados.',
        variant: 'destructive',
      })
      return
    }

    setSalvandoRemocaoSetor(true)
    try {
      await removerSetor(setorKey)
      toast({
        title: 'Setor removido',
        description: `O setor "${nome}" foi removido das opções ativas. Lançamentos históricos continuarão exibindo o rótulo original.`,
      })
      setModalRemoverSetor(null)
    } catch (err: unknown) {
      const mensagemAmigavel = formatarMensagemErroPt(err, 'remover o setor')
      toast({
        title: 'Erro ao remover setor',
        description: mensagemAmigavel,
        variant: 'destructive',
      })
    } finally {
      setSalvandoRemocaoSetor(false)
    }
  }

  if (loadingSetores) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[300px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Carregando setores e subdivisões...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Banner Explicativo com Ação de Criar Novo Setor */}
      <div className="bg-[#151821] border border-[#222736] rounded-xl p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#0F4C81] text-white flex items-center justify-center shrink-0 shadow-xs">
              <FolderTree className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-100">
                  Gerenciamento de Setores e Subdivisões
                </h3>
                <Badge className="bg-[#0F4C81] text-white text-[10px] font-semibold">
                  Personalização Dinâmica
                </Badge>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
                Crie novos setores, altere as <strong>nomenclaturas</strong> de áreas existentes
                (inclusive Contábil, Marketing, Cursos e Certificado Digital) e organize as
                subdivisões de cada um. As alterações refletem imediatamente em formulários,
                filtros, relatórios e apurações.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
            <Button
              type="button"
              onClick={handleAbrirNovoSetor}
              className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-semibold h-9 px-3 gap-1.5 shadow-xs"
            >
              <Plus className="h-4 w-4" />
              Novo Setor
            </Button>
            <Badge
              variant="outline"
              className="text-[11px] bg-emerald-500/15 text-emerald-300 border-emerald-500/30 gap-1.5 py-1 px-2.5 hidden sm:inline-flex"
            >
              <Sparkles className="h-3 w-3 text-emerald-400" />
              {setoresLista.length} setores ativos
            </Badge>
          </div>
        </div>
      </div>

      {/* Grid de Setores Dinâmicos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {setoresLista.map((info) => {
          const setorKey = info.id
          const subdivisoes = info?.subdivisoes || []
          const salvandoEste = Boolean(salvandoPorSetor[setorKey])
          const restaurandoEste = restaurandoSetor === setorKey
          const novoTexto = novoInputPorSetor[setorKey] || ''
          const ehFixo = Boolean((SETORES as Record<string, unknown>)[setorKey])

          return (
            <Card
              key={setorKey}
              className="border-[#E5E9F0] bg-white shadow-xs flex flex-col overflow-hidden"
            >
              {/* Top border colorido conforme o setor */}
              <div className="h-1.5 w-full" style={{ backgroundColor: info?.cor || '#0F4C81' }} />

              <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: info?.cor || '#0F4C81' }}
                    />
                    <CardTitle className="text-base font-bold text-[#1F3864] truncate">
                      {info?.nome || setorKey}
                    </CardTitle>
                    {ehFixo && (
                      <Badge
                        variant="outline"
                        className="text-[9px] font-semibold text-sky-300 bg-sky-400/10 border-sky-400/30"
                        title="Setor nativo da empresa (pode ter nomenclatura alterada)"
                      >
                        Nativo
                      </Badge>
                    )}
                    <Badge
                      variant="outline"
                      className="text-[10px] font-semibold text-slate-600 bg-slate-50 border-slate-200"
                    >
                      {subdivisoes.length} subdivisões
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-slate-500 mt-1 truncate">
                    {setorKey === 'contabil' &&
                      'Serviços de contabilidade, consultorias e rotinas societárias'}
                    {setorKey === 'marketing' &&
                      'Serviços de publicidade, campanhas e gestão de tráfego'}
                    {setorKey === 'cursos_treinamentos' &&
                      'Cursos profissionalizantes, treinamentos in company e palestras'}
                    {setorKey === 'certificado_digital' &&
                      'Emissão e validação de certificados digitais e-CPF e e-CNPJ'}
                    {!ehFixo && `Identificador interno: ${setorKey}`}
                  </CardDescription>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {/* Renomear Setor (Nomenclatura) */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleAbrirRenomearSetor(setorKey, info.nome)}
                    className="text-xs text-slate-600 hover:text-[#0F4C81] hover:bg-blue-50 h-8 px-2 gap-1"
                    title="Alterar nomenclatura deste setor"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-slate-500" />
                    <span className="hidden sm:inline">Renomear</span>
                  </Button>

                  {/* Restaurar Padrão (se for nativo) */}
                  {ehFixo && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRestaurarPadrao(setorKey)}
                      disabled={restaurandoEste || salvandoEste}
                      className="text-[11px] text-slate-500 hover:text-slate-800 hover:bg-slate-100 h-8 px-2"
                      title="Restaurar subdivisões padrão deste setor"
                    >
                      {restaurandoEste ? (
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                      ) : (
                        <RotateCcw className="h-3 w-3 mr-1 text-slate-400" />
                      )}
                      <span className="hidden sm:inline">Padrão</span>
                    </Button>
                  )}

                  {/* Remover / Inativar Setor */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleAbrirRemoverSetor(setorKey, info.nome)}
                    className="h-8 w-8 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title={ehFixo ? 'Inativar este setor' : 'Remover este setor'}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="pt-4 flex-1 flex flex-col justify-between space-y-4">
                {/* Lista de Subdivisões */}
                <div className="space-y-2 flex-1">
                  {subdivisoes.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                      Nenhuma subdivisão cadastrada para este setor.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden bg-slate-50/40">
                      {subdivisoes.map((sub, idx) => {
                        const chave = `${setorKey}::${sub}`
                        const estaEditando = editandoChave === chave

                        return (
                          <div
                            key={`${sub}-${idx}`}
                            className="p-2.5 flex items-center justify-between gap-2 hover:bg-white transition-colors group"
                          >
                            {estaEditando ? (
                              <div className="flex items-center gap-1.5 flex-1 animate-fade-in">
                                <Input
                                  value={valorEdicao}
                                  onChange={(e) => setValorEdicao(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault()
                                      handleSalvarEdicao(setorKey, sub)
                                    } else if (e.key === 'Escape') {
                                      handleCancelarEdicao()
                                    }
                                  }}
                                  autoFocus
                                  className="h-8 text-xs bg-white border-blue-300 focus:border-[#0F4C81]"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => handleSalvarEdicao(setorKey, sub)}
                                  disabled={salvandoEste}
                                  className="h-8 w-8 p-0 bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                                  title="Confirmar alteração"
                                >
                                  {salvandoEste ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Check className="h-3.5 w-3.5" />
                                  )}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={handleCancelarEdicao}
                                  disabled={salvandoEste}
                                  className="h-8 w-8 p-0 text-slate-400 hover:text-slate-700 shrink-0"
                                  title="Cancelar"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span className="text-slate-400 font-mono text-[11px] w-5 text-right select-none">
                                    {idx + 1}.
                                  </span>
                                  <span className="text-xs font-semibold text-slate-800 truncate">
                                    {sub}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleIniciarEdicao(setorKey, sub)}
                                    disabled={salvandoEste}
                                    className="h-7 w-7 p-0 text-slate-500 hover:text-[#0F4C81] hover:bg-blue-50"
                                    title="Renomear esta subdivisão"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      handleTentarRemoverSub(setorKey, sub, subdivisoes.length)
                                    }
                                    disabled={salvandoEste}
                                    className="h-7 w-7 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                    title={
                                      subdivisoes.length <= 1
                                        ? 'O setor precisa ter pelo menos uma subdivisão'
                                        : 'Remover subdivisão'
                                    }
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {subdivisoes.length === 1 && (
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-amber-50/80 border border-amber-200/70 text-[11px] text-amber-800">
                      <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                      <span>
                        Última subdivisão ativa. Para removê-la, cadastre uma nova subdivisão antes.
                      </span>
                    </div>
                  )}
                </div>

                {/* Input para Adicionar Nova Subdivisão */}
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <div className="flex gap-2">
                    <Input
                      placeholder={
                        setorKey === 'contabil'
                          ? 'Ex.: Abertura de Empresa, Alteração Cadastral...'
                          : `Nova subdivisão para ${info?.nome}...`
                      }
                      value={novoTexto}
                      onChange={(e) =>
                        setNovoInputPorSetor((prev) => ({
                          ...prev,
                          [setorKey]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAdicionarSub(setorKey)
                        }
                      }}
                      className="h-9 text-xs bg-white border-[#E5E9F0]"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleAdicionarSub(setorKey)}
                      disabled={!novoTexto.trim() || salvandoEste}
                      className="h-9 px-3 text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white shrink-0 font-semibold gap-1"
                    >
                      {salvandoEste ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          Adicionar
                        </>
                      )}
                    </Button>
                  </div>
                  <p className="text-[10.5px] text-slate-400">
                    Pressione Enter ou clique em Adicionar para salvar no banco de dados.
                  </p>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Confirmação de descarte: Novo Setor */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteNovoSetor}
        onConfirm={() => {
          setConfirmarDescarteNovoSetor(false)
          setNovoSetorNome('')
          setNovoSetorSubsTexto('')
          setModalNovoSetorAberto(false)
        }}
        onCancel={() => setConfirmarDescarteNovoSetor(false)}
      />

      {/* Modal / Diálogo: Criar Novo Setor */}
      <Dialog
        open={modalNovoSetorAberto}
        onOpenChange={(aberto) => {
          if (!aberto && (novoSetorNome.trim() || novoSetorSubsTexto.trim())) {
            setConfirmarDescarteNovoSetor(true)
            return
          }
          setModalNovoSetorAberto(aberto)
        }}
      >
        <DialogContent
          preventClose={Boolean(novoSetorNome.trim() || novoSetorSubsTexto.trim())}
          onCloseAttempt={() => setConfirmarDescarteNovoSetor(true)}
          className="max-w-md bg-white border-slate-200"
        >
          <form onSubmit={handleCriarSetor}>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81]">
                  <FolderTree className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-slate-800">
                    Cadastrar Novo Setor
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500">
                    Adicione um setor de negócio com suas subdivisões iniciais.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              <div className="space-y-1.5">
                <Label htmlFor="nomeSetor" className="text-xs font-semibold text-slate-700">
                  Nome do Setor <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="nomeSetor"
                  placeholder="Ex.: Advocacia, Consultoria Tributária, Projetos..."
                  value={novoSetorNome}
                  onChange={(e) => setNovoSetorNome(e.target.value)}
                  autoFocus
                  required
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="subdivisoesTexto" className="text-xs font-semibold text-slate-700">
                  Subdivisões Iniciais (opcional)
                </Label>
                <textarea
                  id="subdivisoesTexto"
                  rows={3}
                  placeholder="Digite subdivisões separadas por vírgula ou por linha (ex: Contratos, Pareceres, Perícias)"
                  value={novoSetorSubsTexto}
                  onChange={(e) => setNovoSetorSubsTexto(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-md border border-[#E5E9F0] focus:border-[#0F4C81] focus:outline-none"
                />
                <p className="text-[11px] text-slate-400">
                  Caso deixe em branco, criaremos uma subdivisão com o próprio nome do setor.
                </p>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (novoSetorNome.trim() || novoSetorSubsTexto.trim()) {
                    setConfirmarDescarteNovoSetor(true)
                  } else {
                    setModalNovoSetorAberto(false)
                  }
                }}
                className="text-xs h-8"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={salvandoNovoSetor || !novoSetorNome.trim()}
                className="text-xs h-8 bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold"
              >
                {salvandoNovoSetor ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Salvando...
                  </>
                ) : (
                  'Criar Setor'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de descarte: Renomear Setor */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteRenomear}
        onConfirm={() => {
          setConfirmarDescarteRenomear(false)
          setModalRenomearSetor(null)
          setNovoNomeSetorInput('')
        }}
        onCancel={() => setConfirmarDescarteRenomear(false)}
      />

      {/* Modal / Diálogo: Renomear Setor (Nomenclatura) */}
      <Dialog
        open={Boolean(modalRenomearSetor)}
        onOpenChange={(aberto) => {
          if (!aberto) {
            const alterado =
              novoNomeSetorInput.trim() !== '' &&
              novoNomeSetorInput.trim() !== (modalRenomearSetor?.nomeAtual || '')
            if (alterado) {
              setConfirmarDescarteRenomear(true)
              return
            }
            setModalRenomearSetor(null)
          }
        }}
      >
        <DialogContent
          preventClose={Boolean(
            novoNomeSetorInput.trim() !== '' &&
            novoNomeSetorInput.trim() !== (modalRenomearSetor?.nomeAtual || ''),
          )}
          onCloseAttempt={() => setConfirmarDescarteRenomear(true)}
          className="max-w-md bg-white border-slate-200"
        >
          <form onSubmit={handleSalvarRenomearSetor}>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-sky-50 text-[#0F4C81]">
                  <Edit3 className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-slate-800">
                    Alterar Nomenclatura do Setor
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500">
                    O novo nome será exibido em todos os formulários, relatórios e filtros.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-slate-600">
                <span className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
                  Nomenclatura Atual:
                </span>
                <p className="font-semibold text-slate-800 text-sm">
                  {modalRenomearSetor?.nomeAtual}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="novoNomeSetor" className="text-xs font-semibold text-slate-700">
                  Nova Nomenclatura <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="novoNomeSetor"
                  value={novoNomeSetorInput}
                  onChange={(e) => setNovoNomeSetorInput(e.target.value)}
                  autoFocus
                  required
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const alterado =
                    novoNomeSetorInput.trim() !== '' &&
                    novoNomeSetorInput.trim() !== (modalRenomearSetor?.nomeAtual || '')
                  if (alterado) {
                    setConfirmarDescarteRenomear(true)
                  } else {
                    setModalRenomearSetor(null)
                  }
                }}
                className="text-xs h-8"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={salvandoRenomeacaoSetor || !novoNomeSetorInput.trim()}
                className="text-xs h-8 bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold"
              >
                {salvandoRenomeacaoSetor ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Salvando...
                  </>
                ) : (
                  'Salvar Nomenclatura'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal / Diálogo: Remover / Inativar Setor com Análise de Impacto */}
      <Dialog
        open={Boolean(modalRemoverSetor)}
        onOpenChange={(aberto) => !aberto && setModalRemoverSetor(null)}
      >
        <DialogContent className="max-w-md bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <DialogHeader>
            <div className="flex items-center gap-2.5 text-rose-500">
              <div className="h-9 w-9 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-100">
                  {modalRemoverSetor?.ehFixo ? 'Inativar Setor Nativo' : 'Remover Setor'}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-400">
                  Setor: <strong className="text-slate-200">{modalRemoverSetor?.nome}</strong>
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-3.5 py-2 text-xs">
            {carregandoImpacto ? (
              <div className="flex flex-col items-center justify-center py-6 text-slate-400 space-y-2">
                <Loader2 className="h-6 w-6 animate-spin text-[#D4AF37]" />
                <p>Verificando lançamentos vinculados no banco de dados...</p>
              </div>
            ) : (
              <>
                {/* Resumo do impacto */}
                {(() => {
                  const total =
                    (impactoSetor?.contasReceber || 0) +
                    (impactoSetor?.contasPagar || 0) +
                    (impactoSetor?.devedores || 0) +
                    (impactoSetor?.classificacoes || 0)

                  return (
                    <div
                      className={`p-3.5 rounded-lg border space-y-2 ${
                        total > 0
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>
                          {total > 0
                            ? `Impacto detectado: ${total} registro(s) vinculado(s)`
                            : 'Nenhum lançamento vinculado detectado'}
                        </span>
                      </div>

                      {total > 0 && (
                        <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                          <div className="bg-[#0B0C11] p-2 rounded border border-[#222736]">
                            <span className="text-slate-400 block">Contas a Receber:</span>
                            <strong className="text-slate-200 text-xs">
                              {impactoSetor?.contasReceber || 0}
                            </strong>
                          </div>
                          <div className="bg-[#0B0C11] p-2 rounded border border-[#222736]">
                            <span className="text-slate-400 block">Contas a Pagar:</span>
                            <strong className="text-slate-200 text-xs">
                              {impactoSetor?.contasPagar || 0}
                            </strong>
                          </div>
                          <div className="bg-[#0B0C11] p-2 rounded border border-[#222736]">
                            <span className="text-slate-400 block">Devedores / Cobranças:</span>
                            <strong className="text-slate-200 text-xs">
                              {impactoSetor?.devedores || 0}
                            </strong>
                          </div>
                          <div className="bg-[#0B0C11] p-2 rounded border border-[#222736]">
                            <span className="text-slate-400 block">Regras IA / Histórico:</span>
                            <strong className="text-slate-200 text-xs">
                              {impactoSetor?.classificacoes || 0}
                            </strong>
                          </div>
                        </div>
                      )}

                      <p className="text-[11px] leading-relaxed pt-1 text-slate-300">
                        {total > 0
                          ? 'Os lançamentos existentes NÃO serão apagados e continuarão exibindo o rótulo original. O setor deixará de aparecer em novas seleções e formulários.'
                          : 'Este setor não possui vínculos ativos e pode ser removido com segurança.'}
                      </p>
                    </div>
                  )
                })()}

                {/* Checkbox de confirmação explícita quando há impacto */}
                {Boolean(
                  (impactoSetor?.contasReceber || 0) +
                    (impactoSetor?.contasPagar || 0) +
                    (impactoSetor?.devedores || 0) >
                  0,
                ) && (
                  <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#222736] bg-[#0B0C11] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={confirmouImpactoCheckbox}
                      onChange={(e) => setConfirmouImpactoCheckbox(e.target.checked)}
                      className="mt-0.5 rounded border-[#222736] text-rose-500 focus:ring-rose-500"
                    />
                    <span className="text-[11px] text-slate-300 leading-tight">
                      Estou ciente de que este setor possui registros vinculados e confirmo que
                      desejo inativá-lo das opções futuras.
                    </span>
                  </label>
                )}
              </>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setModalRemoverSetor(null)}
              className="text-xs h-8 border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmarRemocaoSetor}
              disabled={
                salvandoRemocaoSetor ||
                carregandoImpacto ||
                Boolean(
                  (impactoSetor?.contasReceber || 0) +
                    (impactoSetor?.contasPagar || 0) +
                    (impactoSetor?.devedores || 0) >
                    0 && !confirmouImpactoCheckbox,
                )
              }
              className="text-xs h-8 bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              {salvandoRemocaoSetor ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  Removendo...
                </>
              ) : (
                'Confirmar Remoção'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal / Diálogo de Confirmação de Exclusão de Subdivisão */}
      {subdivisaoParaExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-fade-in">
          <div className="bg-[#151821] rounded-xl max-w-md w-full p-5 border border-[#222736] shadow-2xl space-y-4 text-slate-100">
            <div className="flex items-center gap-2.5 text-rose-500">
              <div className="h-9 w-9 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-100">Remover Subdivisão</h4>
                <p className="text-xs text-slate-400">
                  Setor: {setores[subdivisaoParaExcluir.setor]?.nome || subdivisaoParaExcluir.setor}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Tem certeza de que deseja remover a subdivisão{' '}
              <strong className="text-slate-100">&quot;{subdivisaoParaExcluir.nome}&quot;</strong>{' '}
              da lista?
            </p>

            <div className="p-3 bg-amber-500/10 rounded-lg border border-amber-500/30 text-[11px] text-amber-300 space-y-1">
              <p className="font-semibold flex items-center gap-1 text-amber-300">
                <AlertCircle className="h-3.5 w-3.5 text-amber-400" />
                Segurança dos registros existentes:
              </p>
              <p className="text-slate-300">
                Contas a Receber e a Pagar já cadastradas com esta subdivisão continuarão exibindo o
                nome original normalmente e não serão corrompidas nem apagadas.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#222736]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSubdivisaoParaExcluir(null)}
                className="text-xs h-8 border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleConfirmarExclusaoSub}
                className="text-xs h-8 bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                Sim, Remover
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
