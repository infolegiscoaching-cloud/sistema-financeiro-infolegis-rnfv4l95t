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
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import type { Setor } from '@/types/financeiro'
import { SETORES } from '@/types/financeiro'

const ORDEM_SETORES: Setor[] = [
  'contabil',
  'marketing',
  'cursos_treinamentos',
  'certificado_digital',
]

export function SetoresSubdivisoesTab() {
  const { toast } = useToast()
  const {
    setores,
    loadingSetores,
    adicionarSubdivisao,
    renomearSubdivisao,
    removerSubdivisao,
    restaurarPadraoSetores,
  } = useConfiguracoes()

  // Estados de adição por setor
  const [novoInputPorSetor, setNovoInputPorSetor] = useState<Record<string, string>>({})
  const [salvandoPorSetor, setSalvandoPorSetor] = useState<Record<string, boolean>>({})

  // Estados de edição inline de subdivisão
  // Ex: { 'contabil::Honorários': 'Honorários Mensais' }
  const [editandoChave, setEditandoChave] = useState<string | null>(null)
  const [valorEdicao, setValorEdicao] = useState('')

  // Ações de confirmação de exclusão
  const [subdivisaoParaExcluir, setSubdivisaoParaExcluir] = useState<{
    setor: Setor
    nome: string
  } | null>(null)

  // Restaurar padrão de um setor
  const [restaurandoSetor, setRestaurandoSetor] = useState<string | null>(null)

  const handleIniciarEdicao = (setor: Setor, sub: string) => {
    setEditandoChave(`${setor}::${sub}`)
    setValorEdicao(sub)
  }

  const handleCancelarEdicao = () => {
    setEditandoChave(null)
    setValorEdicao('')
  }

  const handleSalvarEdicao = async (setor: Setor, nomeAntigo: string) => {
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
      const error = err as { message?: string }
      toast({
        title: 'Erro ao renomear',
        description: error?.message || 'Falha ao atualizar subdivisão.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoPorSetor((prev) => ({ ...prev, [setor]: false }))
    }
  }

  const handleAdicionar = async (setor: Setor) => {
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
      const error = err as { message?: string }
      toast({
        title: 'Erro ao cadastrar',
        description: error?.message || 'Não foi possível cadastrar a subdivisão.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoPorSetor((prev) => ({ ...prev, [setor]: false }))
    }
  }

  const handleConfirmarExclusao = async () => {
    if (!subdivisaoParaExcluir) return
    const { setor, nome } = subdivisaoParaExcluir
    setSalvandoPorSetor((prev) => ({ ...prev, [setor]: true }))
    try {
      await removerSubdivisao(setor, nome)
      toast({
        title: 'Subdivisão removida',
        description: `"${nome}" foi removida da lista deste setor. Lançamentos históricos continuarão exibindo esse nome normalmente.`,
      })
      setSubdivisaoParaExcluir(null)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao remover',
        description: error?.message || 'Falha ao remover subdivisão.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoPorSetor((prev) => ({ ...prev, [setor]: false }))
    }
  }

  const handleRestaurarPadrao = async (setor: Setor) => {
    setRestaurandoSetor(setor)
    try {
      await restaurarPadraoSetores(setor)
      toast({
        title: 'Padrão restaurado!',
        description: `As subdivisões originais do setor ${setores[setor]?.nome || setor} foram restabelecidas.`,
      })
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao restaurar',
        description: error?.message || 'Não foi possível restaurar os padrões.',
        variant: 'destructive',
      })
    } finally {
      setRestaurandoSetor(null)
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
      {/* Banner Explicativo */}
      <div className="bg-gradient-to-r from-[#0F4C81]/10 via-sky-50 to-white border border-[#0F4C81]/20 rounded-xl p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#0F4C81] text-white flex items-center justify-center shrink-0 shadow-xs">
              <FolderTree className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-[#1F3864]">
                  Gerenciamento de Setores e Subdivisões
                </h3>
                <Badge className="bg-[#0F4C81] text-white text-[10px] font-semibold">
                  Personalização Dinâmica
                </Badge>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                Adicione, renomeie e organize livremente os subsetores e origens de cada área de
                negócio. As opções cadastradas aqui alimentam imediatamente os formulários de{' '}
                <strong>Contas a Receber</strong>, <strong>Contas a Pagar</strong> e a configuração
                de parceiros da <strong>Prestação de Contas</strong>.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
            <Badge
              variant="outline"
              className="text-[11px] bg-emerald-50 text-emerald-800 border-emerald-300 gap-1.5 py-1 px-2.5"
            >
              <Sparkles className="h-3 w-3 text-emerald-600" />
              Persistido no banco de dados
            </Badge>
          </div>
        </div>
      </div>

      {/* Grid de Setores (2 colunas em telas médias/grandes) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {ORDEM_SETORES.map((setorKey) => {
          const info = setores[setorKey] || SETORES[setorKey]
          const subdivisoes = info?.subdivisoes || []
          const salvandoEste = Boolean(salvandoPorSetor[setorKey])
          const restaurandoEste = restaurandoSetor === setorKey
          const novoTexto = novoInputPorSetor[setorKey] || ''

          return (
            <Card
              key={setorKey}
              className="border-[#E5E9F0] bg-white shadow-xs flex flex-col overflow-hidden"
            >
              {/* Top border colorido conforme o setor */}
              <div className="h-1.5 w-full" style={{ backgroundColor: info?.cor || '#0F4C81' }} />

              <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: info?.cor || '#0F4C81' }}
                    />
                    <CardTitle className="text-base font-bold text-[#1F3864]">
                      {info?.nome || setorKey}
                    </CardTitle>
                    <Badge
                      variant="outline"
                      className="text-[10px] font-semibold text-slate-600 bg-slate-50 border-slate-200"
                    >
                      {subdivisoes.length} subdivisões
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-slate-500 mt-1">
                    {setorKey === 'contabil' &&
                      'Serviços de contabilidade, consultorias e rotinas societárias'}
                    {setorKey === 'marketing' &&
                      'Serviços de publicidade, campanhas e gestão de tráfego'}
                    {setorKey === 'cursos_treinamentos' &&
                      'Cursos profissionalizantes, treinamentos in company e palestras'}
                    {setorKey === 'certificado_digital' &&
                      'Emissão e validação de certificados digitais e-CPF e e-CNPJ'}
                  </CardDescription>
                </div>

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
                  Padrão
                </Button>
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
                                      setSubdivisaoParaExcluir({ setor: setorKey, nome: sub })
                                    }
                                    disabled={salvandoEste}
                                    className="h-7 w-7 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                    title="Remover subdivisão"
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
                          handleAdicionar(setorKey)
                        }
                      }}
                      className="h-9 text-xs bg-white border-[#E5E9F0]"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleAdicionar(setorKey)}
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

      {/* Modal / Diálogo de Confirmação de Exclusão */}
      {subdivisaoParaExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-xl max-w-md w-full p-5 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-center gap-2.5 text-rose-600">
              <div className="h-9 w-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Remover Subdivisão</h4>
                <p className="text-xs text-slate-500">
                  Setor: {setores[subdivisaoParaExcluir.setor]?.nome || subdivisaoParaExcluir.setor}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Tem certeza de que deseja remover a subdivisão{' '}
              <strong className="text-slate-800">&quot;{subdivisaoParaExcluir.nome}&quot;</strong>{' '}
              da lista?
            </p>

            <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-[11px] text-amber-900 space-y-1">
              <p className="font-semibold flex items-center gap-1 text-amber-800">
                <AlertCircle className="h-3.5 w-3.5 text-amber-700" />
                Segurança dos registros existentes:
              </p>
              <p>
                Contas a Receber e a Pagar já cadastradas com esta subdivisão continuarão exibindo o
                nome original normalmente e não serão corrompidas nem apagadas.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSubdivisaoParaExcluir(null)}
                className="text-xs h-8"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleConfirmarExclusao}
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
