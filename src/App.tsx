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
import ReguaCobranca from '@/pages/ReguaCobranca'
import InstanciasWhatsApp from '@/pages/InstanciasWhatsApp'
import Renegociacoes from '@/pages/Renegociacoes'
import ImportarDados from '@/pages/ImportarDados'
import PrestacaoContas from '@/pages/PrestacaoContas'
import GestaoOperadores from '@/pages/GestaoOperadores'
import RelatorioTurma from '@/pages/RelatorioTurma'
import RelatorioConferencia from '@/pages/RelatorioConferencia'
import CobrancasContratante from '@/pages/CobrancasContratante'
import Login from '@/pages/Login'
import Cadastro from '@/pages/Cadastro'
import AceitarConvite from '@/pages/AceitarConvite'
import AssinarDocumento from '@/pages/AssinarDocumento'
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
              <Route path="/convite/:token" element={<AceitarConvite />} />
              <Route path="/assinar/:token" element={<AssinarDocumento />} />

              {/* Rotas Protegidas dentro do Layout Corporativo */}
              <Route element={<ProtectedRoute />}>
                <Route element={<Layout />}>
                  {/* Rota inicial /: restrita exclusivamente ao perfil de administrador */}
                  <Route element={<ProtectedRoute adminOnly requiredArea="dashboard" />}>
                    <Route path="/" element={<DashboardExecutivo />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="painel" />}>
                    <Route path="/painel" element={<Index />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="contas-pagar" />}>
                    <Route path="/contas-pagar" element={<ContasPagar />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="contas-receber" />}>
                    <Route path="/contas-receber" element={<ContasReceber />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="devedores" />}>
                    <Route path="/devedores" element={<Devedores />} />
                    <Route path="/regua-cobranca" element={<ReguaCobranca />} />
                    <Route
                      path="/cobrancas"
                      element={<Navigate to="/devedores?tab=faixas" replace />}
                    />
                    <Route
                      path="/recebimentos-atrasados"
                      element={<Navigate to="/devedores?tab=faixas" replace />}
                    />
                    <Route path="/inadimplentes" element={<Navigate to="/devedores" replace />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="renegociacoes" />}>
                    <Route path="/renegociacoes" element={<Renegociacoes />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="cobrancas-contratante" />}>
                    <Route path="/cobrancas-contratante" element={<CobrancasContratante />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="relatorio-turma" />}>
                    <Route path="/relatorio-turma" element={<RelatorioTurma />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="relatorio-conferencia" />}>
                    <Route path="/relatorio-conferencia" element={<RelatorioConferencia />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="turmas" />}>
                    <Route path="/turmas" element={<Turmas />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="alunos" />}>
                    <Route path="/alunos" element={<Alunos />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="contas" />}>
                    <Route path="/contas" element={<Contas />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="conciliacao" />}>
                    <Route path="/conciliacao" element={<Conciliacao />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="clientes" />}>
                    <Route path="/clientes" element={<Clientes />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="fornecedores" />}>
                    <Route path="/fornecedores" element={<Fornecedores />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="colaboradores" />}>
                    <Route path="/colaboradores" element={<Colaboradores />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="vales" />}>
                    <Route path="/vales" element={<Vales />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="comissoes" />}>
                    <Route path="/comissoes" element={<Comissoes />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="relatorio-comissoes" />}>
                    <Route path="/relatorio-comissoes" element={<RelatorioComissoes />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="plr" />}>
                    <Route path="/plr" element={<PLR />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="recibos" />}>
                    <Route path="/recibos" element={<Recibos />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="relatorios" />}>
                    <Route path="/relatorios" element={<Relatorios />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="prestacao-contas" />}>
                    <Route path="/prestacao-contas" element={<PrestacaoContas />} />
                  </Route>
                  <Route element={<ProtectedRoute requiredArea="importar-dados" />}>
                    <Route path="/importar-dados" element={<ImportarDados />} />
                  </Route>
                  {/* Gestão por Operador: restrito a administradores */}
                  <Route element={<ProtectedRoute adminOnly requiredArea="gestao-operadores" />}>
                    <Route path="/gestao-operadores" element={<GestaoOperadores />} />
                  </Route>
                  {/* Configurações: restrito a administradores */}
                  <Route element={<ProtectedRoute adminOnly requiredArea="configuracoes" />}>
                    <Route path="/configuracoes" element={<Configuracoes />} />
                    <Route path="/instancias-whatsapp" element={<InstanciasWhatsApp />} />
                    <Route
                      path="/setores-subdivisoes"
                      element={<Navigate to="/configuracoes?tab=setores" replace />}
                    />
                  </Route>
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
