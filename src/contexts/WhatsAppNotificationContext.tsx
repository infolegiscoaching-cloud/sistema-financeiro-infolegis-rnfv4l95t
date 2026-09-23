import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { WhatsAppNotificationToast } from '@/components/WhatsAppNotificationToast'
import type { CobrancaHistoricoItem } from '@/types/financeiro'

export interface WhatsAppNotificationData {
  id: string
  titulo: string
  previa: string
  horario?: string
  iconeTipo?: 'devedor' | 'secretaria' | 'sistema'
  iniciais?: string
  onClick?: () => void
  duracaoMs?: number
}

interface WhatsAppNotificationContextType {
  notificar: (dados: Omit<WhatsAppNotificationData, 'id'>) => string
  removerNotificacao: (id: string) => void
  limparTodas: () => void
}

const WhatsAppNotificationContext = createContext<WhatsAppNotificationContextType>({
  notificar: () => '',
  removerNotificacao: () => {},
  limparTodas: () => {},
})

export const useWhatsAppNotification = () => useContext(WhatsAppNotificationContext)

export const WhatsAppNotificationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [notificacoes, setNotificacoes] = useState<WhatsAppNotificationData[]>([])
  const navigate = useNavigate()

  const removerNotificacao = useCallback((id: string) => {
    setNotificacoes((prev) => prev.filter((n) => n.id !== id))
  }, [])

  const limparTodas = useCallback(() => {
    setNotificacoes([])
  }, [])

  const notificar = useCallback((dados: Omit<WhatsAppNotificationData, 'id'>) => {
    const id = `wanotif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    const nova: WhatsAppNotificationData = {
      ...dados,
      id,
    }
    setNotificacoes((prev) => [nova, ...prev.slice(0, 4)]) // máx 5 empilhadas
    return id
  }, [])

  // 1. Ouvinte Realtime na coleção `cobrancas_historico` do PocketBase
  useEffect(() => {
    let unsubscribed = false

    const setupSubscription = async () => {
      try {
        await pb.collection('cobrancas_historico').subscribe('*', (e) => {
          if (unsubscribed) return
          const record = e.record as unknown as CobrancaHistoricoItem

          // Notifica quando há criação ou atualização com resposta do devedor ou novo envio de cobrança
          if (e.action === 'create' || e.action === 'update') {
            const temResposta = Boolean(record.resposta_devedor && record.resposta_devedor.trim())
            const textoExibicao = temResposta
              ? `Resposta: "${record.resposta_devedor}"`
              : record.teor_mensagem
                ? `Mensagem: "${record.teor_mensagem}"`
                : 'Nova movimentação no histórico de cobrança.'

            const nomeDevedor =
              record.devedor_nome ||
              record.expand?.devedor?.nome ||
              record.devedor ||
              'Devedor / Cobrança'

            notificar({
              titulo: temResposta ? `Resposta de ${nomeDevedor}` : `Cobrança: ${nomeDevedor}`,
              previa: textoExibicao,
              iconeTipo: 'devedor',
              iniciais: nomeDevedor.slice(0, 2).toUpperCase(),
              duracaoMs: 8000,
              onClick: () => {
                // Ao clicar, direciona para a página de Devedores
                navigate('/devedores')
              },
            })
          }
        })
      } catch (err) {
        // Ignora silenciosamente se o realtime não estiver ativo ou sem auth
        console.debug('Erro ao subscrever em cobrancas_historico:', err)
      }
    }

    setupSubscription()

    return () => {
      unsubscribed = true
      try {
        pb.collection('cobrancas_historico').unsubscribe('*')
      } catch {
        /* ignore */
      }
    }
  }, [navigate, notificar])

  // 2. Ouvinte de evento customizado para respostas da Secretária Infolegis
  useEffect(() => {
    const handleSecretariaNotificacao = (
      event: CustomEvent<{ titulo?: string; previa: string; conversaId?: string }>,
    ) => {
      const { titulo, previa } = event.detail || {}
      notificar({
        titulo: titulo || 'Secretária Infolegis',
        previa: previa || 'Nova resposta da Secretária pronta.',
        iconeTipo: 'secretaria',
        iniciais: 'SI',
        duracaoMs: 7000,
        onClick: () => {
          window.dispatchEvent(new CustomEvent('abrir-secretaria-infolegis'))
        },
      })
    }

    window.addEventListener(
      'notificacao-secretaria-infolegis',
      handleSecretariaNotificacao as EventListener,
    )

    return () => {
      window.removeEventListener(
        'notificacao-secretaria-infolegis',
        handleSecretariaNotificacao as EventListener,
      )
    }
  }, [notificar])

  return (
    <WhatsAppNotificationContext.Provider value={{ notificar, removerNotificacao, limparTodas }}>
      {children}

      {/* Container fixo no canto inferior direito para os toasts tipo WhatsApp (empilhável flex-col-reverse) */}
      <div
        className="fixed bottom-4 right-4 z-50 flex flex-col-reverse gap-2 pointer-events-none max-w-[calc(100vw-2rem)]"
        aria-live="polite"
        aria-label="Notificações WhatsApp"
      >
        {notificacoes.map((item) => (
          <WhatsAppNotificationToast
            key={item.id}
            id={item.id}
            titulo={item.titulo}
            previa={item.previa}
            horario={item.horario}
            iconeTipo={item.iconeTipo}
            iniciais={item.iniciais}
            duracaoMs={item.duracaoMs}
            onClick={item.onClick}
            onClose={removerNotificacao}
          />
        ))}
      </div>
    </WhatsAppNotificationContext.Provider>
  )
}
