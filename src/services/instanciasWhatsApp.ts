import pb from '@/lib/pocketbase/client'

export type FinalidadeInstancia = 'cobranca' | 'atendimento' | 'vendas' | 'outro'
export type StatusInstancia = 'desconectada' | 'connecting' | 'conectada' | 'erro'

export interface InstanciaWhatsApp {
  id: string
  nome: string
  numero: string
  setor: string
  finalidade: FinalidadeInstancia
  status: StatusInstancia
  padrao_cobranca: boolean
  observacao: string
  created: string
  updated: string
}

export interface RespostaQr {
  success: boolean
  nome: string
  status: StatusInstancia
  qr: string
  pairingCode: string
  expiraEmSegundos?: number
}

export const FINALIDADES: { value: FinalidadeInstancia; label: string }[] = [
  { value: 'cobranca', label: 'Cobrança' },
  { value: 'atendimento', label: 'Atendimento' },
  { value: 'vendas', label: 'Vendas' },
  { value: 'outro', label: 'Outro' },
]

export const STATUS_INFO: Record<StatusInstancia, { label: string; cor: string }> = {
  conectada: { label: 'Conectada', cor: 'bg-emerald-100 text-emerald-700' },
  connecting: { label: 'Aguardando QR', cor: 'bg-amber-100 text-amber-700' },
  desconectada: { label: 'Desconectada', cor: 'bg-slate-200 text-slate-600' },
  erro: { label: 'Erro', cor: 'bg-rose-100 text-rose-700' },
}

export const instanciasWhatsAppService = {
  async listar(): Promise<InstanciaWhatsApp[]> {
    try {
      const res = await pb.send<{ success: boolean; instancias: InstanciaWhatsApp[] }>(
        '/backend/v1/whatsapp/instancias',
        { method: 'GET' },
      )
      return res.instancias || []
    } catch (err) {
      console.warn('Erro ao listar instâncias WhatsApp:', err)
      return []
    }
  },

  async criar(data: {
    nome: string
    numero: string
    setor?: string
    finalidade: FinalidadeInstancia
    padrao_cobranca?: boolean
    observacao?: string
  }): Promise<{ success: boolean; id?: string; message?: string; error?: string }> {
    return await pb.send('/backend/v1/whatsapp/instancias', { method: 'POST', body: data })
  },

  async obterQr(id: string): Promise<RespostaQr> {
    return await pb.send<RespostaQr>(`/backend/v1/whatsapp/instancias/${id}/qr`, { method: 'GET' })
  },

  async sincronizarStatus(
    id: string,
  ): Promise<{ success: boolean; nome: string; status: StatusInstancia }> {
    return await pb.send(`/backend/v1/whatsapp/instancias/${id}/status`, { method: 'GET' })
  },

  async reconectar(
    id: string,
  ): Promise<{ success: boolean; qr: string; pairingCode: string; aviso?: string }> {
    return await pb.send(`/backend/v1/whatsapp/instancias/${id}/conectar`, {
      method: 'POST',
      body: {},
    })
  },

  async remover(id: string): Promise<{ success: boolean; message?: string; error?: string }> {
    return await pb.send(`/backend/v1/whatsapp/instancias/${id}`, { method: 'DELETE' })
  },

  async enviarDireto(data: {
    numero: string
    texto: string
    instancia?: string
  }): Promise<{ success: boolean; instancia?: string; message?: string; error?: string }> {
    return await pb.send('/backend/v1/whatsapp/enviar', { method: 'POST', body: data })
  },

  async enviarTeste(
    id: string,
    numero: string,
    texto?: string,
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return await pb.send(`/backend/v1/whatsapp/instancias/${id}/teste`, {
      method: 'POST',
      body: { numero, texto },
    })
  },
}
