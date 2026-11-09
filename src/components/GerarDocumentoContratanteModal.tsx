import { useState, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { FileText, Printer, UserCheck, CheckCircle2, AlertTriangle, Building } from 'lucide-react'
import type { Aluno, ContaReceber } from '@/types/financeiro'
import type { GrupoContratante } from '@/services/cobrancasContratantes'
import { gerarHtmlTermoBoletos, gerarHtmlContrato, gerarHtmlFicha } from '@/lib/documentosMatricula'
import { imprimirHtml } from '@/lib/impressaoDocumento'
import { useToast } from '@/hooks/use-toast'

export interface GerarDocumentoContratanteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  grupo: GrupoContratante | null
  alunosCompletos: Aluno[]
}

export function GerarDocumentoContratanteModal({
  open,
  onOpenChange,
  grupo,
  alunosCompletos,
}: GerarDocumentoContratanteModalProps) {
  const { toast } = useToast()

  // Se tiver mais de um aluno vinculado, permite selecionar qual aluno é o beneficiário da emissão
  const [alunoSelecionadoId, setAlunoSelecionadoId] = useState<string>('')
  const [tipoDocumento, setTipoDocumento] = useState<'termo_boletos' | 'contrato' | 'ficha'>(
    'termo_boletos',
  )
  const [imprimindo, setImprimindo] = useState(false)

  // Aluno alvo
  const alunoAlvo = useMemo(() => {
    if (!grupo || grupo.alunos.length === 0) return null
    const idDesejado = alunoSelecionadoId || grupo.alunos[0].id
    return alunosCompletos.find((a) => a.id === idDesejado) || null
  }, [grupo, alunoSelecionadoId, alunosCompletos])

  // Parcelas do aluno para o termo de boletos
  const parcelasAluno = useMemo(() => {
    if (!alunoAlvo) return []
    // Se o grupo tiver cobranças associadas, podemos usar essas ou as geradas do valor do aluno
    const cobrancasDoAluno = (grupo?.cobrancas || []).filter(
      (c) => c.alunoId === alunoAlvo.id || (!c.alunoId && grupo?.alunos.length === 1),
    )

    if (cobrancasDoAluno.length > 0) {
      return cobrancasDoAluno.map((c, idx) => ({
        numero: idx + 1,
        vencimento: c.conta.data_vencimento
          ? new Date(c.conta.data_vencimento).toLocaleDateString('pt-BR')
          : '—',
        valor: Number(c.conta.valor || 0),
        paga: c.conta.status === 'recebido',
      }))
    }

    // Fallback calculado pelo número de parcelas
    const num = alunoAlvo.numero_parcelas || 1
    const vParc = Number(alunoAlvo.valor || 0) / (num || 1)
    return Array.from({ length: num }, (_, i) => ({
      numero: i + 1,
      vencimento: 'A definir',
      valor: vParc,
      paga: false,
    }))
  }, [alunoAlvo, grupo])

  const contasReceberDoAluno: ContaReceber[] = useMemo(() => {
    if (!alunoAlvo || !grupo) return []
    return grupo.cobrancas
      .filter((c) => c.alunoId === alunoAlvo.id || (!c.alunoId && grupo.alunos.length === 1))
      .map((c) => c.conta)
  }, [alunoAlvo, grupo])

  const handleImprimir = async () => {
    if (!alunoAlvo) {
      toast({
        title: 'Selecione um aluno',
        description: 'É necessário selecionar o aluno beneficiário para emitir o documento.',
        variant: 'destructive',
      })
      return
    }

    try {
      setImprimindo(true)
      let html = ''
      let titulo = ''

      if (tipoDocumento === 'termo_boletos') {
        html = gerarHtmlTermoBoletos(alunoAlvo, parcelasAluno, contasReceberDoAluno)
        titulo = `Termo_Boletos_${grupo?.nomeContratante || alunoAlvo.nome}`
      } else if (tipoDocumento === 'contrato') {
        html = gerarHtmlContrato(alunoAlvo, parcelasAluno, contasReceberDoAluno)
        titulo = `Contrato_${grupo?.nomeContratante || alunoAlvo.nome}`
      } else {
        html = gerarHtmlFicha(alunoAlvo, parcelasAluno)
        titulo = `Ficha_Cadastral_${grupo?.nomeContratante || alunoAlvo.nome}`
      }

      await imprimirHtml(html, titulo)
      toast({
        title: 'Documento gerado com sucesso',
        description: `O documento foi gerado com os dados do contratante: ${grupo?.nomeContratante}.`,
      })
    } catch (err) {
      toast({
        title: 'Erro ao gerar documento',
        description: err instanceof Error ? err.message : 'Falha na emissão.',
        variant: 'destructive',
      })
    } finally {
      setImprimindo(false)
    }
  }

  if (!grupo) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-zinc-900 border-zinc-800 text-zinc-100">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl text-amber-400 font-semibold">
            <FileText className="w-5 h-5" />
            Gerar Documento / Carnê de Boletos
          </DialogTitle>
          <DialogDescription className="text-zinc-400">
            Emissão oficial garantindo os dados do responsável financeiro como contratante e o aluno
            como beneficiário.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Card do Contratante */}
          <div className="p-3.5 rounded-lg bg-zinc-950 border border-amber-500/30">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-400/90 flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5" />
                Dados do Contratante (Responsável Financeiro)
              </span>
              <Badge variant="outline" className="border-amber-500/40 text-amber-300 text-[11px]">
                {grupo.tipoContratante === 'responsavel'
                  ? 'Responsável de Dependente'
                  : 'Aluno Próprio'}
              </Badge>
            </div>
            <p className="text-base font-bold text-zinc-100">{grupo.nomeContratante}</p>
            <div className="grid grid-cols-2 gap-2 mt-1.5 text-xs text-zinc-400">
              <p>
                <span className="text-zinc-500">CPF:</span>{' '}
                <strong className="text-zinc-300 font-mono">{grupo.cpfContratante || '—'}</strong>
              </p>
              <p>
                <span className="text-zinc-500">Telefone:</span>{' '}
                <strong className="text-zinc-300">{grupo.telefoneContratante || '—'}</strong>
              </p>
              <p className="col-span-2">
                <span className="text-zinc-500">Endereço:</span>{' '}
                <strong className="text-zinc-300">{grupo.enderecoContratante || '—'}</strong>
              </p>
            </div>
          </div>

          {/* Seleção do Aluno Beneficiário */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-amber-400" />
              Aluno Beneficiário Vinculado:
            </label>
            {grupo.alunos.length > 1 ? (
              <Select
                value={alunoSelecionadoId || grupo.alunos[0].id}
                onValueChange={setAlunoSelecionadoId}
              >
                <SelectTrigger className="bg-zinc-950 border-zinc-800 text-zinc-100">
                  <SelectValue placeholder="Selecione o aluno beneficiário" />
                </SelectTrigger>
                <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-100">
                  {grupo.alunos.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.nome} — {a.cursoNome || 'Curso'} ({a.turmaNome || 'Turma'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                readOnly
                value={`${grupo.alunos[0]?.nome || ''} — ${grupo.alunos[0]?.cursoNome || 'Curso'}`}
                className="bg-zinc-950 border-zinc-800 text-zinc-200 cursor-default"
              />
            )}
          </div>

          {/* Tipo de Documento */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300">Tipo de Documento:</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setTipoDocumento('termo_boletos')}
                className={`p-3 rounded-lg border text-left transition-all ${
                  tipoDocumento === 'termo_boletos'
                    ? 'bg-amber-500/10 border-amber-500/60 text-amber-300 font-semibold'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="text-sm">Termo de Boletos</div>
                <div className="text-[11px] text-zinc-500 font-normal mt-0.5">
                  Carnê com identificadores e vencimentos
                </div>
              </button>
              <button
                type="button"
                onClick={() => setTipoDocumento('contrato')}
                className={`p-3 rounded-lg border text-left transition-all ${
                  tipoDocumento === 'contrato'
                    ? 'bg-amber-500/10 border-amber-500/60 text-amber-300 font-semibold'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="text-sm">Contrato de Serviço</div>
                <div className="text-[11px] text-zinc-500 font-normal mt-0.5">
                  Cláusulas com Contratante e Beneficiário
                </div>
              </button>
              <button
                type="button"
                onClick={() => setTipoDocumento('ficha')}
                className={`p-3 rounded-lg border text-left transition-all ${
                  tipoDocumento === 'ficha'
                    ? 'bg-amber-500/10 border-amber-500/60 text-amber-300 font-semibold'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="text-sm">Ficha Cadastral</div>
                <div className="text-[11px] text-zinc-500 font-normal mt-0.5">
                  Ficha completa da matrícula
                </div>
              </button>
            </div>
          </div>

          {/* Aviso de conformidade legal */}
          <div className="flex items-start gap-2 p-2.5 rounded-md bg-amber-950/20 border border-amber-800/40 text-amber-300/90 text-xs">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
            <span>
              O documento impresso conterá <strong>{grupo.nomeContratante}</strong> no cabeçalho e
              assinatura como <strong>Contratante / Responsável Financeiro</strong>, e o aluno{' '}
              <strong>{alunoAlvo?.nome}</strong> expressamente qualificado como{' '}
              <strong>Beneficiário</strong>.
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-4 border-t border-zinc-800">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="text-zinc-400 hover:text-zinc-100"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleImprimir}
            disabled={imprimindo || !alunoAlvo}
            className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-zinc-950 font-bold gap-2"
          >
            <Printer className="w-4 h-4" />
            {imprimindo ? 'Gerando Documento...' : 'Visualizar / Imprimir'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
