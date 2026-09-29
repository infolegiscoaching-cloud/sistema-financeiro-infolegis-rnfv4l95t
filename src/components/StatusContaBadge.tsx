import React from 'react'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, AlertTriangle, Clock, Handshake } from 'lucide-react'
import { obterStatusConta, TipoContaFinanceira, StatusContaInfo } from '@/utils/statusConta'
import { cn } from '@/lib/utils'

export interface StatusContaBadgeProps {
  status?: string | null
  dataVencimento?: string | null
  tipo: TipoContaFinanceira
  className?: string
  dataBase?: Date
  showIcon?: boolean
}

export function StatusContaBadge({
  status,
  dataVencimento,
  tipo,
  className,
  dataBase,
  showIcon = true,
}: StatusContaBadgeProps) {
  const info: StatusContaInfo = obterStatusConta({
    status,
    dataVencimento,
    tipo,
    dataBase,
  })

  const renderIcone = () => {
    if (!showIcon) return null

    switch (info.icone) {
      case 'CheckCircle2':
        return <CheckCircle2 className={cn('h-3 w-3 shrink-0 mr-1', info.corIcone)} />
      case 'AlertTriangle':
        return <AlertTriangle className={cn('h-3 w-3 shrink-0 mr-1', info.corIcone)} />
      case 'Handshake':
        return <Handshake className={cn('h-3 w-3 shrink-0 mr-1', info.corIcone)} />
      case 'Clock':
      default:
        return <Clock className={cn('h-3 w-3 shrink-0 mr-1', info.corIcone)} />
    }
  }

  return (
    <Badge
      variant="outline"
      className={cn(
        'text-[10px] font-semibold gap-1 py-0 px-2 border inline-flex items-center',
        info.badgeClass,
        className,
      )}
      title={
        info.situacao === 'renegociada'
          ? 'Conta original substituída por Acordo de Renegociação (RENEG)'
          : undefined
      }
    >
      {renderIcone()}
      <span>{info.label}</span>
    </Badge>
  )
}
