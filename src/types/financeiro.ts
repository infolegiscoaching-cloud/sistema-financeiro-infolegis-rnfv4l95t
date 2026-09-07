export type Setor = 'contabil' | 'marketing' | 'cursos_treinamentos' | 'certificado_digital'

export type StatusConta = 'pendente' | 'pago'

import type { RecordModel } from 'pocketbase'

export interface ContaPagar extends RecordModel {
  descricao: string
  setor: Setor
  valor: number
  data_vencimento: string
  status: StatusConta
}

export type TipoCliente = 'pf' | 'pj'

export interface Cliente extends RecordModel {
  nome: string
  tipo: TipoCliente
  cpf_cnpj?: string
  telefone?: string
  email?: string
  endereco?: string
  observacao?: string
}

export interface ContaReceber extends RecordModel {
  descricao: string
  setor: Setor
  origem: string
  valor: number
  data_vencimento: string
  cliente?: string
  expand?: {
    cliente?: Cliente
  }
}

export interface SetorInfo {
  id: Setor
  nome: string
  cor: string
  corBg: string
  corBadge: string
  subdivisoes: string[]
}

export const SETORES: Record<Setor, SetorInfo> = {
  contabil: {
    id: 'contabil',
    nome: 'Contábil',
    cor: '#0F4C81',
    corBg: 'bg-[#0F4C81]/10',
    corBadge: 'bg-[#0F4C81] text-white',
    subdivisoes: ['Honorários', 'Consultoria', 'Serviços Contábeis'],
  },
  marketing: {
    id: 'marketing',
    nome: 'Marketing',
    cor: '#7C3AED',
    corBg: 'bg-[#7C3AED]/10',
    corBadge: 'bg-[#7C3AED] text-white',
    subdivisoes: ['Serviços de Marketing'],
  },
  cursos_treinamentos: {
    id: 'cursos_treinamentos',
    nome: 'Cursos e Treinamentos',
    cor: '#EA580C',
    corBg: 'bg-[#EA580C]/10',
    corBadge: 'bg-[#EA580C] text-white',
    subdivisoes: [
      'Curso de Inglês',
      'Curso de Informática',
      'Empreendedorismo e Negócios',
      'Assistente Administrativo',
      'Treinamentos',
      'Palestras',
    ],
  },
  certificado_digital: {
    id: 'certificado_digital',
    nome: 'Certificado Digital',
    cor: '#059669',
    corBg: 'bg-[#059669]/10',
    corBadge: 'bg-[#059669] text-white',
    subdivisoes: ['Certificado Digital'],
  },
}

export function formatarMoeda(valor: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(valor || 0)
}

export function formatarData(dataStr: string): string {
  if (!dataStr) return '-'
  try {
    const d = new Date(dataStr)
    return d.toLocaleDateString('pt-BR', { timeZone: 'UTC' })
  } catch {
    return dataStr
  }
}
