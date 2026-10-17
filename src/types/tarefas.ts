export type StatusTarefa = 'pendente' | 'em_andamento' | 'concluida' | 'cancelada'

export interface ItemChecklist {
  id: string
  texto: string
  concluido: boolean
}

export interface Tarefa {
  id: string
  titulo: string
  descricao?: string
  setor?: string
  responsavel?: string
  data_inicio?: string
  prazo?: string
  status: StatusTarefa
  itens_checklist?: ItemChecklist[]
  created: string
  updated: string
}

export interface TarefaInput {
  titulo: string
  descricao?: string
  setor?: string
  responsavel?: string
  data_inicio?: string
  prazo?: string
  status: StatusTarefa
  itens_checklist?: ItemChecklist[]
}
