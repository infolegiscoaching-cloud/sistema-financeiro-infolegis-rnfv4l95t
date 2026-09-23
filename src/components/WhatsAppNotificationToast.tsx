import React, { useEffect } from 'react'
import { X, MessageCircle, ExternalLink, UserCheck, Bot } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface WhatsAppNotificationToastProps {
  id: string
  titulo: string
  previa: string
  horario?: string
  avatarUrl?: string
  iniciais?: string
  iconeTipo?: 'devedor' | 'secretaria' | 'sistema'
  onClick?: () => void
  onClose: (id: string) => void
  duracaoMs?: number // padrão 7000ms (7s)
}

export const WhatsAppNotificationToast: React.FC<WhatsAppNotificationToastProps> = ({
  id,
  titulo,
  previa,
  horario,
  iniciais,
  iconeTipo = 'devedor',
  onClick,
  onClose,
  duracaoMs = 7000,
}) => {
  useEffect(() => {
    if (duracaoMs <= 0) return
    const timer = setTimeout(() => {
      onClose(id)
    }, duracaoMs)
    return () => clearTimeout(timer)
  }, [id, duracaoMs, onClose])

  const horaFormatada =
    horario ||
    new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    })

  const iniciaisCalculadas =
    iniciais ||
    titulo
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() ||
    'WS'

  return (
    <div
      role="alert"
      className={cn(
        'group relative w-full sm:w-[380px] bg-white rounded-2xl border border-emerald-200/80 shadow-2xl p-3.5 transition-all duration-300',
        'hover:shadow-emerald-950/15 hover:border-emerald-400 cursor-pointer animate-in fade-in slide-in-from-bottom-5',
        'pointer-events-auto',
      )}
      onClick={() => {
        if (onClick) onClick()
      }}
    >
      {/* Barra superior de destaque verde WhatsApp */}
      <div className="absolute top-0 left-4 right-4 h-1 bg-gradient-to-r from-emerald-500 via-teal-500 to-[#0F4C81] rounded-full" />

      <div className="flex items-start gap-3 pt-1">
        {/* Avatar estilo WhatsApp */}
        <div className="relative shrink-0">
          <div
            className={cn(
              'h-11 w-11 rounded-full flex items-center justify-center font-bold text-xs shadow-inner',
              iconeTipo === 'secretaria'
                ? 'bg-gradient-to-tr from-[#0F4C81] to-[#00A3A1] text-white'
                : 'bg-emerald-600 text-white',
            )}
          >
            {iconeTipo === 'secretaria' ? (
              <UserCheck className="h-5 w-5 text-white" />
            ) : iconeTipo === 'sistema' ? (
              <Bot className="h-5 w-5 text-white" />
            ) : (
              <span>{iniciaisCalculadas}</span>
            )}
          </div>
          {/* Badge WhatsApp indicador no avatar */}
          <div className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-[#25D366] text-white flex items-center justify-center border-2 border-white shadow-xs">
            <MessageCircle className="h-2.5 w-2.5 fill-current" />
          </div>
        </div>

        {/* Conteúdo textual */}
        <div className="flex-1 min-w-0 pr-4">
          <div className="flex items-center justify-between gap-1 mb-0.5">
            <h4 className="text-xs font-bold text-slate-900 truncate tracking-tight">{titulo}</h4>
            <span className="text-[10px] text-slate-400 shrink-0 font-medium">{horaFormatada}</span>
          </div>

          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed break-words font-normal">
            {previa}
          </p>

          <div className="mt-1.5 flex items-center gap-1 text-[10px] font-semibold text-emerald-700 opacity-90 group-hover:opacity-100 group-hover:text-emerald-800 transition-colors">
            <span>Clique para abrir</span>
            <ExternalLink className="h-2.5 w-2.5 inline" />
          </div>
        </div>

        {/* Botão de fechar */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onClose(id)
          }}
          className="text-slate-400 hover:text-slate-700 p-1 -mr-1 -mt-1 rounded-full hover:bg-slate-100 transition-colors"
          title="Fechar notificação"
          aria-label="Fechar notificação"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

export default WhatsAppNotificationToast
