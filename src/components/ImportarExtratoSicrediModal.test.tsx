import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import React from 'react'
import { ImportarExtratoSicrediModal } from '@/components/ImportarExtratoSicrediModal'
import { formatarMensagemErroPt } from '@/lib/pocketbase/errors'
import { ClientResponseError } from 'pocketbase'
import type { ContaReceber, ContaBancaria } from '@/types/financeiro'
import * as conciliacaoSicrediModule from '@/services/conciliacaoSicredi'
import * as pointerEventsModule from '@/lib/pointerEventsUnlock'
import { contasReceberService } from '@/services/financeiro'

vi.mock('@/services/financeiro', () => ({
  contasReceberService: {
    listarPendentesParaConciliacao: vi.fn().mockResolvedValue([]),
    listarRecebidasParaConciliacao: vi.fn().mockResolvedValue([]),
    atualizar: vi.fn().mockResolvedValue({}),
  },
}))

vi.mock('@/services/recibos', () => ({
  recibosService: {
    criar: vi.fn().mockResolvedValue({}),
  },
}))

describe('ImportarExtratoSicrediModal - Fluxo de Trocar Boleto e Salvar', () => {
  const contasBancariasExemplo: ContaBancaria[] = [
    {
      id: 'cb_sicredi',
      collectionId: 'contas_bancarias',
      collectionName: 'contas_bancarias',
      nome: 'Sicredi Principal',
      instituicao: 'Sicredi',
      tipo: 'corrente' as any,
      saldo_inicial: 1000,
      saldo_atual: 1000,
      ativo: true,
      created: '',
      updated: '',
    },
  ]

  const contasEmAbertoExemplo: ContaReceber[] = [
    {
      id: 'cr_1',
      collectionId: 'contas_receber',
      collectionName: 'contas_receber',
      descricao: 'Mensalidade Aluno A - Ingles',
      valor: 200.0,
      data_vencimento: '2026-09-10',
      status: 'pendente',
      numero_documento: 'INGLES101',
      setor: 'cursos_treinamentos',
      origem: 'manual',
      created: '',
      updated: '',
    },
    {
      id: 'cr_2',
      collectionId: 'contas_receber',
      collectionName: 'contas_receber',
      descricao: 'Mensalidade Aluno B - Espanhol',
      valor: 350.0,
      data_vencimento: '2026-09-15',
      status: 'pendente',
      numero_documento: 'ESP202',
      setor: 'cursos_treinamentos',
      origem: 'manual',
      created: '',
      updated: '',
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('permite abrir Trocar, selecionar outra conta, salvar a troca e atualizar a conciliação sem fechar o modal principal', async () => {
    // Montamos um mock para simular que o PDF já foi extraído ou forçamos o estado de conferência via helper
    const spyExtrair = vi
      .spyOn(conciliacaoSicrediModule.extratoSicrediService, 'extrairTextoPdf')
      .mockResolvedValue({
        success: true,
        markdown: `| SIMPLES | INGLES101 | 26/101001-0 | ALUNO TESTE | 10/09/2026 | 10/09/2026 | 200,00 | 200,00 | LIQUIDADO |`,
        fileName: 'extrato.pdf',
        truncated: false,
      })

    const onBaixaConcluida = vi.fn().mockResolvedValue(undefined)
    const onOpenChange = vi.fn()

    render(
      <ImportarExtratoSicrediModal
        open={true}
        onOpenChange={onOpenChange}
        contasReceberEmAberto={contasEmAbertoExemplo}
        contasBancarias={contasBancariasExemplo}
        onBaixaConcluida={onBaixaConcluida}
      />,
    )

    // Simula seleção do arquivo
    const file = new File(['dummy content'], 'extrato.pdf', { type: 'application/pdf' })
    const inputUpload = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(inputUpload).toBeTruthy()

    fireEvent.change(inputUpload, { target: { files: [file] } })

    // Clica em "Processar e Conciliar Extrato"
    const btnProcessar = screen.getByRole('button', { name: /Processar e Conciliar Extrato/i })
    fireEvent.click(btnProcessar)

    // Aguarda transição para a tela de conferência
    await waitFor(() => {
      expect(screen.getByText('Conferência da Conciliação')).toBeTruthy()
    })

    // Deve exibir o botão "Trocar..."
    const btnTrocar = screen.getByRole('button', { name: /Trocar.../i })
    expect(btnTrocar).toBeTruthy()
    fireEvent.click(btnTrocar)

    // Diálogo de Trocar aberto via overlay simples (sem Radix para não travar modais)
    expect(screen.getByText('Trocar Conta a Receber / Boleto Vinculado')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Salvar Troca de Conta/i })).toBeTruthy()

    // O modal principal NÃO deve ter chamado onOpenChange(false)
    expect(onOpenChange).not.toHaveBeenCalledWith(false)

    // Selecionamos a conta 2 (Mensalidade Aluno B - Espanhol)
    const itemConta2 = screen.getByText('Mensalidade Aluno B - Espanhol')
    fireEvent.click(itemConta2)

    // A indicação "Pronto para Salvar" deve surgir
    expect(screen.getByText('Pronto para Salvar')).toBeTruthy()

    // Clicamos no botão Salvar Troca de Conta
    const btnSalvarTroca = screen.getByRole('button', { name: /Salvar Troca de Conta/i })
    fireEvent.click(btnSalvarTroca)

    // O seletor de troca fecha, mas a conferência continua aberta e exibindo a nova conta vinculada
    await waitFor(() => {
      expect(screen.queryByText('Trocar Conta a Receber / Boleto Vinculado')).toBeNull()
    })

    // O lançamento agora deve mostrar a conta B escolhida
    expect(screen.getAllByText(/Mensalidade Aluno B - Espanhol/).length).toBeGreaterThan(0)
    // O modal principal segue aberto e intacto
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it('valida que cancelar a troca não altera a conta vinculada', async () => {
    vi.spyOn(conciliacaoSicrediModule.extratoSicrediService, 'extrairTextoPdf').mockResolvedValue({
      success: true,
      markdown: `| SIMPLES | INGLES101 | 26/101001-0 | ALUNO TESTE | 10/09/2026 | 10/09/2026 | 200,00 | 200,00 | LIQUIDADO |`,
      fileName: 'extrato.pdf',
      truncated: false,
    })

    render(
      <ImportarExtratoSicrediModal
        open={true}
        onOpenChange={vi.fn()}
        contasReceberEmAberto={contasEmAbertoExemplo}
        contasBancarias={contasBancariasExemplo}
        onBaixaConcluida={vi.fn()}
      />,
    )

    const file = new File(['dummy content'], 'extrato.pdf', { type: 'application/pdf' })
    const inputUpload = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(inputUpload, { target: { files: [file] } })

    const btnProcessar = screen.getByRole('button', { name: /Processar e Conciliar Extrato/i })
    fireEvent.click(btnProcessar)

    await waitFor(() => {
      expect(screen.getByText('Conferência da Conciliação')).toBeTruthy()
    })

    const btnTrocar = screen.getByRole('button', { name: /Trocar.../i })
    fireEvent.click(btnTrocar)

    expect(screen.getByText('Trocar Conta a Receber / Boleto Vinculado')).toBeTruthy()

    // Clica em Cancelar
    const btnCancelar = screen.getByRole('button', { name: 'Cancelar' })
    fireEvent.click(btnCancelar)

    await waitFor(() => {
      expect(screen.queryByText('Trocar Conta a Receber / Boleto Vinculado')).toBeNull()
    })

    // A conta original ainda deve estar vinculada
    expect(screen.getAllByText(/Mensalidade Aluno A - Ingles/).length).toBeGreaterThan(0)
  })

  it('chama forcarDesbloqueioPointerEvents e só persiste no banco no Confirmar Baixa', async () => {
    const spyUnlock = vi.spyOn(pointerEventsModule, 'forcarDesbloqueioPointerEvents')

    vi.spyOn(conciliacaoSicrediModule.extratoSicrediService, 'extrairTextoPdf').mockResolvedValue({
      success: true,
      markdown: `| SIMPLES | INGLES101 | 26/101001-0 | ALUNO TESTE | 10/09/2026 | 10/09/2026 | 200,00 | 200,00 | LIQUIDADO |`,
      fileName: 'extrato.pdf',
      truncated: false,
    })

    const onBaixaConcluida = vi.fn().mockResolvedValue(undefined)

    render(
      <ImportarExtratoSicrediModal
        open={true}
        onOpenChange={vi.fn()}
        contasReceberEmAberto={contasEmAbertoExemplo}
        contasBancarias={contasBancariasExemplo}
        onBaixaConcluida={onBaixaConcluida}
      />,
    )

    const file = new File(['dummy content'], 'extrato.pdf', { type: 'application/pdf' })
    const inputUpload = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(inputUpload, { target: { files: [file] } })

    const btnProcessar = screen.getByRole('button', { name: /Processar e Conciliar Extrato/i })
    fireEvent.click(btnProcessar)

    await waitFor(() => {
      expect(screen.getByText('Conferência da Conciliação')).toBeTruthy()
    })

    // Trocar
    const btnTrocar = screen.getByRole('button', { name: /Trocar.../i })
    fireEvent.click(btnTrocar)

    // Seleciona cr_2
    const itemConta2 = screen.getByText('Mensalidade Aluno B - Espanhol')
    fireEvent.click(itemConta2)

    // Salvar troca de conta
    const btnSalvarTroca = screen.getByRole('button', { name: /Salvar Troca de Conta/i })
    fireEvent.click(btnSalvarTroca)

    // forcarDesbloqueioPointerEvents deve ter sido chamado
    expect(spyUnlock).toHaveBeenCalled()

    // O serviço de atualização do banco NÃO deve ter sido chamado ainda!
    expect(contasReceberService.atualizar).not.toHaveBeenCalled()

    // Agora clica em Confirmar Baixa
    const btnConfirmarBaixa = screen.getByRole('button', { name: /Confirmar Baixa de/i })
    fireEvent.click(btnConfirmarBaixa)

    await waitFor(() => {
      expect(contasReceberService.atualizar).toHaveBeenCalledWith(
        'cr_2',
        expect.objectContaining({
          status: 'recebido',
        }),
      )
      expect(onBaixaConcluida).toHaveBeenCalled()
    })
  })

  it('mantém as ações Aceitar e Ignorar funcionando normalmente na lista de conferência', async () => {
    vi.spyOn(conciliacaoSicrediModule.extratoSicrediService, 'extrairTextoPdf').mockResolvedValue({
      success: true,
      markdown: `| SIMPLES | INGLES101 | 26/101001-0 | ALUNO TESTE | 10/09/2026 | 10/09/2026 | 200,00 | 200,00 | LIQUIDADO |`,
      fileName: 'extrato.pdf',
      truncated: false,
    })

    render(
      <ImportarExtratoSicrediModal
        open={true}
        onOpenChange={vi.fn()}
        contasReceberEmAberto={contasEmAbertoExemplo}
        contasBancarias={contasBancariasExemplo}
        onBaixaConcluida={vi.fn()}
      />,
    )

    const file = new File(['dummy content'], 'extrato.pdf', { type: 'application/pdf' })
    const inputUpload = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(inputUpload, { target: { files: [file] } })

    fireEvent.click(screen.getByRole('button', { name: /Processar e Conciliar Extrato/i }))

    await waitFor(() => {
      expect(screen.getByText('Conferência da Conciliação')).toBeTruthy()
    })

    // Testar Ignorar
    const btnIgnorar = screen.getByRole('button', { name: /Ignorar/i })
    expect(btnIgnorar).toBeTruthy()
    fireEvent.click(btnIgnorar)

    // O botão Confirmar Baixa agora deve estar desabilitado (0 aceitos)
    const btnConfirmarBaixa = screen.getByRole('button', {
      name: /Confirmar Baixa de 0 Conta\(s\)/i,
    })
    expect(btnConfirmarBaixa.hasAttribute('disabled')).toBe(true)

    // Testar Aceitar novamente
    const btnAceitar = screen.getByRole('button', { name: /Aceitar/i })
    expect(btnAceitar).toBeTruthy()
    fireEvent.click(btnAceitar)

    // Agora o botão de Confirmar Baixa fica habilitado para 1 conta
    const btnConfirmarBaixa1 = screen.getByRole('button', {
      name: /Confirmar Baixa de 1 Conta\(s\)/i,
    })
    expect(btnConfirmarBaixa1.hasAttribute('disabled')).toBe(false)
  })
})

describe('Tratamento de erros em português com formatarMensagemErroPt', () => {
  it('traduz erro técnico de atualização do PocketBase para português claro', () => {
    const pbErr = new ClientResponseError({
      url: '/api/collections/contas_receber/records/123',
      status: 400,
      data: {
        descricao: { message: 'Cannot be blank.' },
      },
      response: {
        code: 400,
        message: 'Failed to update record.',
        data: {
          descricao: { message: 'Cannot be blank.' },
        },
      },
    })

    const msg = formatarMensagemErroPt(pbErr, 'salvar a conciliação')
    expect(msg).toContain('Não foi possível salvar a conciliação')
    expect(msg).toContain('Descrição: não pode ficar em branco.')
    expect(msg).not.toContain('Failed to update record')
  })

  it('trata erros de rede ou genéricos com mensagem em português', () => {
    const genericErr = new Error('Falha de conexão com a API do banco')
    const msg = formatarMensagemErroPt(genericErr, 'importar extrato')
    expect(msg).toBe('Falha de conexão com a API do banco')

    const rawEnglishErr = new Error('Failed to update record.')
    const msgRaw = formatarMensagemErroPt(rawEnglishErr, 'salvar')
    expect(msgRaw).toBe('Não foi possível atualizar o registro.')
  })
})
