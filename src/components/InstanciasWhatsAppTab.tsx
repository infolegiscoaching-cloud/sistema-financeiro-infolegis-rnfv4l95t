import { useEffect, useState, useCallback, useRef } from 'react'
import {
  Plus,
  RefreshCw,
  Loader2,
  Trash2,
  QrCode,
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  Send,
  Star,
  X,
  ExternalLink,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  instanciasWhatsAppService,
  FINALIDADES,
  STATUS_INFO,
  type InstanciaWhatsApp,
  type FinalidadeInstancia,
  type StatusInstancia,
} from '@/services/instanciasWhatsApp'
import { cn } from '@/lib/utils'

interface InstanciasWhatsAppTabProps {
  mostrarCabecalhoCompleto?: boolean
}

export function InstanciasWhatsAppTab({
  mostrarCabecalhoCompleto = false,
}: InstanciasWhatsAppTabProps) {
  const { toast } = useToast()
  const [instancias, setInstancias] = useState<InstanciaWhatsApp[]>([])
  const [carregando, setCarregando] = useState(true)

  // form
  const [formAberto, setFormAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [numero, setNumero] = useState('')
  const [setor, setSetor] = useState('')
  const [finalidade, setFinalidade] = useState<FinalidadeInstancia>('cobranca')
  const [padrao, setPadrao] = useState(false)
  const [salvando, setSalvando] = useState(false)

  // QR modal
  const [qrInst, setQrInst] = useState<InstanciaWhatsApp | null>(null)
  const [qrImg, setQrImg] = useState('')
  const [pairingCode, setPairingCode] = useState('')
  const [qrCarregando, setQrCarregando] = useState(false)
  const [qrStatus, setQrStatus] = useState<StatusInstancia>('connecting')
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // teste
  const [testeInst, setTesteInst] = useState<InstanciaWhatsApp | null>(null)
  const [testeNumero, setTesteNumero] = useState('')
  const [testando, setTestando] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    const lista = await instanciasWhatsAppService.listar()
    setInstancias(lista)
    setCarregando(false)
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [])

  const handleCriar = async () => {
    if (nome.trim().length < 2) {
      toast({ title: 'Informe um nome para a instância', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      const res = await instanciasWhatsAppService.criar({
        nome: nome.trim(),
        numero: numero.replace(/\D/g, ''),
        setor: setor.trim(),
        finalidade,
        padrao_cobranca: padrao,
      })
      if (!res.success) {
        toast({ title: 'Erro ao criar instância', description: res.error, variant: 'destructive' })
        return
      }
      toast({ title: 'Instância criada!', description: 'Agora escaneie o QR code para conectar.' })
      setFormAberto(false)
      setNome('')
      setNumero('')
      setSetor('')
      setFinalidade('cobranca')
      setPadrao(false)
      await carregar()
      // abre o QR da instância recém-criada
      if (res.id) {
        const nova = {
          id: res.id,
          nome: nome.trim().toLowerCase(),
          status: 'connecting',
        } as InstanciaWhatsApp
        abrirQr(nova)
      }
    } finally {
      setSalvando(false)
    }
  }

  const pararPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  const abrirQr = async (inst: InstanciaWhatsApp) => {
    setQrInst(inst)
    setQrImg('')
    setPairingCode('')
    setQrStatus(inst.status)
    setQrCarregando(true)
    try {
      const res = await instanciasWhatsAppService.obterQr(inst.id)
      setQrImg(res.qr || '')
      setPairingCode(res.pairingCode || '')
      setQrStatus(res.status)
      if (res.status === 'conectada') {
        toast({ title: 'Instância já conectada!', description: res.nome })
        return
      }
      // polling: verifica a cada 5s se conectou
      pararPolling()
      pollRef.current = setInterval(async () => {
        try {
          const st = await instanciasWhatsAppService.sincronizarStatus(inst.id)
          setQrStatus(st.status)
          if (st.status === 'conectada') {
            pararPolling()
            toast({
              title: '📱 WhatsApp conectado!',
              description: `Instância ${st.nome} pareada com sucesso.`,
            })
            await carregar()
          }
        } catch {
          /* ignora erros de polling */
        }
      }, 5000)
    } catch (err: unknown) {
      const e = err as { response?: { message?: string }; message?: string }
      const detalhe = e?.response?.message || e?.message || String(err)
      toast({ title: 'Erro ao obter QR', description: detalhe, variant: 'destructive' })
    } finally {
      setQrCarregando(false)
    }
  }

  const fecharQr = () => {
    pararPolling()
    setQrInst(null)
    setQrImg('')
    setPairingCode('')
    carregar()
  }

  const handleNovoQr = async () => {
    if (!qrInst) return
    setQrCarregando(true)
    try {
      const res = await instanciasWhatsAppService.reconectar(qrInst.id)
      setQrImg(res.qr || '')
      setPairingCode(res.pairingCode || '')
      if (res.aviso) toast({ title: 'Aviso', description: res.aviso })
    } finally {
      setQrCarregando(false)
    }
  }

  const handleRemover = async (inst: InstanciaWhatsApp) => {
    if (!confirm(`Remover a instância "${inst.nome}"? O chip será desconectado da Evolution.`))
      return
    const res = await instanciasWhatsAppService.remover(inst.id)
    if (res.success) {
      toast({ title: 'Instância removida', description: inst.nome })
      await carregar()
    } else {
      toast({ title: 'Erro ao remover', description: res.error, variant: 'destructive' })
    }
  }

  const handleTeste = async () => {
    if (!testeInst || !testeNumero.trim()) return
    setTestando(true)
    try {
      const res = await instanciasWhatsAppService.enviarTeste(
        testeInst.id,
        testeNumero.replace(/\D/g, ''),
      )
      if (res.success) {
        toast({ title: '✅ Mensagem enviada!', description: res.message })
        setTesteInst(null)
        setTesteNumero('')
      } else {
        toast({ title: 'Falha no envio', description: res.error, variant: 'destructive' })
      }
    } finally {
      setTestando(false)
    }
  }

  const statusInfo = (s: StatusInstancia) => STATUS_INFO[s] || STATUS_INFO.desconectada

  return (
    <div className="space-y-6">
      {/* Bloco de Ações e Descrição */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#1F3864]">
              {mostrarCabecalhoCompleto
                ? 'Instâncias WhatsApp (Evolution API)'
                : 'Conexões e Chips WhatsApp'}
            </h3>
            <Badge className="bg-[#0F4C81]/10 text-[#0F4C81] border border-[#0F4C81]/20 text-[10px] font-semibold">
              Admin
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Conecte números de WhatsApp para envio automático na régua de cobrança e avisos do
            sistema.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            onClick={() => setFormAberto(true)}
            size="sm"
            className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9 px-3"
          >
            <Plus className="h-4 w-4 mr-1" />
            Nova instância
          </Button>
          <Button
            onClick={carregar}
            variant="outline"
            size="sm"
            disabled={carregando}
            className="text-xs h-9 border-[#E5E9F0] text-slate-600 hover:bg-slate-100"
          >
            <RefreshCw className={cn('h-3.5 w-3.5 mr-1.5', carregando && 'animate-spin')} />
            Atualizar
          </Button>
          <Link to="/regua-cobranca">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-9 border-[#E5E9F0] text-slate-600 hover:bg-slate-100 hidden md:flex items-center gap-1"
            >
              <span>Ver Régua de Cobrança</span>
              <ExternalLink className="h-3 w-3 ml-0.5 text-slate-400" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Lista */}
      {carregando ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-[#0F4C81]" />
        </div>
      ) : instancias.length === 0 ? (
        <Card className="border-[#E5E9F0] bg-white">
          <CardContent className="py-12 text-center text-sm text-slate-400">
            Nenhuma instância cadastrada. Clique em <strong>Nova instância</strong> para conectar um
            número de WhatsApp.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {instancias.map((inst) => {
            const st = statusInfo(inst.status)
            return (
              <Card key={inst.id} className="relative border-[#E5E9F0] bg-white shadow-xs">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                      <Smartphone className="h-4 w-4 text-[#0F4C81]" />
                      <span className="truncate">{inst.nome}</span>
                      {inst.padrao_cobranca && (
                        <Badge className="bg-amber-100 text-amber-700 text-[10px] shrink-0">
                          <Star className="h-3 w-3 mr-0.5" /> Padrão
                        </Badge>
                      )}
                    </CardTitle>
                    <Badge className={cn('text-[11px] shrink-0', st.cor)}>{st.label}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="text-xs text-slate-600">
                    <span className="font-medium">Número:</span>{' '}
                    {inst.numero ? `+${inst.numero}` : '—'}
                  </div>
                  <div className="text-xs text-slate-600">
                    <span className="font-medium">Setor:</span> {inst.setor || '—'}
                  </div>
                  <div className="text-xs text-slate-600">
                    <span className="font-medium">Finalidade:</span>{' '}
                    {FINALIDADES.find((f) => f.value === inst.finalidade)?.label || inst.finalidade}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {inst.status !== 'conectada' && (
                      <Button
                        size="sm"
                        className="h-7 text-[11px] bg-[#0F4C81] hover:bg-[#0C3D68] text-white"
                        onClick={() => abrirQr(inst)}
                      >
                        <QrCode className="h-3.5 w-3.5 mr-1" />
                        Conectar (QR)
                      </Button>
                    )}
                    {inst.status === 'conectada' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                        onClick={() => setTesteInst(inst)}
                      >
                        <Send className="h-3.5 w-3.5 mr-1" />
                        Testar envio
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 w-7 p-0 text-rose-500 border-rose-200 hover:bg-rose-50"
                      title="Remover"
                      onClick={() => handleRemover(inst)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Modal: nova instância */}
      <Dialog open={formAberto} onOpenChange={setFormAberto}>
        <DialogContent className="max-w-md bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-100">
              Nova instância WhatsApp
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs text-slate-300">Nome da instância *</Label>
              <Input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="ex: cobranca2, vendas, suporte"
                className="h-9 text-sm bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Use letras minúsculas, números, - ou _ (vira o nome técnico na Evolution API).
              </p>
            </div>
            <div>
              <Label className="text-xs text-slate-300">Número do chip</Label>
              <Input
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                placeholder="5567999999999"
                className="h-9 text-sm bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 font-mono"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Com DDI 55. Necessário para gerar o código de pareamento (alternativa ao QR).
              </p>
            </div>
            <div>
              <Label className="text-xs text-slate-300">Setor</Label>
              <Input
                value={setor}
                onChange={(e) => setSetor(e.target.value)}
                placeholder="ex: Financeiro, Suporte, Vendas"
                className="h-9 text-sm bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
              />
            </div>
            <div>
              <Label className="text-xs text-slate-300">Finalidade</Label>
              <Select
                value={finalidade}
                onValueChange={(v) => setFinalidade(v as FinalidadeInstancia)}
              >
                <SelectTrigger className="h-9 text-sm bg-[#0B0C11] border-[#222736] text-slate-100">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                  {FINALIDADES.map((f) => (
                    <SelectItem key={f.value} value={f.value} className="text-xs text-slate-200">
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={padrao}
                onChange={(e) => setPadrao(e.target.checked)}
                className="accent-[#D4AF37] rounded"
              />
              Usar como padrão da régua de cobrança
            </label>
            <Button
              onClick={handleCriar}
              disabled={salvando}
              className="w-full bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 text-xs h-9 font-semibold"
            >
              {salvando ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <Plus className="h-4 w-4 mr-1.5" />
              )}
              Criar e gerar QR
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: QR code */}
      <Dialog open={!!qrInst} onOpenChange={(o) => !o && fecharQr()}>
        <DialogContent className="max-w-sm bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-100">
              <QrCode className="h-5 w-5 text-[#D4AF37]" />
              Conectar {qrInst?.nome}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-center">
            {qrStatus === 'conectada' ? (
              <div className="py-6">
                <CheckCircle2 className="h-14 w-14 text-emerald-400 mx-auto" />
                <p className="text-sm font-medium text-emerald-300 mt-2">
                  Instância conectada com sucesso!
                </p>
              </div>
            ) : qrCarregando ? (
              <div className="py-6 flex flex-col items-center gap-2">
                <Loader2 className="h-8 w-8 animate-spin text-[#D4AF37]" />
                <p className="text-xs text-slate-400">Gerando QR code...</p>
              </div>
            ) : qrImg ? (
              <>
                <img
                  src={qrImg}
                  alt="QR Code WhatsApp"
                  className="mx-auto rounded-lg border border-slate-700 p-2 bg-white max-h-56 object-contain"
                />
                <p className="text-xs text-slate-400">
                  WhatsApp → Aparelhos conectados → Conectar aparelho
                </p>
                {pairingCode && (
                  <div className="rounded-lg bg-[#0B0C11] border border-[#222736] p-2">
                    <p className="text-[11px] text-slate-400">Ou digite o código no celular:</p>
                    <p className="text-lg font-bold tracking-widest text-[#D4AF37]">
                      {pairingCode}
                    </p>
                  </div>
                )}
                <p className="text-[11px] text-amber-400 flex items-center justify-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> O QR expira em ~1 minuto. Use &quot;Novo
                  QR&quot; se expirar.
                </p>
              </>
            ) : (
              <div className="py-6">
                <AlertTriangle className="h-10 w-10 text-amber-400 mx-auto" />
                <p className="text-xs text-slate-400 mt-2">
                  Não foi possível gerar o QR agora. Tente &quot;Novo QR&quot; em alguns segundos.
                </p>
              </div>
            )}
            <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  qrStatus === 'conectada' ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse',
                )}
              />
              Status: {statusInfo(qrStatus).label}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 h-9 text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
                onClick={handleNovoQr}
                disabled={qrCarregando}
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1" /> Novo QR
              </Button>
              <Button
                variant="outline"
                className="flex-1 h-9 text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
                onClick={fecharQr}
              >
                <X className="h-3.5 w-3.5 mr-1" /> Fechar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: teste de envio */}
      <Dialog open={!!testeInst} onOpenChange={(o) => !o && setTesteInst(null)}>
        <DialogContent className="max-w-sm bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-100">
              <Send className="h-5 w-5 text-[#D4AF37]" />
              Testar {testeInst?.nome}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs text-slate-300">Número de destino (com DDD)</Label>
              <Input
                value={testeNumero}
                onChange={(e) => setTesteNumero(e.target.value)}
                placeholder="67999999999"
                className="h-9 text-sm bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 font-mono"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                A mensagem de teste será enviada por esta instância.
              </p>
            </div>
            <Button
              onClick={handleTeste}
              disabled={testando || !testeNumero.trim()}
              className="w-full bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 text-xs h-9 font-semibold"
            >
              {testando ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <Send className="h-4 w-4 mr-1.5" />
              )}
              Enviar teste
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
