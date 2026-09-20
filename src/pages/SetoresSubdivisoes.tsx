import { FolderTree } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { SetoresSubdivisoesTab } from '@/components/SetoresSubdivisoesTab'

export default function SetoresSubdivisoesPage() {
  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header da Página */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shrink-0">
            <FolderTree className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-[#1F3864]">Setores e Subdivisões</h2>
              <Badge className="bg-[#0F4C81]/10 text-[#0F4C81] border border-[#0F4C81]/20 text-[10px] font-semibold">
                Configuração
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Gerencie livremente os subsetores de cada setor da empresa (Contábil, Marketing,
              Cursos e Treinamentos, Certificado Digital)
            </p>
          </div>
        </div>
      </div>

      {/* Conteúdo Principal */}
      <SetoresSubdivisoesTab />
    </div>
  )
}
