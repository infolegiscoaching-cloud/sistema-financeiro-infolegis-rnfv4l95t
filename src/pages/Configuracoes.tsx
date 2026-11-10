import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Building2,
  Save,
  RotateCcw,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
  FileText,
  Loader2,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  Eye,
  Users,
  FileClock,
  Bookmark,
  Clock,
  Calendar,
  Shield,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { useAuth } from '@/contexts/AuthContext'
import { usersService } from '@/services/users'
import type { UserSystemRecord } from '@/types/usuarios'
import { formatarDataHora } from '@/types/financeiro'
import { InfolegisLogo } from '@/components/InfolegisLogo'
import { DADOS_EMITENTE_PADRAO } from '@/services/configuracoes'
import {
  NOMENCLATURAS_PADRAO,
  parseNomenclaturasMultiConfig,
  normalizarSiglas,
} from '@/lib/nomenclaturaBoletos'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { GestaoUsuariosTab } from '@/components/GestaoUsuariosTab'
import { AuditoriaTab } from '@/components/AuditoriaTab'
import { SetoresSubdivisoesTab } from '@/components/SetoresSubdivisoesTab'
import { InstanciasWhatsAppTab } from '@/components/InstanciasWhatsAppTab'
import { TelefonesTab } from '@/components/TelefonesTab'
import { FolderTree, Smartphone } from 'lucide-react'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'

export default function Configuracoes() {
  const { isAdmin } = useAuth()
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const abaValida =
    tabParam === 'setores' ||
    tabParam === 'usuarios' ||
    tabParam === 'auditoria' ||
    tabParam === 'emitente' ||
    tabParam === 'telefones' ||
    tabParam === 'whatsapp'
      ? tabParam
      : 'usuarios'
  const [activeTab, setActiveTab] = useState(abaValida)

  // Proteção de descarte de alterações não salvas ao trocar de aba
  const [abaAlvoPendente, setAbaAlvoPendente] = useState<string | null>(null)
  const [modalDescarteAbaAberto, setModalDescarteAbaAberto] = useState(false)

  useEffect(() => {
    if (
      tabParam &&
      ['setores', 'usuarios', 'auditoria', 'emitente', 'telefones', 'whatsapp'].includes(tabParam)
    ) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (novaAba: string) => {
    if (activeTab === 'emitente' && alterado && novaAba !== 'emitente') {
      setAbaAlvoPendente(novaAba)
      setModalDescarteAbaAberto(true)
      return
    }
    setActiveTab(novaAba)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('tab', novaAba)
      return next
    })
  }

  const confirmarTrocaAbaDescarte = () => {
    setAlterado(false)
    setModalDescarteAbaAberto(false)
    if (abaAlvoPendente) {
      setActiveTab(abaAlvoPendente)
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.set('tab', abaAlvoPendente)
        return next
      })
      setAbaAlvoPendente(null)
    }
  }

  const { emitente, rawConfig, nomenclaturasBoletos, loading, salvarEmitente } = useConfiguracoes()

  // Estados dos campos do formulário
  const [nomeFantasia, setNomeFantasia] = useState('')
  const [razaoSocial, setRazaoSocial] = useState('')
  const [cnpj, setCnpj] = useState('')
  const [endereco, setEndereco] = useState('')
  const [cidadeUf, setCidadeUf] = useState('')
  const [cep, setCep] = useState('')
  const [telefone, setTelefone] = useState('')
  const [telefone2, setTelefone2] = useState('')
  const [email, setEmail] = useState('')
  const [valorMinimoCaixaInput, setValorMinimoCaixaInput] = useState('0,00')
  const [prazoPendenteInput, setPrazoPendenteInput] = useState('30')

  // Nomenclatura dos Boletos por Curso (armazenado como array de siglas por curso)
  const [nomenclaturas, setNomenclaturas] = useState<Record<string, string[]>>(() =>
    parseNomenclaturasMultiConfig(null),
  )

  const [salvando, setSalvando] = useState(false)
  const [alterado, setAlterado] = useState(false)

  // Modal de Adicionar / Editar Curso / Área
  const [modalCursoAberto, setModalCursoAberto] = useState(false)
  const [cursoEmEdicaoOriginalKey, setCursoEmEdicaoOriginalKey] = useState<string | null>(null)
  const [modalCursoNome, setModalCursoNome] = useState('')
  const [modalSiglasLista, setModalSiglasLista] = useState<string[]>([])
  const [modalInputNovaSigla, setModalInputNovaSigla] = useState('')
  const [modalCursoDirty, setModalCursoDirty] = useState(false)
  const [confirmarDescarteCursoAberto, setConfirmarDescarteCursoAberto] = useState(false)

  // Estado legado mantido para inline rápido
  const [novoCursoNome, setNovoCursoNome] = useState('')
  const [novaSigla, setNovaSigla] = useState('')
  const [inputNovaSiglaCards, setInputNovaSiglaCards] = useState<Record<string, string>>({})
  const [mostrarFormNovoCurso, setMostrarFormNovoCurso] = useState(false)
  const [editandoCursoKey, setEditandoCursoKey] = useState<string | null>(null)
  const [nomeEditadoTemp, setNomeEditadoTemp] = useState('')

  // Confirmação de status de limpeza de dados fictícios
  const [limpezaConcluidaInfo, setLimpezaConcluidaInfo] = useState(true)

  // Alerta de solicitações de acesso pendentes no topo de Configurações
  const [solicitacoesPendentes, setSolicitacoesPendentes] = useState<UserSystemRecord[]>([])
  const [liberandoId, setLiberandoId] = useState<string | null>(null)
  const [recusandoId, setRecusandoId] = useState<string | null>(null)

  const carregarSolicitacoesPendentes = async () => {
    if (!isAdmin) return
    try {
      const list = await usersService.listar()
      setSolicitacoesPendentes(list.filter((u) => Boolean(u.aprovacao_pendente)))
    } catch {
      // silencioso
    }
  }

  useEffect(() => {
    carregarSolicitacoesPendentes()
  }, [isAdmin])

  const handleLiberarAcessoTopo = async (usuario: UserSystemRecord) => {
    setLiberandoId(usuario.id)
    try {
      await usersService.liberarAcesso(usuario.id)
      toast({
        title: 'Acesso Liberado!',
        description: `O acesso de ${usuario.name} foi liberado com sucesso.`,
      })
      await carregarSolicitacoesPendentes()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao liberar acesso',
        description: error?.message || 'Falha ao liberar acesso.',
        variant: 'destructive',
      })
    } finally {
      setLiberandoId(null)
    }
  }

  const handleRecusarSolicitacaoTopo = async (usuario: UserSystemRecord) => {
    setRecusandoId(usuario.id)
    try {
      await usersService.recusarSolicitacao(usuario.id)
      toast({
        title: 'Solicitação Recusada',
        description: `A solicitação de ${usuario.name} foi recusada e excluída.`,
      })
      await carregarSolicitacoesPendentes()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao recusar solicitação',
        description: error?.message || 'Falha ao recusar solicitação.',
        variant: 'destructive',
      })
    } finally {
      setRecusandoId(null)
    }
  }

  // Preenche o formulário quando os dados do emitente carregam ou mudam
  useEffect(() => {
    if (rawConfig) {
      setNomeFantasia(rawConfig.nome_fantasia || '')
      setRazaoSocial(rawConfig.razao_social || '')
      setCnpj(rawConfig.cnpj || '')
      setEndereco(rawConfig.endereco || '')
      setCidadeUf(rawConfig.cidade_uf || '')
      setCep(rawConfig.cep || '')
      const telFin = rawConfig.telefone_financeiro || rawConfig.telefone || ''
      const telAten = rawConfig.telefone_atendimento || rawConfig.telefone2 || ''
      setTelefone(formatPhone(telFin))
      setTelefone2(formatPhone(telAten))
      setEmail(rawConfig.email || '')
      const vMin =
        typeof rawConfig.valor_minimo_caixa === 'number' ? rawConfig.valor_minimo_caixa : 0
      const prazoDias =
        typeof rawConfig.prazo_conferencia_dias === 'number' && rawConfig.prazo_conferencia_dias > 0
          ? rawConfig.prazo_conferencia_dias
          : typeof rawConfig.prazo_documentos_dias === 'number' &&
              rawConfig.prazo_documentos_dias > 0
            ? rawConfig.prazo_documentos_dias
            : 30
      setPrazoPendenteInput(String(prazoDias))
      setValorMinimoCaixaInput(
        vMin > 0
          ? vMin.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          : '0,00',
      )
      if (rawConfig.nomenclaturas_boletos_cursos) {
        setNomenclaturas(parseNomenclaturasMultiConfig(rawConfig.nomenclaturas_boletos_cursos))
      }
    } else {
      setNomeFantasia(emitente.nomeFantasia)
      setRazaoSocial(emitente.razaoSocial)
      setCnpj(emitente.cnpj)
      setEndereco(emitente.endereco)
      setCidadeUf(emitente.cidadeUf)
      setCep(emitente.cep)
      setTelefone(emitente.telefone1)
      setTelefone2(emitente.telefone2)
      setEmail(emitente.email)
      setValorMinimoCaixaInput('0,00')
      if (nomenclaturasBoletos && Object.keys(nomenclaturasBoletos).length > 0) {
        setNomenclaturas(parseNomenclaturasMultiConfig(nomenclaturasBoletos))
      }
    }
    setAlterado(false)
  }, [rawConfig, emitente, nomenclaturasBoletos])

  // Formatação de CNPJ à medida que digita
  const handleCnpjChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 14)
    let formatted = raw
    if (raw.length > 12) {
      formatted = raw.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{1,2})$/, '$1.$2.$3/$4-$5')
    } else if (raw.length > 8) {
      formatted = raw.replace(/^(\d{2})(\d{3})(\d{3})(\d{1,4})$/, '$1.$2.$3/$4')
    } else if (raw.length > 5) {
      formatted = raw.replace(/^(\d{2})(\d{3})(\d{1,3})$/, '$1.$2.$3')
    } else if (raw.length > 2) {
      formatted = raw.replace(/^(\d{2})(\d{1,3})$/, '$1.$2')
    }
    setCnpj(formatted)
    setAlterado(true)
  }

  // Formatação de telefone (suporta 10 dígitos com 8 dígitos pós-DDD e 11 dígitos com 9 pós-DDD)
  const formatPhone = (val: string) => {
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

  const handleTelefoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTelefone(formatPhone(e.target.value))
    setAlterado(true)
  }

  const handleTelefone2Change = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTelefone2(formatPhone(e.target.value))
    setAlterado(true)
  }

  const handleCepChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 8)
    let formatted = raw
    if (raw.length > 5) {
      formatted = raw.replace(/^(\d{5})(\d{1,3})$/, '$1-$2')
    }
    setCep(formatted)
    setAlterado(true)
  }

  // Restaurar dados originais de fábrica
  const handleRestaurarPadrao = () => {
    setNomeFantasia(DADOS_EMITENTE_PADRAO.nome_fantasia)
    setRazaoSocial(DADOS_EMITENTE_PADRAO.razao_social)
    setCnpj(DADOS_EMITENTE_PADRAO.cnpj)
    setEndereco(DADOS_EMITENTE_PADRAO.endereco || '')
    setCidadeUf(DADOS_EMITENTE_PADRAO.cidade_uf || '')
    setCep(DADOS_EMITENTE_PADRAO.cep || '')
    setTelefone(formatPhone(DADOS_EMITENTE_PADRAO.telefone_financeiro || '67999329516'))
    setTelefone2(formatPhone(DADOS_EMITENTE_PADRAO.telefone_atendimento || '6798554802'))
    setEmail(DADOS_EMITENTE_PADRAO.email || '')
    setValorMinimoCaixaInput('0,00')
    setNomenclaturas(parseNomenclaturasMultiConfig(null))
    setAlterado(true)
    toast({
      title: 'Valores padrão carregados',
      description: 'Clique em "Salvar Alterações" para confirmar no banco de dados.',
    })
  }

  // Gerenciamento de siglas por curso (Adicionar/Remover sigla direta no card)
  const handleAdicionarSiglaNoCard = (chave: string, siglaDigitada: string) => {
    const limpa = siglaDigitada.trim().toUpperCase().replace(/\s+/g, '')
    if (!limpa) return
    const atuais = nomenclaturas[chave] || []
    if (atuais.includes(limpa)) {
      toast({
        title: 'Sigla já existente',
        description: `A sigla "${limpa}" já está vinculada ao curso "${chave}".`,
        variant: 'destructive',
      })
      return
    }
    setNomenclaturas((prev) => ({
      ...prev,
      [chave]: [...(prev[chave] || []), limpa],
    }))
    setInputNovaSiglaCards((prev) => ({ ...prev, [chave]: '' }))
    setAlterado(true)
  }

  const handleRemoverSiglaDoCurso = (chave: string, siglaRemover: string) => {
    const atuais = nomenclaturas[chave] || []
    if (atuais.length <= 1) {
      toast({
        title: 'Sigla obrigatória',
        description: 'Todo curso ou área precisa ter pelo menos uma sigla ou prefixo cadastrado.',
        variant: 'destructive',
      })
      return
    }
    setNomenclaturas((prev) => ({
      ...prev,
      [chave]: (prev[chave] || []).filter((s) => s !== siglaRemover),
    }))
    setAlterado(true)
  }

  const handleRenomearCurso = (nomeAntigo: string, novoNome: string) => {
    const nomeLimpo = novoNome.trim()
    if (!nomeLimpo || nomeLimpo === nomeAntigo) return
    setNomenclaturas((prev) => {
      const proximo: Record<string, string[]> = {}
      for (const [k, v] of Object.entries(prev)) {
        if (k === nomeAntigo) {
          proximo[nomeLimpo] = v
        } else {
          proximo[k] = v
        }
      }
      return proximo
    })
    setAlterado(true)
  }

  const handleRemoverNomenclatura = (chave: string) => {
    const isPadrao = Object.prototype.hasOwnProperty.call(NOMENCLATURAS_PADRAO, chave)
    const msg = isPadrao
      ? `Atenção: "${chave}" é uma das nomenclaturas padrão do sistema. Deseja realmente removê-la?`
      : `Deseja remover a nomenclatura para o curso "${chave}"?`

    if (!window.confirm(msg)) {
      return
    }

    setNomenclaturas((prev) => {
      const next = { ...prev }
      delete next[chave]
      return next
    })
    setAlterado(true)
    toast({
      title: 'Nomenclatura removida',
      description: `Curso "${chave}" removido. Clique em "Salvar Nomenclaturas" para persistir.`,
    })
  }

  // MODAL de Criação / Edição de Curso / Área
  const handleAbrirModalNovoCurso = () => {
    setCursoEmEdicaoOriginalKey(null)
    setModalCursoNome('')
    setModalSiglasLista([])
    setModalInputNovaSigla('')
    setModalCursoDirty(false)
    setModalCursoAberto(true)
  }

  const handleAbrirModalEditarCurso = (cursoKey: string) => {
    setCursoEmEdicaoOriginalKey(cursoKey)
    setModalCursoNome(cursoKey)
    setModalSiglasLista([...(nomenclaturas[cursoKey] || [])])
    setModalInputNovaSigla('')
    setModalCursoDirty(false)
    setModalCursoAberto(true)
  }

  const handleAdicionarSiglaModal = () => {
    const limpa = modalInputNovaSigla.trim().toUpperCase().replace(/\s+/g, '')
    if (!limpa) return
    if (modalSiglasLista.includes(limpa)) {
      toast({
        title: 'Sigla já informada',
        description: `A sigla "${limpa}" já está presente na lista deste curso.`,
        variant: 'destructive',
      })
      return
    }
    setModalSiglasLista((prev) => [...prev, limpa])
    setModalInputNovaSigla('')
    setModalCursoDirty(true)
  }

  const handleRemoverSiglaModal = (siglaRemover: string) => {
    setModalSiglasLista((prev) => prev.filter((s) => s !== siglaRemover))
    setModalCursoDirty(true)
  }

  const handleTentarFecharModalCurso = () => {
    if (modalCursoDirty) {
      setConfirmarDescarteCursoAberto(true)
    } else {
      setModalCursoAberto(false)
    }
  }

  const handleSalvarModalCurso = (e: React.FormEvent) => {
    e.preventDefault()
    const nomeLimpo = modalCursoNome.trim()

    if (!nomeLimpo) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome do curso ou área.',
        variant: 'destructive',
      })
      return
    }

    // Se o usuário digitou uma sigla no input mas não clicou no botão "Adicionar", inclui automaticamente
    let listaFinal = [...modalSiglasLista]
    const pendente = modalInputNovaSigla.trim().toUpperCase().replace(/\s+/g, '')
    if (pendente && !listaFinal.includes(pendente)) {
      listaFinal.push(pendente)
    }
    listaFinal = normalizarSiglas(listaFinal)

    if (listaFinal.length === 0) {
      toast({
        title: 'Sigla obrigatória',
        description: 'Adicione pelo menos uma sigla ou prefixo para este curso.',
        variant: 'destructive',
      })
      return
    }

    // Se está criando ou renomeando para nome existente
    if (
      (!cursoEmEdicaoOriginalKey && nomenclaturas[nomeLimpo]) ||
      (cursoEmEdicaoOriginalKey &&
        cursoEmEdicaoOriginalKey !== nomeLimpo &&
        nomenclaturas[nomeLimpo])
    ) {
      toast({
        title: 'Curso já cadastrado',
        description: `Já existe um curso cadastrado com o nome "${nomeLimpo}".`,
        variant: 'destructive',
      })
      return
    }

    setNomenclaturas((prev) => {
      const next: Record<string, string[]> = {}
      if (cursoEmEdicaoOriginalKey && cursoEmEdicaoOriginalKey !== nomeLimpo) {
        for (const [k, v] of Object.entries(prev)) {
          if (k === cursoEmEdicaoOriginalKey) {
            next[nomeLimpo] = listaFinal
          } else {
            next[k] = v
          }
        }
      } else {
        next[nomeLimpo] = listaFinal
        for (const [k, v] of Object.entries(prev)) {
          if (k !== nomeLimpo && k !== cursoEmEdicaoOriginalKey) {
            next[k] = v
          }
        }
      }
      return next
    })

    setModalCursoDirty(false)
    setModalCursoAberto(false)
    setAlterado(true)
    toast({
      title: cursoEmEdicaoOriginalKey ? 'Curso atualizado!' : 'Curso cadastrado!',
      description: `O curso "${nomeLimpo}" agora possui ${listaFinal.length} sigla(s) cadastrada(s). Clique em "Salvar Nomenclaturas" para persistir no banco.`,
    })
  }

  // Formulário inline rápido legado
  const handleAdicionarNomenclatura = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const curso = novoCursoNome.trim()
    const sigla = novaSigla.trim().toUpperCase().replace(/\s+/g, '')

    if (!curso) {
      toast({
        title: 'Nome do curso obrigatório',
        description: 'Informe o nome do curso (ex.: Certificado Digital).',
        variant: 'destructive',
      })
      return
    }

    if (!sigla) {
      toast({
        title: 'Sigla obrigatória',
        description: 'Informe a sigla ou prefixo (ex.: CERT).',
        variant: 'destructive',
      })
      return
    }

    if (nomenclaturas[curso]) {
      toast({
        title: 'Curso já cadastrado',
        description: `O curso "${curso}" já existe na lista. Edite as siglas existentes ou utilize outro nome.`,
        variant: 'destructive',
      })
      return
    }

    setNomenclaturas((prev) => ({
      ...prev,
      [curso]: [sigla],
    }))
    setNovoCursoNome('')
    setNovaSigla('')
    setMostrarFormNovoCurso(false)
    setAlterado(true)
    toast({
      title: 'Nomenclatura adicionada!',
      description: `Curso "${curso}" com prefixo "${sigla}" adicionado. Clique em "Salvar Nomenclaturas" para persistir.`,
    })
  }

  // Salvar formulário
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validações simples e obrigatórias
    if (!nomeFantasia.trim()) {
      toast({
        title: 'Nome Fantasia obrigatório',
        description: 'Por favor, informe o Nome Fantasia do emitente.',
        variant: 'destructive',
      })
      return
    }

    if (!razaoSocial.trim()) {
      toast({
        title: 'Razão Social obrigatória',
        description: 'Por favor, informe a Razão Social do emitente.',
        variant: 'destructive',
      })
      return
    }

    if (!cnpj.trim()) {
      toast({
        title: 'CNPJ obrigatório',
        description: 'Por favor, informe o CNPJ do emitente.',
        variant: 'destructive',
      })
      return
    }

    // Validação amigável: nenhum curso pode ficar sem siglas
    for (const [curso, siglas] of Object.entries(nomenclaturas)) {
      if (!siglas || siglas.length === 0) {
        toast({
          title: 'Sigla obrigatória',
          description: `O curso "${curso}" precisa ter pelo menos uma sigla ou prefixo cadastrado.`,
          variant: 'destructive',
        })
        return
      }
    }

    setSalvando(true)
    try {
      const payloadLimpo: Record<string, string[]> = {}
      for (const [k, v] of Object.entries(nomenclaturas)) {
        const siglas = normalizarSiglas(v)
        if (siglas.length > 0) {
          payloadLimpo[k.trim()] = siglas
        }
      }

      // Converte valor mínimo de caixa (ex: "5.000,00" -> 5000)
      const numValorMinimo = parseFloat(
        valorMinimoCaixaInput
          .replace(/\./g, '')
          .replace(',', '.')
          .replace(/[^\d.-]/g, '') || '0',
      )

      await salvarEmitente({
        nome_fantasia: nomeFantasia.trim(),
        razao_social: razaoSocial.trim(),
        cnpj: cnpj.trim(),
        endereco: endereco.trim(),
        cidade_uf: cidadeUf.trim(),
        cep: cep.trim(),
        telefone: telefone.trim(),
        telefone2: telefone2.trim(),
        telefone_financeiro: telefone.trim(),
        telefone_atendimento: telefone2.trim(),
        email: email.trim(),
        valor_minimo_caixa: isNaN(numValorMinimo) || numValorMinimo <= 0 ? 0 : numValorMinimo,
        nomenclaturas_boletos_cursos: JSON.stringify(payloadLimpo),
        prazo_conferencia_dias: (() => {
          const numPrazo = parseInt(prazoPendenteInput.replace(/\D/g, '') || '0', 10)
          return Number.isNaN(numPrazo) || numPrazo <= 0 ? 30 : numPrazo
        })(),
        prazo_documentos_dias: (() => {
          const numPrazo = parseInt(prazoPendenteInput.replace(/\D/g, '') || '0', 10)
          return Number.isNaN(numPrazo) || numPrazo <= 0 ? 30 : numPrazo
        })(),
      })

      setAlterado(false)
      toast({
        title: 'Configurações salvas com sucesso!',
        description:
          'Os dados do emitente e as nomenclaturas dos boletos foram atualizados e já estão valendo para todos os boletos e recibos.',
      })
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar configurações',
        description: error?.message || 'Falha ao atualizar dados no banco de dados.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Carregando configurações do emitente...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* ALERTA DE SOLICITAÇÃO DE ACESSO PENDENTE NO TOPO DE CONFIGURAÇÕES (VISÍVEL SÓ PARA ADMINS) */}
      {isAdmin && solicitacoesPendentes.length > 0 && (
        <Card className="border-amber-300 bg-amber-50/80 shadow-sm overflow-hidden animate-fade-in">
          <div className="h-2 bg-amber-500" />
          <CardHeader className="pb-2 pt-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-lg bg-amber-500/20 text-amber-700 flex items-center justify-center shrink-0">
                  <Clock className="h-5 w-5 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-sm font-bold text-amber-950">
                      Solicitações de Acesso Pendentes
                    </CardTitle>
                    <Badge className="bg-amber-600 text-white text-[10px] px-2 py-0.5 font-bold">
                      {solicitacoesPendentes.length} pendente(s)
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-amber-900/80">
                    Novos membros concluíram cadastro via link de convite e aguardam liberação
                    manual do administrador.
                  </CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-2 pb-4">
            <div className="divide-y divide-amber-200/80 border border-amber-200/80 rounded-lg bg-white overflow-hidden">
              {solicitacoesPendentes.map((solic) => {
                const tokenCurto = solic.convite_origem_token
                  ? solic.convite_origem_token.substring(0, 8) + '...'
                  : 'Link de convite'
                const dataCadastro = solic.data_solicitacao || solic.created
                const perfil = solic.role || 'Operador'
                const isLiberando = liberandoId === solic.id
                const isRecusando = recusandoId === solic.id

                return (
                  <div
                    key={solic.id}
                    className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-amber-50/50 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-800 text-xs sm:text-sm">
                          {solic.name}
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            perfil === 'Administrador'
                              ? 'bg-blue-50 text-[#0F4C81] border-blue-200 font-semibold text-[10px]'
                              : 'bg-slate-50 text-slate-700 border-slate-300 text-[10px]'
                          }
                        >
                          {perfil === 'Administrador' ? (
                            <ShieldCheck className="h-3 w-3 mr-1 text-[#0F4C81]" />
                          ) : (
                            <Shield className="h-3 w-3 mr-1 text-slate-500" />
                          )}
                          Perfil: {perfil}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                        {solic.email && (
                          <span className="flex items-center gap-1">
                            <Mail className="h-3 w-3 text-[#0F4C81]" />
                            <strong className="text-slate-700">E-mail:</strong>
                            <span className="font-mono text-[#0F4C81] font-medium">
                              {solic.email}
                            </span>
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-slate-400" />
                          <strong className="text-slate-700">Data do cadastro:</strong>{' '}
                          <span className="text-slate-700">{formatarDataHora(dataCadastro)}</span>
                        </span>
                        <span>
                          <strong className="text-slate-500">Link usado:</strong>{' '}
                          <span className="font-mono text-slate-600">{tokenCurto}</span>
                          {solic.convite_origem_data && (
                            <span className="text-slate-400">
                              {' '}
                              (gerado em {formatarDataHora(solic.convite_origem_data)})
                            </span>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isLiberando || isRecusando}
                        onClick={() => handleRecusarSolicitacaoTopo(solic)}
                        className="border-rose-200 text-rose-600 hover:bg-rose-50 text-xs h-8"
                      >
                        {isRecusando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Recusar'}
                      </Button>

                      <Button
                        size="sm"
                        disabled={isLiberando || isRecusando}
                        onClick={() => handleLiberarAcessoTopo(solic)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 font-semibold shadow-xs"
                      >
                        {isLiberando ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                            Liberando...
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                            Liberar acesso
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* STATUS DA LIMPEZA DE DADOS FICTÍCIOS */}
      {limpezaConcluidaInfo && (
        <div className="flex items-center justify-between gap-3 p-4 bg-emerald-50/80 border border-emerald-200 rounded-xl text-xs text-emerald-900 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-emerald-600/10 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div>
              <p className="font-bold text-emerald-950 text-xs sm:text-sm">
                Limpeza de dados de demonstração concluída
              </p>
              <p className="text-[11px] text-emerald-800">
                Os dados fictícios foram removidos com sucesso. Seus dados reais (Cleiton da Silva
                Frutuoso, Fernanda Aparecida Ximenes Silva, matrículas, boletos e documentos) e seus
                vínculos permanecem 100% preservados e ativos.
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setLimpezaConcluidaInfo(false)}
            className="text-[11px] text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100/60 h-7 px-2.5 shrink-0"
          >
            Dispensar
          </Button>
        </div>
      )}

      {/* Header Principal da Página */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-[#1F3864]">Configurações do Sistema</h2>
              <Badge className="bg-[#0F4C81]/10 text-[#0F4C81] border border-[#0F4C81]/20 text-[10px] font-semibold">
                Administração Infolegis
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Gestão de usuários, controle granular de acessos, histórico de auditoria e dados
              oficiais do emitente
            </p>
          </div>
        </div>
      </div>

      {/* Diálogo de confirmação para descarte ao trocar de aba */}
      <ConfirmarDescarteDialog
        open={modalDescarteAbaAberto}
        onConfirm={confirmarTrocaAbaDescarte}
        onCancel={() => {
          setModalDescarteAbaAberto(false)
          setAbaAlvoPendente(null)
        }}
        titulo="Descartar alterações das configurações?"
        descricao="Existem alterações não salvas nos dados do emitente e nomenclaturas de boletos. Se você mudar de aba agora, essas modificações serão perdidas."
      />

      {/* Navegação por Abas das Configurações */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <TabsList className="bg-white border border-[#E5E9F0] p-1 h-11 rounded-xl shadow-2xs">
          <TabsTrigger
            value="usuarios"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white text-xs font-semibold px-4 py-2 rounded-lg gap-2"
          >
            <Users className="h-4 w-4" />
            Gestão de Usuários
          </TabsTrigger>
          <TabsTrigger
            value="auditoria"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white text-xs font-semibold px-4 py-2 rounded-lg gap-2"
          >
            <FileClock className="h-4 w-4" />
            Histórico de Auditoria
          </TabsTrigger>
          <TabsTrigger
            value="setores"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white text-xs font-semibold px-4 py-2 rounded-lg gap-2"
          >
            <FolderTree className="h-4 w-4" />
            Setores e Subdivisões
          </TabsTrigger>
          <TabsTrigger
            value="emitente"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white text-xs font-semibold px-4 py-2 rounded-lg gap-2"
          >
            <Building2 className="h-4 w-4" />
            Dados do Emitente & Recibos
          </TabsTrigger>
          <TabsTrigger
            value="telefones"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white text-xs font-semibold px-4 py-2 rounded-lg gap-2"
          >
            <Phone className="h-4 w-4" />
            Telefones
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger
              value="whatsapp"
              className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white text-xs font-semibold px-4 py-2 rounded-lg gap-2"
            >
              <Smartphone className="h-4 w-4" />
              Instâncias WhatsApp
            </TabsTrigger>
          )}
        </TabsList>

        {/* ABA: Setores e Subdivisões */}
        <TabsContent value="setores" className="focus-visible:outline-hidden space-y-6">
          <SetoresSubdivisoesTab />
        </TabsContent>

        {/* ABA 1: Gestão de Usuários */}
        <TabsContent value="usuarios" className="focus-visible:outline-hidden space-y-6">
          <GestaoUsuariosTab />
        </TabsContent>

        {/* ABA 2: Histórico de Auditoria */}
        <TabsContent value="auditoria" className="focus-visible:outline-hidden space-y-6">
          <AuditoriaTab />
        </TabsContent>

        {/* ABA: Telefones Centralizados */}
        <TabsContent value="telefones" className="focus-visible:outline-hidden space-y-6">
          <TelefonesTab />
        </TabsContent>

        {/* ABA: Instâncias WhatsApp (Admin apenas) */}
        {isAdmin && (
          <TabsContent value="whatsapp" className="focus-visible:outline-hidden space-y-6">
            <InstanciasWhatsAppTab />
          </TabsContent>
        )}

        {/* ABA 3: Dados do Emitente & Boletos */}
        <TabsContent value="emitente" className="focus-visible:outline-hidden space-y-6">
          <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-[#E5E9F0]">
            <div>
              <h3 className="text-sm font-bold text-[#1F3864]">Empresa Emissora & Nomenclaturas</h3>
              <p className="text-xs text-slate-500">
                Informações cadastrais para o cabeçalho oficial e prefixos dos boletos por curso
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRestaurarPadrao}
                className="text-xs border-[#E5E9F0] text-slate-600 hover:bg-slate-100 h-9"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1.5 text-slate-500" />
                Restaurar Padrão
              </Button>

              <Button
                type="button"
                onClick={() => {
                  const form = document.getElementById('form-config-emitente') as HTMLFormElement
                  if (form) form.requestSubmit()
                }}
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
          </div>

          {alterado && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                <span>
                  Existem alterações não salvas no formulário. Clique em{' '}
                  <strong>Salvar Alterações</strong> para aplicá-las ao banco de dados.
                </span>
              </div>
            </div>
          )}

          {/* Grid: Formulário de Edição + Prévia em Tempo Real */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Formulário (Col 7) */}
            <div className="lg:col-span-7 space-y-6">
              {/* Card 1: Dados Oficiais de Identificação */}
              <Card className="border-[#E5E9F0] bg-white shadow-xs">
                <CardHeader className="pb-3 border-b border-slate-100">
                  <CardTitle className="text-sm font-bold text-[#1F3864] flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#B5A419]" />
                    Dados Oficiais de Identificação
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Estes dados compõem o cabeçalho impresso dos recibos, contratos e a
                    identificação do sistema.
                  </CardDescription>
                </CardHeader>

                <CardContent className="pt-5">
                  <form id="form-config-emitente" onSubmit={handleSubmit} className="space-y-4">
                    {/* Nome Fantasia e Razão Social */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="nomeFantasia"
                          className="text-xs font-semibold text-slate-700"
                        >
                          Nome Fantasia *
                        </Label>
                        <Input
                          id="nomeFantasia"
                          value={nomeFantasia}
                          onChange={(e) => {
                            setNomeFantasia(e.target.value)
                            setAlterado(true)
                          }}
                          placeholder="Ex.: INFOLEGIS"
                          className="text-xs bg-slate-50/50 border-[#E5E9F0]"
                          required
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label
                          htmlFor="razaoSocial"
                          className="text-xs font-semibold text-slate-700"
                        >
                          Razão Social / Titular *
                        </Label>
                        <Input
                          id="razaoSocial"
                          value={razaoSocial}
                          onChange={(e) => {
                            setRazaoSocial(e.target.value)
                            setAlterado(true)
                          }}
                          placeholder="Ex.: Cleiton da Silva Frutuoso"
                          className="text-xs bg-slate-50/50 border-[#E5E9F0]"
                          required
                        />
                      </div>
                    </div>

                    {/* CNPJ e E-mail */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="cnpj" className="text-xs font-semibold text-slate-700">
                          CNPJ do Emitente *
                        </Label>
                        <Input
                          id="cnpj"
                          value={cnpj}
                          onChange={handleCnpjChange}
                          placeholder="00.000.000/0000-00"
                          className="text-xs font-mono bg-slate-50/50 border-[#E5E9F0]"
                          required
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="email" className="text-xs font-semibold text-slate-700">
                          E-mail Corporativo
                        </Label>
                        <Input
                          id="email"
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value)
                            setAlterado(true)
                          }}
                          placeholder="contato@empresa.com.br"
                          className="text-xs bg-slate-50/50 border-[#E5E9F0]"
                        />
                      </div>
                    </div>

                    {/* Telefones (Telefone Principal / Financeiro e Secundário / Atendimento) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="telefone" className="text-xs font-semibold text-slate-700">
                          Telefone Financeiro / Cobrança
                        </Label>
                        <Input
                          id="telefone"
                          value={telefone}
                          onChange={handleTelefoneChange}
                          placeholder="(67) 99932-9516"
                          className="text-xs bg-slate-50/50 border-[#E5E9F0]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="telefone2" className="text-xs font-semibold text-slate-700">
                          Telefone Atendimento & Vendas
                        </Label>
                        <Input
                          id="telefone2"
                          value={telefone2}
                          onChange={handleTelefone2Change}
                          placeholder="(67) 9855-4802"
                          className="text-xs bg-slate-50/50 border-[#E5E9F0]"
                        />
                      </div>
                    </div>

                    {/* Endereço Completo */}
                    <div className="space-y-1.5">
                      <Label htmlFor="endereco" className="text-xs font-semibold text-slate-700">
                        Endereço Completo (Rua, Número, Bairro, Cidade/UF, CEP)
                      </Label>
                      <Input
                        id="endereco"
                        value={endereco}
                        onChange={(e) => {
                          setEndereco(e.target.value)
                          setAlterado(true)
                        }}
                        placeholder="Ex.: Rua Mato Grosso, 199, Loteamento Porto Seguro, Sidrolândia - MS, CEP 79.170-000"
                        className="text-xs bg-slate-50/50 border-[#E5E9F0]"
                      />
                      <p className="text-[11px] text-slate-400">
                        Texto que será impresso no bloco de localização do cabeçalho dos recibos.
                      </p>
                    </div>

                    {/* Cidade / UF e CEP avulsos (para uso no rodapé) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1.5">
                        <Label htmlFor="cidadeUf" className="text-xs font-semibold text-slate-700">
                          Cidade e UF (para local/data do recibo)
                        </Label>
                        <Input
                          id="cidadeUf"
                          value={cidadeUf}
                          onChange={(e) => {
                            setCidadeUf(e.target.value)
                            setAlterado(true)
                          }}
                          placeholder="Sidrolândia - MS"
                          className="text-xs bg-slate-50/50 border-[#E5E9F0]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="cep" className="text-xs font-semibold text-slate-700">
                          CEP
                        </Label>
                        <Input
                          id="cep"
                          value={cep}
                          onChange={handleCepChange}
                          placeholder="79170-000"
                          className="text-xs bg-slate-50/50 border-[#E5E9F0]"
                        />
                      </div>
                    </div>

                    {/* SEÇÃO: Configurações de Alertas Financeiros */}
                    <div className="pt-4 border-t border-slate-200 space-y-3">
                      <div>
                        <h4 className="text-xs font-bold text-[#1F3864] uppercase tracking-wider flex items-center gap-1.5">
                          <AlertTriangle className="h-4 w-4 text-amber-600" />
                          Configurações de Alertas Financeiros
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Parâmetros automáticos para avisos da rotina executiva no painel de
                          indicadores.
                        </p>
                      </div>

                      <div className="space-y-1.5 bg-amber-50/50 border border-amber-200/80 rounded-lg p-3">
                        <Label
                          htmlFor="valorMinimoCaixa"
                          className="text-xs font-semibold text-amber-950 flex items-center justify-between"
                        >
                          <span>Valor mínimo de caixa para alerta (R$)</span>
                          <span className="text-[10px] font-normal text-amber-800">
                            Projeção dos próximos 7 dias
                          </span>
                        </Label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                            R$
                          </span>
                          <Input
                            id="valorMinimoCaixa"
                            value={valorMinimoCaixaInput}
                            onChange={(e) => {
                              const raw = e.target.value.replace(/\D/g, '')
                              const num = parseFloat(raw || '0') / 100
                              setValorMinimoCaixaInput(
                                num.toLocaleString('pt-BR', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                }),
                              )
                              setAlterado(true)
                            }}
                            placeholder="0,00"
                            className="text-xs font-semibold pl-9 bg-white border-amber-200"
                          />
                        </div>
                        <p className="text-[11px] text-amber-900/80 leading-relaxed">
                          Quando o saldo projetado para os próximos 7 dias (entradas previstas −
                          saídas previstas) ficar abaixo deste valor, o sistema emitirá um aviso
                          automático de <strong>Caixa Baixo</strong> para o administrador. Informe{' '}
                          <strong>0,00</strong> para manter o alerta desativado.
                        </p>
                      </div>

                      <div className="space-y-1.5 bg-amber-50/50 border border-amber-200/80 rounded-lg p-3">
                        <Label
                          htmlFor="prazoPendente"
                          className="text-xs font-semibold text-amber-950 flex items-center justify-between"
                        >
                          <span>Prazo (dias) para pendência de documentos</span>
                          <span className="text-[10px] font-normal text-amber-800">
                            Relatório de Conferência
                          </span>
                        </Label>
                        <Input
                          id="prazoPendente"
                          type="number"
                          min={1}
                          value={prazoPendenteInput}
                          onChange={(e) => {
                            setPrazoPendenteInput(e.target.value)
                            setAlterado(true)
                          }}
                          placeholder="30"
                          className="text-xs font-semibold bg-white border-amber-200"
                        />
                        <p className="text-[11px] text-amber-900/80 leading-relaxed">
                          Documento de matrícula (ficha cadastral, contrato ou termo de boletos) que
                          permanecer pendente por mais dias que este prazo será destacado no{' '}
                          <strong>Relatório de Conferência Cadastral e Contratual</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
                      <Button
                        type="submit"
                        disabled={salvando}
                        className="bg-[#0F4C81] hover:bg-[#0c3d68] active:bg-[#0a3255] text-white font-bold text-xs h-9 px-4 shadow-sm transition-all"
                      >
                        {salvando ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                            Salvando dados...
                          </>
                        ) : (
                          <>
                            <Save className="h-3.5 w-3.5 mr-1.5 text-amber-300" />
                            Salvar Alterações
                          </>
                        )}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              {/* Card 2: Nomenclatura dos Boletos por Curso */}
              <Card className="border-[#E5E9F0] bg-white shadow-xs">
                <CardHeader className="pb-3 border-b border-slate-100">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-sm font-bold text-[#0F4C81] flex items-center gap-2">
                        <Bookmark className="h-4 w-4 text-[#0F4C81]" />
                        Nomenclatura dos Boletos por Curso
                      </CardTitle>
                      <CardDescription className="text-xs text-slate-500">
                        Cada curso ou área pode ter uma ou mais siglas/prefixos reconhecidos no
                        Termo de Boletos e nas Contas a Receber (ex.: &quot;INGLES&quot;,
                        &quot;ENG&quot; &rarr; &quot;INGLES 26/102007&quot;).
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleAbrirModalNovoCurso}
                        className="bg-[#0F4C81] hover:bg-[#0c3d68] text-white text-xs h-8 gap-1.5 font-semibold"
                      >
                        <Plus className="h-3.5 w-3.5" />+ Cadastrar Curso / Área
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-4">
                  {/* Grid de cursos e suas listas de siglas/prefixos */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {Object.entries(nomenclaturas).map(([chave, siglasArray]) => {
                      const isPadrao = Object.prototype.hasOwnProperty.call(
                        NOMENCLATURAS_PADRAO,
                        chave,
                      )
                      const isEditandoNome = editandoCursoKey === chave
                      const lista = Array.isArray(siglasArray) ? siglasArray : [siglasArray]
                      const inputValorCard = inputNovaSiglaCards[chave] || ''

                      return (
                        <div
                          key={chave}
                          className="p-3 rounded-lg border border-slate-200/90 bg-slate-50/50 hover:bg-slate-50 transition-colors space-y-2.5 group relative shadow-2xs"
                        >
                          <div className="flex items-center justify-between gap-1.5 min-w-0">
                            {isEditandoNome ? (
                              <div className="flex items-center gap-1 flex-1 min-w-0">
                                <Input
                                  value={nomeEditadoTemp}
                                  onChange={(e) => setNomeEditadoTemp(e.target.value)}
                                  className="h-6 text-xs px-1.5 py-0 bg-white"
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault()
                                      handleRenomearCurso(chave, nomeEditadoTemp)
                                      setEditandoCursoKey(null)
                                    } else if (e.key === 'Escape') {
                                      setEditandoCursoKey(null)
                                    }
                                  }}
                                />
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-6 w-6 text-emerald-600 hover:bg-emerald-50 shrink-0"
                                  onClick={() => {
                                    handleRenomearCurso(chave, nomeEditadoTemp)
                                    setEditandoCursoKey(null)
                                  }}
                                  title="Confirmar renomeação"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-6 w-6 text-slate-400 hover:bg-slate-200/60 shrink-0"
                                  onClick={() => setEditandoCursoKey(null)}
                                  title="Cancelar"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <span
                                  className="text-xs font-bold text-slate-800 truncate"
                                  title={chave}
                                >
                                  {chave}
                                </span>
                                {isPadrao ? (
                                  <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-600 font-semibold shrink-0">
                                    Padrão
                                  </span>
                                ) : (
                                  <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-blue-100 text-[#0F4C81] font-bold shrink-0">
                                    Novo
                                  </span>
                                )}
                                <span className="text-[10px] text-slate-400 shrink-0">
                                  ({lista.length} {lista.length === 1 ? 'sigla' : 'siglas'})
                                </span>
                              </div>
                            )}

                            {/* Ações: Abrir Modal Completo de Edição, Renomear Rápido e Excluir */}
                            {!isEditandoNome && (
                              <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100">
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => handleAbrirModalEditarCurso(chave)}
                                  className="h-6 w-6 text-slate-500 hover:text-[#0F4C81] hover:bg-blue-50"
                                  title="Gerenciar lista de siglas/prefixos no modal"
                                >
                                  <Edit2 className="h-3 w-3" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => handleRemoverNomenclatura(chave)}
                                  className="h-6 w-6 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                  title={
                                    isPadrao
                                      ? 'Remover curso/nomenclatura (padrão)'
                                      : 'Remover curso/nomenclatura'
                                  }
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            )}
                          </div>

                          {/* Chips de Siglas/Prefixos do Curso */}
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap gap-1.5 items-center min-h-[28px] p-1.5 bg-white rounded-md border border-slate-200/80">
                              {lista.length === 0 ? (
                                <span className="text-[11px] text-amber-700 italic">
                                  Nenhuma sigla informada
                                </span>
                              ) : (
                                lista.map((siglaItem, idx) => (
                                  <span
                                    key={siglaItem}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0F4C81]/10 text-[#0F4C81] font-mono text-[11px] font-bold border border-[#0F4C81]/20 group/chip"
                                    title={
                                      idx === 0
                                        ? 'Sigla principal (padrão de geração)'
                                        : 'Sigla alternativa reconhecida'
                                    }
                                  >
                                    {siglaItem}
                                    {idx === 0 && (
                                      <span className="text-[8.5px] uppercase font-sans text-slate-500 font-normal">
                                        (padrão)
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleRemoverSiglaDoCurso(chave, siglaItem)}
                                      className="ml-0.5 text-slate-400 hover:text-rose-600 transition-colors"
                                      title={`Remover sigla ${siglaItem}`}
                                      disabled={lista.length <= 1}
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </span>
                                ))
                              )}
                            </div>

                            {/* Adicionar rápida de sigla pelo próprio card */}
                            <div className="flex items-center gap-1.5">
                              <Input
                                value={inputValorCard}
                                onChange={(e) =>
                                  setInputNovaSiglaCards((prev) => ({
                                    ...prev,
                                    [chave]: e.target.value.toUpperCase().replace(/\s+/g, ''),
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault()
                                    handleAdicionarSiglaNoCard(chave, inputValorCard)
                                  }
                                }}
                                placeholder="+ Adicionar sigla (Enter)"
                                maxLength={8}
                                className="h-7 text-[11px] font-mono uppercase bg-white border-[#E5E9F0]"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleAdicionarSiglaNoCard(chave, inputValorCard)}
                                disabled={!inputValorCard.trim()}
                                className="h-7 px-2 text-[11px] text-[#0F4C81] border-[#0F4C81]/30 hover:bg-[#0F4C81]/10 shrink-0 font-medium"
                              >
                                <Plus className="h-3 w-3 mr-0.5" /> Adicionar
                              </Button>
                            </div>
                          </div>

                          <div className="text-[10px] text-slate-400 flex items-center justify-between pt-0.5">
                            <span>
                              Ex.:{' '}
                              <strong className="font-mono text-slate-600">
                                {lista[0] || 'SIGLA'} 26/102007
                              </strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAbrirModalEditarCurso(chave)}
                              className="text-[10px] text-[#0F4C81] hover:underline font-semibold"
                            >
                              Editar curso...
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-500">
                      Exemplo de saída impressa:{' '}
                      <strong className="font-mono text-[#0F4C81]">
                        {Object.values(nomenclaturas)[0]?.[0] || 'INGLES'} 26/102007
                      </strong>
                    </span>
                    <Button
                      type="button"
                      onClick={() => {
                        const form = document.getElementById(
                          'form-config-emitente',
                        ) as HTMLFormElement
                        if (form) form.requestSubmit()
                      }}
                      disabled={salvando}
                      size="sm"
                      className="bg-[#0F4C81] hover:bg-[#0c3d68] text-white text-xs h-8 px-4 font-semibold shrink-0"
                    >
                      <Save className="h-3 w-3 mr-1" />
                      Salvar Nomenclaturas
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* MODAL DE CRIAÇÃO / EDIÇÃO DE CURSO / ÁREA COM MÚLTIPLAS SIGLAS */}
              <Dialog
                open={modalCursoAberto}
                onOpenChange={(aberto) => {
                  if (!aberto) handleTentarFecharModalCurso()
                  else setModalCursoAberto(true)
                }}
              >
                <DialogContent className="max-w-md bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
                  <DialogHeader>
                    <DialogTitle className="text-base font-bold text-slate-100 flex items-center gap-2">
                      <Bookmark className="h-4.5 w-4.5 text-[#D4AF37]" />
                      {cursoEmEdicaoOriginalKey
                        ? 'Editar Curso / Área & Siglas'
                        : 'Cadastrar Novo Curso / Área'}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-slate-400">
                      Informe o nome do curso e adicione todas as siglas ou prefixos reconhecidos
                      para ele nos boletos e no sistema.
                    </DialogDescription>
                  </DialogHeader>

                  <form onSubmit={handleSalvarModalCurso} className="space-y-4 pt-2">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="modal-curso-nome"
                        className="text-xs font-semibold text-slate-300"
                      >
                        Nome do Curso / Área *
                      </Label>
                      <Input
                        id="modal-curso-nome"
                        value={modalCursoNome}
                        onChange={(e) => {
                          setModalCursoNome(e.target.value)
                          setModalCursoDirty(true)
                        }}
                        placeholder="Ex.: Curso de Inglês, Certificado Digital..."
                        className="text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                        autoFocus
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label
                          htmlFor="modal-input-sigla"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Siglas e Prefixos do Curso *
                        </Label>
                        <span className="text-[11px] text-slate-400">
                          {modalSiglasLista.length}{' '}
                          {modalSiglasLista.length === 1 ? 'cadastrada' : 'cadastradas'}
                        </span>
                      </div>

                      {/* Campo de adição de sigla */}
                      <div className="flex items-center gap-2">
                        <Input
                          id="modal-input-sigla"
                          value={modalInputNovaSigla}
                          onChange={(e) =>
                            setModalInputNovaSigla(e.target.value.toUpperCase().replace(/\s+/g, ''))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              handleAdicionarSiglaModal()
                            }
                          }}
                          placeholder="Digite a sigla (ex.: INGLES, ENG) e tecle Enter"
                          maxLength={10}
                          className="text-xs font-mono uppercase bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={handleAdicionarSiglaModal}
                          disabled={!modalInputNovaSigla.trim()}
                          className="h-9 px-3 text-xs bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 shrink-0 font-semibold"
                        >
                          <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar
                        </Button>
                      </div>

                      {/* Lista de chips com botão de exclusão individual */}
                      <div className="min-h-[80px] max-h-[140px] overflow-y-auto p-2.5 rounded-lg border border-[#222736] bg-[#0B0C11] flex flex-wrap gap-1.5 items-start content-start">
                        {modalSiglasLista.length === 0 ? (
                          <div className="w-full text-center py-4 text-xs text-slate-500 italic">
                            Nenhuma sigla adicionada ainda. Digite a sigla acima e clique em
                            &quot;Adicionar&quot; ou tecle Enter.
                          </div>
                        ) : (
                          modalSiglasLista.map((siglaItem, idx) => (
                            <span
                              key={siglaItem}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#151821] text-[#D4AF37] font-mono text-xs font-bold border border-[#D4AF37]/30 shadow-2xs"
                            >
                              <span>{siglaItem}</span>
                              {idx === 0 && (
                                <span className="text-[9px] uppercase font-sans font-semibold text-emerald-400 bg-emerald-500/10 px-1 py-0.2 rounded border border-emerald-500/30">
                                  Principal
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoverSiglaModal(siglaItem)}
                                className="text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded p-0.5 transition-colors"
                                title={`Remover ${siglaItem}`}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))
                        )}
                      </div>

                      <p className="text-[11px] text-slate-400 leading-tight">
                        A primeira sigla da lista é utilizada como padrão ao gerar novos boletos.
                        Todas as siglas cadastradas serão reconhecidas na busca, relatórios e
                        autocompletar.
                      </p>
                    </div>

                    <DialogFooter className="pt-3 border-t border-[#222736] flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleTentarFecharModalCurso}
                        className="text-xs h-9 border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        className="bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 text-xs h-9 px-4 font-semibold"
                      >
                        <Save className="h-3.5 w-3.5 mr-1.5" />
                        Confirmar e Atualizar Lista
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>

              {/* Confirmação de descarte de alterações no modal de curso */}
              <ConfirmarDescarteDialog
                open={confirmarDescarteCursoAberto}
                onConfirm={() => {
                  setConfirmarDescarteCursoAberto(false)
                  setModalCursoDirty(false)
                  setModalCursoAberto(false)
                }}
                onCancel={() => setConfirmarDescarteCursoAberto(false)}
                titulo="Descartar alterações do curso?"
                descricao="Você fez modificações nas siglas ou nome deste curso que ainda não foram confirmadas. Deseja realmente descartá-las?"
              />
            </div>

            {/* Prévia em Tempo Real (Col 5) */}
            <div className="lg:col-span-5 space-y-4">
              <Card className="border-[#E5E9F0] bg-white shadow-xs">
                <CardHeader className="pb-3 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-bold text-[#1F3864] flex items-center gap-2">
                      <Eye className="h-4 w-4 text-[#0F4C81]" />
                      Prévia do Cabeçalho dos Recibos
                    </CardTitle>
                    <Badge variant="outline" className="text-[10px] text-slate-500 bg-slate-50">
                      Visualização
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Veja exatamente como o cabeçalho oficial será exibido e impresso em todos os
                    recibos.
                  </CardDescription>
                </CardHeader>

                <CardContent className="pt-4">
                  {/* Simulação da moldura oficial do recibo */}
                  <div className="border-2 border-[#1F3864] rounded-lg p-4 bg-white space-y-4 shadow-2xs">
                    <div className="flex flex-col gap-3 pb-3 border-b-2 border-[#1F3864]">
                      {/* Logo + Dados Emitente */}
                      <div className="flex items-start gap-3">
                        <div className="bg-white p-1 rounded border border-slate-200 shrink-0">
                          <InfolegisLogo
                            variant="horizontal"
                            className="h-10 w-auto max-w-[120px]"
                          />
                        </div>

                        <div className="space-y-0.5 text-xs text-slate-600 border-l border-slate-200 pl-3 min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-1">
                            <span className="font-black text-xs text-[#1F3864] tracking-tight">
                              {nomeFantasia || 'NOME FANTASIA'}
                            </span>
                            <span className="text-[10px] font-medium text-slate-700 truncate">
                              &bull; {razaoSocial || 'Razão Social'}
                            </span>
                          </div>

                          <p className="text-[10.5px] font-semibold text-slate-800">
                            <strong className="text-slate-900">CNPJ:</strong>{' '}
                            {cnpj || '00.000.000/0000-00'}
                          </p>

                          <p className="text-[10px] text-slate-600 flex items-start gap-1 leading-tight">
                            <MapPin className="h-3 w-3 text-[#B5A419] shrink-0 mt-0.5" />
                            <span className="line-clamp-2">
                              {endereco || 'Endereço Completo do Emitente'}
                            </span>
                          </p>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9.5px] text-slate-600 pt-0.5">
                            {(telefone || telefone2) && (
                              <span className="flex items-center gap-1">
                                <Phone className="h-2.5 w-2.5 text-[#B5A419]" />
                                {telefone}
                                {telefone && telefone2 && ' e '}
                                {telefone2}
                              </span>
                            )}
                            {email && (
                              <span className="flex items-center gap-1">
                                <Mail className="h-2.5 w-2.5 text-[#B5A419]" />
                                {email}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Bloco Número e Valor de Amostra */}
                      <div className="bg-slate-50 p-2 rounded border border-slate-200 flex items-center justify-between">
                        <div>
                          <span className="font-mono text-[10px] font-bold text-[#1F3864]">
                            Nº 01005
                          </span>
                          <span className="text-[9px] uppercase tracking-wider font-bold text-[#B5A419] block">
                            RECIBO DE RECEBIMENTO
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-sm font-black text-[#1F3864]">R$ 1.500,00</span>
                          <span className="text-[9px] text-slate-500 block">
                            Exemplo demonstrativo
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Rodapé do Recibo simulado */}
                    <div className="text-[9.5px] text-slate-400 flex items-center justify-between pt-1">
                      <span>Local: {cidadeUf || 'Sidrolândia - MS'}</span>
                      <span className="font-semibold text-slate-600">
                        Assinatura: {nomeFantasia}
                      </span>
                    </div>
                  </div>

                  {/* Informações de sincronização */}
                  <div className="mt-4 p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-600 space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Sincronização Automática
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Ao salvar, as alterações refletem automaticamente em:
                    </p>
                    <ul className="list-disc list-inside text-[11px] text-slate-600 space-y-0.5 pl-1">
                      <li>Todos os recibos oficiais gerados e impressos (vinculados e avulsos)</li>
                      <li>Banner de cabeçalho da página de Recibos</li>
                      <li>Cabeçalho superior fixo do sistema</li>
                      <li>Rodapé oficial do sistema</li>
                    </ul>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
