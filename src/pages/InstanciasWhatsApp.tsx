import { Link } from 'react-router-dom'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { InstanciasWhatsAppTab } from '@/components/InstanciasWhatsAppTab'

export default function InstanciasWhatsAppPage() {
  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Barra de atalho/navegação de contexto */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 px-4 rounded-xl border border-[#E5E9F0] shadow-2xs">
        <div className="flex items-center gap-2">
          <Link to="/configuracoes?tab=whatsapp">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-8 border-[#E5E9F0] text-slate-600 hover:bg-slate-100 flex items-center gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Voltar para Configurações</span>
            </Button>
          </Link>
          <span className="text-slate-300">|</span>
          <span className="text-xs text-slate-500">
            Acessível em{' '}
            <strong className="text-slate-700">Configurações &rarr; Instâncias WhatsApp</strong>
          </span>
        </div>

        <Link to="/configuracoes?tab=whatsapp">
          <Button
            variant="ghost"
            size="sm"
            className="text-xs h-8 text-[#0F4C81] hover:bg-blue-50 flex items-center gap-1"
          >
            <span>Abrir aba em Configurações</span>
            <ExternalLink className="h-3 w-3" />
          </Button>
        </Link>
      </div>

      {/* Conteúdo de gerenciamento de instâncias */}
      <InstanciasWhatsAppTab mostrarCabecalhoCompleto />
    </div>
  )
}
