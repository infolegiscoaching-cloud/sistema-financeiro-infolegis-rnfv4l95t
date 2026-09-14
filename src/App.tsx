import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/contexts/AuthContext'
import { MonthFilterProvider } from '@/contexts/MonthFilterContext'
import { ConfiguracoesProvider } from '@/contexts/ConfiguracoesContext'
import ProtectedRoute from '@/components/ProtectedRoute'
import Layout from '@/components/Layout'

import DashboardExecutivo from '@/pages/DashboardExecutivo'
import Index from '@/pages/Index'
import ContasPagar from '@/pages/ContasPagar'
import ContasReceber from '@/pages/ContasReceber'
import ContasEmAtraso from '@/pages/ContasEmAtraso'
import Contas from '@/pages/Contas'
import Turmas from '@/pages/Turmas'
import Alunos from '@/pages/Alunos'
import Clientes from '@/pages/Clientes'
import Fornecedores from '@/pages/Fornecedores'
import Colaboradores from '@/pages/Colaboradores'
import Vales from '@/pages/Vales'
import Comissoes from '@/pages/Comissoes'
import RelatorioComissoes from '@/pages/RelatorioComissoes'
import PLR from '@/pages/PLR'
import Recibos from '@/pages/Recibos'
import Relatorios from '@/pages/Relatorios'
import Conciliacao from '@/pages/Conciliacao'
import Configuracoes from '@/pages/Configuracoes'
import Devedores from '@/pages/Devedores'
import ImportarDados from '@/pages/ImportarDados'
import RelatorioTurma from '@/pages/RelatorioTurma'
import Login from '@/pages/Login'
import Cadastro from '@/pages/Cadastro'
import NotFound from '@/pages/NotFound'

const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <ConfiguracoesProvider>
        <MonthFilterProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <Routes>
              {/* Rotas Públicas */}
              <Route path="/login" element={<Login />} />
              <Route path="/cadastro" element={<Cadastro />} />

              {/* Rotas Protegidas dentro do Layout Corporativo */}
              <Route element={<ProtectedRoute />}>
                <Route element={<Layout />}>
                  <Route path="/" element={<DashboardExecutivo />} />
                  <Route path="/painel" element={<Index />} />
                  <Route path="/contas-pagar" element={<ContasPagar />} />
                  <Route path="/contas-receber" element={<ContasReceber />} />
                  <Route path="/cobrancas" element={<ContasEmAtraso />} />
                  <Route
                    path="/recebimentos-atrasados"
                    element={<Navigate to="/cobrancas" replace />}
                  />
                  <Route path="/devedores" element={<Devedores />} />
                  <Route
                    path="/inadimplentes"
                    element={<Navigate to="/devedores?tab=inadimplentes" replace />}
                  />
                  <Route path="/relatorio-turma" element={<RelatorioTurma />} />
                  <Route path="/turmas" element={<Turmas />} />
                  <Route path="/alunos" element={<Alunos />} />
                  <Route path="/contas" element={<Contas />} />
                  <Route path="/conciliacao" element={<Conciliacao />} />
                  <Route path="/clientes" element={<Clientes />} />
                  <Route path="/fornecedores" element={<Fornecedores />} />
                  <Route path="/colaboradores" element={<Colaboradores />} />
                  <Route path="/vales" element={<Vales />} />
                  <Route path="/comissoes" element={<Comissoes />} />
                  <Route path="/relatorio-comissoes" element={<RelatorioComissoes />} />
                  <Route path="/plr" element={<PLR />} />
                  <Route path="/recibos" element={<Recibos />} />
                  <Route path="/relatorios" element={<Relatorios />} />
                  <Route path="/importar-dados" element={<ImportarDados />} />
                  <Route path="/configuracoes" element={<Configuracoes />} />
                </Route>
              </Route>

              {/* Fallback 404 */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </TooltipProvider>
        </MonthFilterProvider>
      </ConfiguracoesProvider>
    </AuthProvider>
  </BrowserRouter>
)

export default App
