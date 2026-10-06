import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { TELEFONE_PADRAO_ATENDIMENTO, TELEFONE_PADRAO_FINANCEIRO } from '@/services/configuracoes'
import {
  formatarTelefoneExibicao,
  formatarTelefoneWhatsAppLink,
  limparDigitosTelefone,
} from '@/hooks/useTelefones'
import {
  Phone,
  PhoneCall,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  ShieldAlert,
  Headphones,
  CircleDollarSign,
  Info,
} from 'lucide-react'

export function TelefonesTab() {
  const { isAdmin } = useAuth()
  const { emitente, rawConfig, salvarEmitente } = useConfiguracoes()
  const { toast } = useToast()

  const [telefoneAtendimento, setTelefoneAtendimento] = useState('')
  const [telefoneFinanceiro, setTelefoneFinanceiro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [alterado, setAlterado] = useState(false)

  // Formatação em tempo real ao digitar (8 dígitos ou 9 dígitos com DDD)
  const formatPhoneInput = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 11)
    if (raw.length === 11) {
      return raw.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3')
    }
    if (raw.length === 10) {
      return raw.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3')
    }
    if (raw.length > 6) {
      return raw.replace(/^(\d{2})(\d{4,5})(\d{0,4})$/, '($1) $2-$3')
    }
    if (raw.length > 2) {
      return raw.replace(/^(\d{2})(\d{0,5})$/, '($1) $2')
    }
    return raw
  }

  useEffect(() => {
    const aten =
      rawConfig?.telefone_atendimento || emitente.telefoneAtendimento || TELEFONE_PADRAO_ATENDIMENTO
    const fin =
      rawConfig?.telefone_financeiro || emitente.telefoneFinanceiro || TELEFONE_PADRAO_FINANCEIRO

    setTelefoneAtendimento(formatarTelefoneExibicao(aten))
    setTelefoneFinanceiro(formatarTelefoneExibicao(fin))
    setAlterado(false)
  }, [
    rawConfig?.telefone_atendimento,
    rawConfig?.telefone_financeiro,
    emitente.telefoneAtendimento,
    emitente.telefoneFinanceiro,
  ])

  const handleAtendimentoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTelefoneAtendimento(formatPhoneInput(e.target.value))
    setAlterado(true)
  }

  const handleFinanceiroChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTelefoneFinanceiro(formatPhoneInput(e.target.value))
    setAlterado(true)
  }

  const handleRestaurarPadrao = () => {
    setTelefoneAtendimento(formatarTelefoneExibicao(TELEFONE_PADRAO_ATENDIMENTO))
    setTelefoneFinanceiro(formatarTelefoneExibicao(TELEFONE_PADRAO_FINANCEIRO))
    setAlterado(true)
    toast({
      title: 'Números padrão carregados',
      description:
        'Atendimento: (67) 9855-4802 | Financeiro: (67) 99932-9516. Clique em "Salvar Alterações" para confirmar.',
    })
  }

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAdmin) {
      toast({
        title: 'Acesso restrito',
        description: 'Apenas administradores podem editar os telefones do sistema.',
        variant: 'destructive',
      })
      return
    }

    const atenLimpo = limparDigitosTelefone(telefoneAtendimento) || TELEFONE_PADRAO_ATENDIMENTO
    const finLimpo = limparDigitosTelefone(telefoneFinanceiro) || TELEFONE_PADRAO_FINANCEIRO

    setSalvando(true)
    try {
      await salvarEmitente({
        nome_fantasia: rawConfig?.nome_fantasia || emitente.nomeFantasia || 'INFOLEGIS',
        razao_social:
          rawConfig?.razao_social || emitente.razaoSocial || 'Cleiton da Silva Frutuoso',
        cnpj: rawConfig?.cnpj || emitente.cnpj || '22.587.394/0001-69',
        endereco: rawConfig?.endereco || emitente.endereco || '',
        cidade_uf: rawConfig?.cidade_uf || emitente.cidadeUf || 'Sidrolândia - MS',
        cep: rawConfig?.cep || emitente.cep || '79.170-000',
        email: rawConfig?.email || emitente.email || '',
        telefone_atendimento: atenLimpo,
        telefone_financeiro: finLimpo,
        telefone: finLimpo,
        telefone2: atenLimpo,
        valor_minimo_caixa: rawConfig?.valor_minimo_caixa ?? 0,
        nomenclaturas_boletos_cursos: rawConfig?.nomenclaturas_boletos_cursos,
      })

      setAlterado(false)
      toast({
        title: 'Telefones atualizados com sucesso!',
        description:
          'Os novos números já estão ativos e valem automaticamente em todo o sistema, mensagens e links.',
      })
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar telefones',
        description: error?.message || 'Falha ao atualizar dados no banco.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const atenDigits = limparDigitosTelefone(telefoneAtendimento) || TELEFONE_PADRAO_ATENDIMENTO
  const finDigits = limparDigitosTelefone(telefoneFinanceiro) || TELEFONE_PADRAO_FINANCEIRO

  const linkWaAten = `https://wa.me/${formatarTelefoneWhatsAppLink(atenDigits)}`
  const linkWaFin = `https://wa.me/${formatarTelefoneWhatsAppLink(finDigits)}`

  return (
    <div className="space-y-6">
      {/* Top Banner de Ações */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#1F3864]">Central de Telefones do Sistema</h3>
            <Badge className="bg-[#0F4C81]/10 text-[#0F4C81] border border-[#0F4C81]/20 text-[10px]">
              Fonte Única de Verdade
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Altere os números em um único local e eles serão atualizados automaticamente em todas as
            telas, relatórios, modais, rodapés e mensagens do sistema.
          </p>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRestaurarPadrao}
              disabled={salvando}
              className="text-xs border-[#E5E9F0] text-slate-600 hover:bg-slate-100 h-9"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5 text-slate-500" />
              Restaurar Padrão
            </Button>

            <Button
              type="button"
              onClick={handleSalvar}
              disabled={salvando}
              className="bg-[#0F4C81] hover:bg-[#0c3d68] active:bg-[#0a3255] text-white font-bold text-xs h-9 px-4 shadow-sm transition-all"
            >
              {salvando ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5 mr-1.5 text-amber-300" />
                  Salvar Alterações
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      {!isAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
          <span>
            Visualização somente para leitura. Apenas administradores do sistema podem cadastrar e
            editar os números oficiais.
          </span>
        </div>
      )}

      {alterado && isAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
          <span>
            Existem alterações não salvas nos telefones. Clique em{' '}
            <strong>Salvar Alterações</strong> para propagá-las em todo o sistema.
          </span>
        </div>
      )}

      {/* Grid: Formulário + Preview / Onde é usado */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Formulário (Col 7) */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="border-[#E5E9F0] bg-white shadow-xs">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-bold text-[#1F3864] flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#0F4C81]" />
                Números Oficiais por Finalidade
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                O sistema seleciona automaticamente o número de acordo com o contexto da operação.
              </CardDescription>
            </CardHeader>

            <CardContent className="pt-5">
              <form onSubmit={handleSalvar} className="space-y-5">
                {/* Campo 1: Atendimento e Vendas */}
                <div className="p-4 rounded-xl border border-sky-200 bg-sky-50/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center font-bold">
                        <Headphones className="h-4 w-4" />
                      </div>
                      <div>
                        <Label
                          htmlFor="tel-atendimento"
                          className="text-xs font-bold text-[#1F3864]"
                        >
                          Atendimento e Vendas
                        </Label>
                        <p className="text-[11px] text-slate-500">
                          Matrículas, contato com alunos, recepção e novos clientes
                        </p>
                      </div>
                    </div>
                    <Badge className="bg-sky-100 text-sky-800 border-sky-300 text-[10px]">
                      Padrão: 6798554802
                    </Badge>
                  </div>

                  <div className="space-y-1.5">
                    <Input
                      id="tel-atendimento"
                      value={telefoneAtendimento}
                      onChange={handleAtendimentoChange}
                      disabled={!isAdmin || salvando}
                      placeholder="(67) 9855-4802"
                      className="text-sm font-semibold font-mono bg-white border-sky-200"
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                      <span>Dígitos limpos: {atenDigits}</span>
                      <a
                        href={linkWaAten}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#0F4C81] hover:underline inline-flex items-center gap-1 font-medium"
                      >
                        Testar link WhatsApp <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </div>

                {/* Campo 2: Financeiro */}
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                        <CircleDollarSign className="h-4 w-4" />
                      </div>
                      <div>
                        <Label
                          htmlFor="tel-financeiro"
                          className="text-xs font-bold text-[#1F3864]"
                        >
                          Setor Financeiro e Cobrança
                        </Label>
                        <p className="text-[11px] text-slate-500">
                          Régua de cobrança, acordos, termos, notificações, boletos e recibos
                        </p>
                      </div>
                    </div>
                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px]">
                      Padrão: 67999329516
                    </Badge>
                  </div>

                  <div className="space-y-1.5">
                    <Input
                      id="tel-financeiro"
                      value={telefoneFinanceiro}
                      onChange={handleFinanceiroChange}
                      disabled={!isAdmin || salvando}
                      placeholder="(67) 99932-9516"
                      className="text-sm font-semibold font-mono bg-white border-emerald-200"
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                      <span>Dígitos limpos: {finDigits}</span>
                      <a
                        href={linkWaFin}
                        target="_blank"
                        rel="noreferrer"
                        className="text-emerald-700 hover:underline inline-flex items-center gap-1 font-medium"
                      >
                        Testar link WhatsApp <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </div>

                {isAdmin && (
                  <div className="pt-2 flex items-center justify-end">
                    <Button
                      type="submit"
                      disabled={salvando}
                      className="bg-[#0F4C81] hover:bg-[#0c3d68] text-white text-xs font-bold h-9 px-4"
                    >
                      {salvando ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                          Salvando...
                        </>
                      ) : (
                        <>
                          <Save className="h-3.5 w-3.5 mr-1.5 text-amber-300" />
                          Salvar Alterações
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Coluna 5: Contexto de Aplicação e Prévia */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="border-[#E5E9F0] bg-white shadow-xs">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-bold text-[#1F3864] flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-[#0F4C81]" />
                Roteamento por Contexto
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Onde cada número é utilizado automaticamente no sistema:
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4 text-xs">
              {/* Box Financeiro */}
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <CircleDollarSign className="h-3.5 w-3.5 text-emerald-600" />
                    Contexto Financeiro
                  </span>
                  <span className="font-mono font-bold text-emerald-800 text-[11px]">
                    {formatarTelefoneExibicao(finDigits)}
                  </span>
                </div>
                <ul className="list-disc list-inside text-[11px] text-emerald-950/80 space-y-1">
                  <li>Mensagens da Régua de Cobrança (pre-vencimento, vencimento, pós, acordo)</li>
                  <li>Modal de Cobrança Inteligente do Devedor (todos os 3 tons)</li>
                  <li>Modal de Aviso de Cobrança por Conta/Cliente</li>
                  <li>Cabeçalho oficial dos Recibos impressos e Termos de Acordo</li>
                  <li>Notificações Extrajudiciais e relatórios tabulares em PDF</li>
                </ul>
              </div>

              {/* Box Atendimento e Vendas */}
              <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sky-900 flex items-center gap-1.5">
                    <Headphones className="h-3.5 w-3.5 text-sky-600" />
                    Contexto Atendimento & Vendas
                  </span>
                  <span className="font-mono font-bold text-sky-800 text-[11px]">
                    {formatarTelefoneExibicao(atenDigits)}
                  </span>
                </div>
                <ul className="list-disc list-inside text-[11px] text-sky-950/80 space-y-1">
                  <li>Atendimento a novos alunos e matrículas</li>
                  <li>Cursos e Treinamentos (canal comercial)</li>
                  <li>Envio de termos e contratos pelo setor de atendimento</li>
                  <li>Canal de suporte ao cliente e informações cadastrais</li>
                </ul>
              </div>

              {/* Box Sincronização */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Atualização Instantânea
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  A alteração entra em vigor no mesmo instante para todos os usuários conectados via
                  PocketBase Realtime, dispensando qualquer edição manual em código ou telas.
                </p>
              </div>

              <div className="flex items-start gap-2 p-2.5 bg-amber-50/60 border border-amber-200/80 rounded-lg text-[11px] text-amber-900">
                <Info className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Formatação automática:</strong> quando exibido em tela e documentos,
                  utiliza máscara com parênteses e traço; quando acionado em links do WhatsApp, gera
                  o formato internacional <code>55...</code>.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
