import { useState, useMemo } from 'react'
import {
  Users,
  ShieldCheck,
  UserCheck,
  History,
  ArrowRightLeft,
  CheckCircle2,
  Calendar,
  Phone,
  Mail,
  MapPin,
  IdCard,
  Loader2,
  FileText,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import { formatarMensagemErroPt } from '@/lib/pocketbase/errors'
import type { Aluno, ItemHistoricoCondicao } from '@/types/financeiro'
import { formatarData, formatarDataHora, rotuloCondicao } from '@/types/financeiro'
import {
  condicaoAtualMatricula,
  alterarCondicaoMatricula,
  alunoPassouSerContratante,
} from '@/services/alunos'

interface DetalheMatriculaModalProps {
  aluno: Aluno | null
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  onMatriculaAtualizada: (alunoAtualizado: Aluno) => Promise<void> | void
  onAbrirDocumentos?: (aluno: Aluno) => void
  onEditar?: (aluno: Aluno) => void
}

export function DetalheMatriculaModal({
  aluno,
  aberto,
  onOpenChange,
  onMatriculaAtualizada,
  onAbrirDocumentos,
  onEditar,
}: DetalheMatriculaModalProps) {
  const { toast } = useToast()
  const { user } = useAuth()

  // Estados de confirmação das ações
  const [confirmarAlterarAberto, setConfirmarAlterarAberto] = useState(false)
  const [confirmarAlunoContratanteAberto, setConfirmarAlunoContratanteAberto] = useState(false)
  const [executandoAcao, setExecutandoAcao] = useState(false)

  // Análise da condição atual da matrícula usando condicaoAtualMatricula
  const condicaoChave = useMemo<'menor_dependente' | 'maior_independente' | null>(() => {
    if (!aluno) return null
    return condicaoAtualMatricula(aluno)
  }, [aluno])

  const historico: ItemHistoricoCondicao[] = useMemo(() => {
    if (!aluno?.historico_condicao || !Array.isArray(aluno.historico_condicao)) {
      return []
    }
    return aluno.historico_condicao
  }, [aluno])

  if (!aluno || !condicaoChave) return null

  const isMenorDependente = condicaoChave === 'menor_dependente'
  const temResponsavelCadastrado = Boolean(aluno.nome_responsavel && aluno.nome_responsavel.trim())

  // Derivação dos dados de Contratante e Beneficiário conforme a regra:
  // Se menor_dependente (toggle marcado E nome do responsável preenchido):
  // Contratante = Responsável Legal / Financeiro
  // Beneficiário = Aluno
  // Caso contrário:
  // Contratante = O próprio Aluno
  // Beneficiário = O próprio Aluno
  const nomeContratante = isMenorDependente
    ? (aluno.nome_responsavel || '').trim() || aluno.nome
    : aluno.nome
  const papelContratante = isMenorDependente ? 'Responsável Financeiro' : 'O próprio Aluno'
  const cpfContratante = isMenorDependente ? aluno.cpf_responsavel : aluno.cpf
  const telefoneContratante = isMenorDependente
    ? aluno.telefone_responsavel || aluno.whatsapp_responsavel
    : aluno.telefone
  const emailContratante = isMenorDependente ? aluno.email_responsavel : aluno.email
  const enderecoContratante = isMenorDependente ? aluno.endereco_responsavel : aluno.endereco

  const nomeBeneficiario = aluno.nome
  const cpfBeneficiario = aluno.cpf

  const usuarioNome = user?.name || user?.email || 'Usuário do Sistema'

  // Ação 1: Alterar Condição (maior/independente <-> menor/dependente)
  const handleAlterarCondicao = async () => {
    setExecutandoAcao(true)
    try {
      const novaCondicao: 'menor_dependente' | 'maior_independente' = isMenorDependente
        ? 'maior_independente'
        : 'menor_dependente'

      const alunoAtualizado = await alterarCondicaoMatricula(aluno.id, novaCondicao, usuarioNome)

      toast({
        title: 'Condição alterada com sucesso!',
        description: `Matrícula alterada para: ${rotuloCondicao(novaCondicao)}.`,
      })

      setConfirmarAlterarAberto(false)
      await onMatriculaAtualizada(alunoAtualizado)
    } catch (err: unknown) {
      console.error('Erro ao alterar condição da matrícula:', err)
      const msg = formatarMensagemErroPt(err, 'alterar a condição da matrícula')
      toast({
        title: 'Não foi possível alterar a condição',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setExecutandoAcao(false)
    }
  }

  // Ação 2: Aluno passou a ser o contratante (maioridade/independência)
  const handleAlunoPassouSerContratante = async () => {
    setExecutandoAcao(true)
    try {
      const alunoAtualizado = await alunoPassouSerContratante(aluno.id, usuarioNome)

      toast({
        title: 'Aluno agora é o contratante!',
        description: `${aluno.nome} assumiu como Contratante. Dados do responsável foram preservados no histórico.`,
      })

      setConfirmarAlunoContratanteAberto(false)
      await onMatriculaAtualizada(alunoAtualizado)
    } catch (err: unknown) {
      console.error('Erro ao registrar aluno como contratante:', err)
      const msg = formatarMensagemErroPt(err, 'atualizar contratante')
      toast({
        title: 'Erro ao registrar alteração',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setExecutandoAcao(false)
    }
  }

  return (
    <>
      <Dialog open={aberto} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl bg-[#151821] border-[#222736] text-slate-100 max-h-[92vh] overflow-y-auto shadow-2xl p-0">
          {/* Header com Tema Escuro e Dourado */}
          <DialogHeader className="p-5 border-b border-[#222736] bg-[#0B0C11]/80 sticky top-0 z-10 backdrop-blur-md">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-slate-100 flex items-center gap-2 flex-wrap">
                    <span>Detalhes da Matrícula</span>
                    <Badge
                      className={
                        isMenorDependente
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px]'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px]'
                      }
                    >
                      {rotuloCondicao(condicaoChave)}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="text-[10px] border-[#222736] text-slate-400"
                    >
                      {aluno.status === 'matriculado' ? 'Matriculado' : 'Pendente'}
                    </Badge>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-400 mt-0.5">
                    Aluno: <strong className="text-slate-200">{aluno.nome}</strong> &bull; Turma:{' '}
                    <span className="text-[#D4AF37] font-medium">
                      {aluno.expand?.turma?.nome || 'Turma não identificada'}
                    </span>
                  </DialogDescription>
                </div>
              </div>

              {/* Botões de Ação Rápida */}
              <div className="flex items-center gap-2">
                {onAbrirDocumentos && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onAbrirDocumentos(aluno)}
                    className="h-8 text-xs border-[#222736] bg-[#0B0C11] text-sky-400 hover:bg-sky-400/10 hover:text-sky-300 font-semibold"
                  >
                    <FileText className="h-3.5 w-3.5 mr-1 text-sky-400" />
                    Documentos
                  </Button>
                )}
                {onEditar && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false)
                      onEditar(aluno)
                    }}
                    className="h-8 text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
                  >
                    Editar Cadastro
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>

          <div className="p-5 space-y-5 text-xs">
            {/* Bloco 1: Contratante atual / Beneficiário */}
            <div className="p-4 rounded-xl bg-[#0B0C11] border border-[#222736] space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#222736] pb-2.5 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center">
                    <Users className="h-3.5 w-3.5" />
                  </div>
                  <h3 className="font-bold text-slate-100 text-sm tracking-wide">
                    Contratante atual / Beneficiário
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">Papel em contratos e boletos:</span>
                  <Badge className="bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 text-[10px] font-semibold">
                    {nomeContratante} ({papelContratante})
                  </Badge>
                </div>
              </div>

              {/* Grid 2 Colunas: CONTRATANTE vs BENEFICIÁRIO */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Coluna Contratante */}
                <div className="p-3.5 rounded-lg bg-[#151821] border border-[#D4AF37]/30 space-y-2 relative overflow-hidden">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Contratante Financeiro (Assinante)
                    </span>
                    <Badge className="bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 text-[9px]">
                      {papelContratante}
                    </Badge>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-100">{nomeContratante}</div>
                    {cpfContratante ? (
                      <div className="text-[11px] text-slate-300 font-mono flex items-center gap-1 mt-0.5">
                        <IdCard className="h-3 w-3 text-slate-400" />
                        CPF: {cpfContratante}
                      </div>
                    ) : (
                      <div className="text-[11px] text-amber-400/80 italic mt-0.5">
                        CPF do contratante não informado
                      </div>
                    )}
                  </div>
                  <div className="pt-1.5 border-t border-[#222736]/70 text-[11px] text-slate-400 space-y-1">
                    {telefoneContratante && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="h-3 w-3 text-slate-400" />
                        <span>{telefoneContratante}</span>
                      </div>
                    )}
                    {emailContratante && (
                      <div className="flex items-center gap-1.5 truncate">
                        <Mail className="h-3 w-3 text-slate-400" />
                        <span className="truncate">{emailContratante}</span>
                      </div>
                    )}
                    {enderecoContratante && (
                      <div className="flex items-start gap-1.5 text-[10px] text-slate-400">
                        <MapPin className="h-3 w-3 text-slate-400 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{enderecoContratante}</span>
                      </div>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 italic pt-1">
                    É o titular emitente em contratos, boletos e contas a receber.
                  </div>
                </div>

                {/* Coluna Beneficiário */}
                <div className="p-3.5 rounded-lg bg-[#151821] border border-sky-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5" />
                      Beneficiário (Aluno Matriculado)
                    </span>
                    <Badge className="bg-sky-500/10 text-sky-300 border border-sky-500/20 text-[9px]">
                      Aluno
                    </Badge>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-100">{nomeBeneficiario}</div>
                    {cpfBeneficiario ? (
                      <div className="text-[11px] text-slate-300 font-mono flex items-center gap-1 mt-0.5">
                        <IdCard className="h-3 w-3 text-slate-400" />
                        CPF: {cpfBeneficiario}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 italic mt-0.5">
                        CPF do aluno não informado
                      </div>
                    )}
                  </div>
                  <div className="pt-1.5 border-t border-[#222736]/70 text-[11px] text-slate-400 space-y-1">
                    {aluno.data_nascimento && (
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3 w-3 text-slate-400" />
                        <span>Nasc.: {formatarData(aluno.data_nascimento)}</span>
                      </div>
                    )}
                    {aluno.telefone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="h-3 w-3 text-slate-400" />
                        <span>{aluno.telefone}</span>
                      </div>
                    )}
                    {aluno.email && (
                      <div className="flex items-center gap-1.5 truncate">
                        <Mail className="h-3 w-3 text-slate-400" />
                        <span className="truncate">{aluno.email}</span>
                      </div>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 italic pt-1">
                    Pessoa física que assiste às aulas e consta como aluno nos certificados.
                  </div>
                </div>
              </div>

              {/* Barra de Ações de Condição */}
              <div className="p-3 rounded-lg bg-[#151821]/80 border border-[#222736] flex items-center justify-between gap-3 flex-wrap">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <ArrowRightLeft className="h-3.5 w-3.5 text-[#D4AF37]" />
                    Gerenciar Condição da Matrícula
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {isMenorDependente ? (
                      temResponsavelCadastrado ? (
                        <>
                          Responsável cadastrado: <strong>{aluno.nome_responsavel}</strong>. Você
                          pode alternar a condição ou registrar que o aluno assumiu a titularidade.
                        </>
                      ) : (
                        <span className="text-amber-300">
                          Marcado como dependente mas sem nome de responsável. O aluno atua como
                          contratante até preencher os dados.
                        </span>
                      )
                    ) : (
                      <>
                        O próprio aluno é o contratante. Para vincular um responsável financeiro,
                        edite o cadastro preenchendo os dados do responsável.
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Botão: Alterar Condição */}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (!isMenorDependente && !temResponsavelCadastrado) {
                        toast({
                          title: 'Responsável não preenchido',
                          description:
                            'Para mudar para Menor/Dependente, edite o cadastro e informe o nome e dados do responsável financeiro.',
                          variant: 'destructive',
                        })
                        return
                      }
                      setConfirmarAlterarAberto(true)
                    }}
                    className="h-8 text-xs border-[#D4AF37]/40 bg-[#0B0C11] text-[#D4AF37] hover:bg-[#D4AF37]/10 font-semibold gap-1.5"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    Alterar condição
                  </Button>

                  {/* Botão: Aluno passou a ser o contratante (visível apenas quando for menor/dependente) */}
                  {isMenorDependente && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setConfirmarAlunoContratanteAberto(true)}
                      className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shadow-sm"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Aluno passou a ser o contratante
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Bloco 2: Tabela do Histórico de Mudanças de Condição */}
            <div className="p-4 rounded-xl bg-[#0B0C11] border border-[#222736] space-y-3 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#222736] pb-2">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded bg-sky-500/15 text-sky-400 flex items-center justify-center">
                    <History className="h-3.5 w-3.5" />
                  </div>
                  <h3 className="font-bold text-slate-100 text-sm tracking-wide">
                    Histórico de Mudanças de Condição
                  </h3>
                </div>
                <Badge variant="outline" className="text-[10px] border-[#222736] text-slate-400">
                  {historico.length}{' '}
                  {historico.length === 1 ? 'registro gravado' : 'registros gravados'}
                </Badge>
              </div>

              {historico.length === 0 ? (
                <div className="py-6 px-4 text-center text-slate-400 bg-[#151821] rounded-lg border border-[#222736]/70">
                  <p className="text-xs">Nenhuma alteração de condição registrada até o momento.</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Quando houver troca de titularidade ou transição para maioridade, cada evento
                    será registrado com data, usuário e contratante anterior.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#222736]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#222736] bg-[#151821] text-slate-400 font-semibold text-[11px]">
                        <th className="py-2.5 px-3 whitespace-nowrap">Data / Hora</th>
                        <th className="py-2.5 px-3">De &rarr; Para</th>
                        <th className="py-2.5 px-3">Contratante Anterior</th>
                        <th className="py-2.5 px-3">Novo Contratante</th>
                        <th className="py-2.5 px-3">Motivo</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">Usuário</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222736] bg-[#0B0C11]">
                      {historico.map((item, idx) => (
                        <tr key={idx} className="hover:bg-[#151821]/60 transition-colors">
                          <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-slate-300">
                            {formatarDataHora(item.data)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant="outline"
                                className="text-[10px] border-slate-700 text-slate-400"
                              >
                                {rotuloCondicao(item.de)}
                              </Badge>
                              <span className="text-[#D4AF37] font-bold">&rarr;</span>
                              <Badge className="bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 text-[10px] font-semibold">
                                {rotuloCondicao(item.para)}
                              </Badge>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            {item.contratante_anterior_nome ? (
                              <div className="text-slate-200 font-medium">
                                <div>{item.contratante_anterior_nome}</div>
                                {item.contratante_anterior_cpf && (
                                  <div className="text-[10px] text-slate-400 font-mono">
                                    CPF: {item.contratante_anterior_cpf}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-500 italic">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            {item.contratante_novo_nome ? (
                              <div className="text-emerald-300 font-medium">
                                <div>{item.contratante_novo_nome}</div>
                                {item.contratante_novo_cpf && (
                                  <div className="text-[10px] text-slate-400 font-mono">
                                    CPF: {item.contratante_novo_cpf}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-500 italic">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            {item.motivo || <span className="text-slate-500 italic">—</span>}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-slate-400 font-mono text-[11px]">
                            {item.usuario || 'Sistema'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="p-4 border-t border-[#222736] bg-[#0B0C11]/80 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="text-xs border-[#222736] bg-[#151821] text-slate-300 hover:bg-[#1a1f2e]"
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação 1: Alterar Condição */}
      <AlertDialog
        open={confirmarAlterarAberto}
        onOpenChange={(open) => !open && setConfirmarAlterarAberto(false)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl sm:max-w-md">
          <AlertDialogHeader>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center">
                <ArrowRightLeft className="h-4 w-4" />
              </div>
              <AlertDialogTitle className="text-base font-bold text-slate-100">
                Confirmar alteração de condição?
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-400 space-y-2 pt-1">
              <div>
                Aluno: <strong className="text-slate-200">{aluno.nome}</strong>
              </div>
              <div className="p-2.5 rounded bg-[#0B0C11] border border-[#222736] text-slate-300">
                Condição atual:{' '}
                <strong className="text-amber-300">{rotuloCondicao(condicaoChave)}</strong> &rarr;
                Nova condição:{' '}
                <strong className="text-emerald-400">
                  {rotuloCondicao(isMenorDependente ? 'maior_independente' : 'menor_dependente')}
                </strong>
              </div>
              <p className="text-[11px] text-slate-400">
                A nova condição passará a vigorar para a geração de novos contratos, fichas e
                boletos. O histórico registrará a data e o usuário responsável.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel
              disabled={executandoAcao}
              className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={executandoAcao}
              onClick={(e) => {
                e.preventDefault()
                handleAlterarCondicao()
              }}
              className="bg-[#D4AF37] hover:bg-[#C29D2F] text-slate-950 font-bold text-xs"
            >
              {executandoAcao ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Alterando...
                </>
              ) : (
                'Confirmar Alteração'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmação 2: Aluno passou a ser o contratante */}
      <AlertDialog
        open={confirmarAlunoContratanteAberto}
        onOpenChange={(open) => !open && setConfirmarAlunoContratanteAberto(false)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl sm:max-w-md">
          <AlertDialogHeader>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <AlertDialogTitle className="text-base font-bold text-slate-100">
                Aluno passou a ser o contratante?
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-400 space-y-2 pt-1">
              <p>
                O aluno <strong className="text-slate-200">{aluno.nome}</strong> assumirá
                oficialmente a posição de <strong>Contratante Financeiro</strong> da matrícula.
              </p>
              <div className="p-2.5 rounded bg-[#0B0C11] border border-[#222736] text-[11px] text-slate-300 space-y-1">
                <div>
                  Contratante anterior:{' '}
                  <strong className="text-amber-300">
                    {aluno.nome_responsavel || 'Responsável cadastrado'}
                  </strong>{' '}
                  (será preservado no histórico)
                </div>
                <div>
                  Novo contratante:{' '}
                  <strong className="text-emerald-400">{aluno.nome} (o próprio aluno)</strong>
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                Os dados cadastrais do responsável não serão apagados do sistema, ficando
                disponíveis no histórico e para eventuais consultas.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel
              disabled={executandoAcao}
              className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={executandoAcao}
              onClick={(e) => {
                e.preventDefault()
                handleAlunoPassouSerContratante()
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs"
            >
              {executandoAcao ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Atualizando...
                </>
              ) : (
                'Confirmar e Assumir Titularidade'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
