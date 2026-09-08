import { useState, useEffect, useRef, useCallback } from 'react'
import {
  classificacoesService,
  sugerirClassificacao,
  type ResultadoSugestao,
} from '@/services/classificacaoInteligente'
import type { ClassificacaoAprendida, Setor, CursoEspecifico } from '@/types/financeiro'
import { useAuth } from '@/contexts/AuthContext'
import { useRealtime } from '@/hooks/use-realtime'

interface UseClassificacaoInteligenteProps {
  descricao: string
  setorAtual: Setor
  cursoAtual?: CursoEspecifico | string
  origemLancamento: 'pagar' | 'receber'
  onAplicarSugestao: (sugestao: { setor: Setor; curso?: CursoEspecifico }) => void
  ativo?: boolean // se deve sugerir automaticamente (ex: só em novos cadastros)
}

export function useClassificacaoInteligente({
  descricao,
  setorAtual,
  cursoAtual,
  origemLancamento,
  onAplicarSugestao,
  ativo = true,
}: UseClassificacaoInteligenteProps) {
  const { user } = useAuth()
  const [classificacoesAprendidas, setClassificacoesAprendidas] = useState<
    ClassificacaoAprendida[]
  >([])
  const [sugestaoAtual, setSugestaoAtual] = useState<ResultadoSugestao | null>(null)
  const [sugestaoFoiAplicada, setSugestaoFoiAplicada] = useState(false)
  const [usuarioAlterouManualmente, setUsuarioAlterouManualmente] = useState(false)

  // Guarda a última sugestão dada para saber se houve correção ao salvar
  const ultimaSugestaoDadaRef = useRef<ResultadoSugestao | null>(null)
  const sugestaoJaPreenchidaParaTextoRef = useRef<string>('')

  // Carrega base de aprendizado do banco
  const carregarAprendizado = useCallback(async () => {
    const records = await classificacoesService.listar()
    setClassificacoesAprendidas(records)
  }, [])

  useEffect(() => {
    carregarAprendizado()
  }, [carregarAprendizado])

  // Atualização em tempo real quando houver novas classificações aprendidas
  useRealtime<ClassificacaoAprendida>('classificacoes_aprendidas', () => {
    carregarAprendizado()
  })

  // Debounce e análise do texto digitado
  useEffect(() => {
    if (!ativo) {
      setSugestaoAtual(null)
      return
    }

    const timer = setTimeout(() => {
      const resultado = sugerirClassificacao(descricao, classificacoesAprendidas)

      if (resultado) {
        setSugestaoAtual(resultado)
        ultimaSugestaoDadaRef.current = resultado

        // Preenche automaticamente o formulário se o usuário ainda não editou manualmente
        // ou se a sugestão for diferente do setor atualmente selecionado
        const textoDescricao = descricao.trim().toLowerCase()
        if (
          !usuarioAlterouManualmente ||
          sugestaoJaPreenchidaParaTextoRef.current !== textoDescricao
        ) {
          sugestaoJaPreenchidaParaTextoRef.current = textoDescricao
          setSugestaoFoiAplicada(true)
          onAplicarSugestao({
            setor: resultado.setor,
            curso: resultado.curso,
          })
        }
      } else {
        setSugestaoAtual(null)
        setSugestaoFoiAplicada(false)
      }
    }, 280) // Pequeno debounce fluido

    return () => clearTimeout(timer)
  }, [descricao, classificacoesAprendidas, ativo, usuarioAlterouManualmente, onAplicarSugestao])

  // Reseta o estado quando o formulário é limpo ou reiniciado
  const resetarSugestao = useCallback(() => {
    setSugestaoAtual(null)
    setSugestaoFoiAplicada(false)
    setUsuarioAlterouManualmente(false)
    ultimaSugestaoDadaRef.current = null
    sugestaoJaPreenchidaParaTextoRef.current = ''
  }, [])

  // Chamado quando o usuário escolhe manualmente um setor diferente no select
  const marcarAlteracaoManual = useCallback(
    (novoSetor: Setor, novoCurso?: CursoEspecifico) => {
      setUsuarioAlterouManualmente(true)
      if (sugestaoAtual && sugestaoAtual.setor !== novoSetor) {
        setSugestaoFoiAplicada(false)
      }
    },
    [sugestaoAtual],
  )

  /**
   * Chamado ao salvar o formulário:
   * Verifica se o setor/curso final escolhido pelo usuário é DIFERENTE da sugestão feita
   * (ou se o usuário escolheu um setor para uma descrição que antes não tinha classificação).
   * Grava na coleção 'classificacoes_aprendidas' para aprender no futuro.
   */
  const aprenderComSalvamento = useCallback(
    async (descricaoSalva: string, setorEscolhido: Setor, cursoEscolhido?: string | null) => {
      const descTrim = descricaoSalva.trim()
      if (!descTrim) return

      const sugestaoPrevia = ultimaSugestaoDadaRef.current

      // Aprendizado acontece quando:
      // 1. O sistema sugeriu algo e o usuário trocou (sugestaoPrevia.setor !== setorEscolhido)
      // 2. Ou para reforçar a escolha do usuário se houve alteração manual
      const houveDivergencia =
        sugestaoPrevia &&
        (sugestaoPrevia.setor !== setorEscolhido ||
          (sugestaoPrevia.curso && cursoEscolhido && sugestaoPrevia.curso !== cursoEscolhido))

      const foiAjustadoManualmente = usuarioAlterouManualmente && houveDivergencia

      if (foiAjustadoManualmente || (houveDivergencia && sugestaoPrevia)) {
        await classificacoesService.salvarCorrecao({
          descricao: descTrim,
          setor: setorEscolhido,
          curso: cursoEscolhido,
          origem_lancamento: origemLancamento,
          userId: user?.id || null,
        })
        await carregarAprendizado()
      }
    },
    [origemLancamento, user?.id, usuarioAlterouManualmente, carregarAprendizado],
  )

  return {
    sugestaoAtual,
    sugestaoFoiAplicada,
    resetarSugestao,
    marcarAlteracaoManual,
    aprenderComSalvamento,
  }
}
