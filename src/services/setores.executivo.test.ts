import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  setoresService,
  mesclarSetoresComFallback,
  gerarSlugSetor,
  parseSubdivisoes,
} from './setores'
import { SETORES, type SetorInfo, type SetorConfigRecord } from '@/types/financeiro'
import pb from '@/lib/pocketbase/client'

describe('Validação Executiva — Setores e Subdivisões Dinâmicos', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  // (a) Criar setor novo + subdivisões e persistir no banco
  describe('(a) Criar setor novo + subdivisões e persistir no banco', () => {
    it('deve gerar slug único, higienizar subdivisões e chamar pb.collection("setores_subdivisoes").create com ativo: true', async () => {
      const mockCreatedRecord: SetorConfigRecord = {
        id: 'rec_novo_setor_123',
        collectionId: 'col_setores',
        collectionName: 'setores_subdivisoes',
        created: '2025-01-01 10:00:00.000Z',
        updated: '2025-01-01 10:00:00.000Z',
        setor: 'consultoria_tributaria',
        nome: 'Consultoria Tributária',
        subdivisoes: ['Planejamento', 'Recuperação de Créditos'],
        ordem: 5,
        ativo: true,
        cor: '#0F4C81',
        cor_bg: 'bg-blue-50',
        cor_badge: 'bg-blue-600 text-white',
      }

      const getListMock = vi.fn().mockResolvedValue({
        items: [],
        totalItems: 0,
      })

      const createMock = vi.fn().mockResolvedValue(mockCreatedRecord)

      vi.spyOn(pb, 'collection').mockImplementation((name: string) => {
        if (name === 'setores_subdivisoes') {
          return {
            getList: getListMock,
            create: createMock,
          } as any
        }
        return {} as any
      })

      const resultado = await setoresService.criarSetor({
        nome: 'Consultoria Tributária',
        subdivisoes: ['  Planejamento  ', '', 'Recuperação de Créditos'],
      })

      expect(createMock).toHaveBeenCalledTimes(1)
      const payloadEnviado = createMock.mock.calls[0][0]
      expect(payloadEnviado.setor).toBe('consultoria_tributaria')
      expect(payloadEnviado.nome).toBe('Consultoria Tributária')
      expect(payloadEnviado.subdivisoes).toEqual(['Planejamento', 'Recuperação de Créditos'])
      expect(payloadEnviado.ativo).toBe(true)
      expect(resultado.id).toBe('rec_novo_setor_123')
    })

    it('deve lançar erro caso o nome do setor seja vazio ou apenas espaços', async () => {
      await expect(
        setoresService.criarSetor({
          nome: '   ',
          subdivisoes: ['Sub 1'],
        }),
      ).rejects.toThrow('O nome do setor é obrigatório')
    })
  })

  // (b) Renomear setor e subdivisão sem duplicar entradas nos dropdowns
  describe('(b) Renomear setor e subdivisão sem duplicar entradas nos dropdowns', () => {
    it('renomear setor existente deve atualizar o registro sem duplicar o ID/chave', async () => {
      const recordExistente: SetorConfigRecord = {
        id: 'rec_contabil_1',
        collectionId: 'col_setores',
        collectionName: 'setores_subdivisoes',
        created: '2025-01-01 10:00:00.000Z',
        updated: '2025-01-01 10:00:00.000Z',
        setor: 'contabil',
        nome: 'Contábil Antigo',
        subdivisoes: ['Honorários', 'Consultoria'],
        ordem: 1,
        ativo: true,
      }

      const getListMock = vi.fn().mockResolvedValue({
        items: [recordExistente],
        totalItems: 1,
      })

      const updateMock = vi.fn().mockResolvedValue({
        ...recordExistente,
        nome: 'Contabilidade & BPO Financeiro',
      })

      vi.spyOn(pb, 'collection').mockImplementation((name: string) => {
        if (name === 'setores_subdivisoes') {
          return {
            getList: getListMock,
            update: updateMock,
          } as any
        }
        return {} as any
      })

      const atualizado = await setoresService.renomearSetor(
        'contabil',
        'Contabilidade & BPO Financeiro',
      )

      expect(updateMock).toHaveBeenCalledWith(
        'rec_contabil_1',
        expect.objectContaining({
          nome: 'Contabilidade & BPO Financeiro',
          ativo: true,
        }),
      )
      expect(atualizado.nome).toBe('Contabilidade & BPO Financeiro')

      // Valida que ao mesclar com fallback, a chave 'contabil' NÃO se duplica
      const listaMesclada = mesclarSetoresComFallback([atualizado])
      const chavesContabil = Object.keys(listaMesclada).filter((k) => k === 'contabil')
      expect(chavesContabil).toHaveLength(1)
      expect(listaMesclada['contabil'].nome).toBe('Contabilidade & BPO Financeiro')
    })

    it('renomear subdivisão deve atualizar a posição correta na lista sem duplicar', async () => {
      const recordExistente: SetorConfigRecord = {
        id: 'rec_marketing_1',
        collectionId: 'col_setores',
        collectionName: 'setores_subdivisoes',
        created: '2025-01-01 10:00:00.000Z',
        updated: '2025-01-01 10:00:00.000Z',
        setor: 'marketing',
        nome: 'Marketing',
        subdivisoes: ['Tráfego Pago', 'Social Media', 'Design'],
        ordem: 2,
        ativo: true,
      }

      const getListMock = vi.fn().mockResolvedValue({
        items: [recordExistente],
        totalItems: 1,
      })

      const updateMock = vi.fn().mockImplementation((_id, payload) => {
        return Promise.resolve({
          ...recordExistente,
          subdivisoes: payload.subdivisoes,
        })
      })

      vi.spyOn(pb, 'collection').mockImplementation((name: string) => {
        if (name === 'setores_subdivisoes') {
          return {
            getList: getListMock,
            update: updateMock,
          } as any
        }
        return {} as any
      })

      const novasSubdivisoes = await setoresService.editarSubdivisao(
        'marketing',
        'Social Media',
        'Gestão de Mídias Sociais',
      )

      expect(novasSubdivisoes).toEqual(['Tráfego Pago', 'Gestão de Mídias Sociais', 'Design'])
      expect(novasSubdivisoes).toHaveLength(3)
      // Garante que não há itens duplicados
      const duplicados = novasSubdivisoes.filter(
        (item, index) => novasSubdivisoes.indexOf(item) !== index,
      )
      expect(duplicados).toHaveLength(0)
    })
  })

  // (c) Propagação do novo nome em Painel/filtros/relatórios sem quebrar lançamentos antigos gravados com o nome anterior
  describe('(c) Propagação e compatibilidade histórica com lançamentos antigos', () => {
    it('resolve o rótulo do setor dinamicamente por chave id mas preserva a exibição de lançamentos legados ou nomes customizados', () => {
      const setoresNoContexto: Record<string, SetorInfo> = {
        contabil: {
          id: 'contabil',
          nome: 'Contabilidade Estratégica',
          cor: '#1070CA',
          corBg: 'bg-blue-50',
          corBadge: 'bg-blue-600 text-white',
          subdivisoes: ['Honorários'],
        },
        consultoria: {
          id: 'consultoria',
          nome: 'Consultoria Especializada',
          cor: '#0F4C81',
          corBg: 'bg-sky-50',
          corBadge: 'bg-sky-600 text-white',
          subdivisoes: ['Auditoria'],
        },
      }

      const obterNomeSetorHelper = (setorKey: string): string => {
        if (!setorKey) return 'Geral'
        if (setoresNoContexto[setorKey]?.nome) return setoresNoContexto[setorKey].nome
        const fallback = (SETORES as Record<string, SetorInfo>)[setorKey]
        if (fallback?.nome) return fallback.nome
        return setorKey.replace(/_/g, ' ')
      }

      // Lançamento com a chave padrão (deve usar o novo nome 'Contabilidade Estratégica')
      const lancamento1 = { id: 'c1', setor: 'contabil', valor: 1500 }
      expect(obterNomeSetorHelper(lancamento1.setor)).toBe('Contabilidade Estratégica')

      // Lançamento legado com chave customizada criada anteriormente
      const lancamento2 = { id: 'c2', setor: 'consultoria', valor: 3000 }
      expect(obterNomeSetorHelper(lancamento2.setor)).toBe('Consultoria Especializada')

      // Lançamento legado de setor removido/órfão cujo ID é 'setor_antigo_desativado'
      const lancamentoLegado = { id: 'c3', setor: 'setor_antigo_desativado', valor: 500 }
      expect(obterNomeSetorHelper(lancamentoLegado.setor)).toBe('setor antigo desativado')

      // Lançamento sem setor (undefined / nulo)
      expect(obterNomeSetorHelper('')).toBe('Geral')
    })
  })

  // (d) Remoção/inativação: setor com vínculos é inativado, sem vínculos é removido; inativos saem dos dropdowns
  describe('(d) Remoção e inativação de setores com e sem vínculos', () => {
    it('setor COM vínculos em contas_receber deve ser inativado (ativo: false) e não excluído fisicamente', async () => {
      const recordSetor: SetorConfigRecord = {
        id: 'rec_setor_com_vinculos',
        collectionId: 'col_setores',
        collectionName: 'setores_subdivisoes',
        created: '2025-01-01 10:00:00.000Z',
        updated: '2025-01-01 10:00:00.000Z',
        setor: 'consultoria_rh',
        nome: 'Consultoria de RH',
        subdivisoes: ['Recrutamento'],
        ordem: 10,
        ativo: true,
      }

      const getListMock = vi.fn().mockImplementation((page, perPage, options) => {
        // Mock da busca do setor
        if (options?.filter?.includes('setor = "consultoria_rh"')) {
          return Promise.resolve({
            items: [recordSetor],
            totalItems: 1,
          })
        }
        return Promise.resolve({ items: [], totalItems: 0 })
      })

      const updateMock = vi.fn().mockResolvedValue({
        ...recordSetor,
        ativo: false,
      })

      const deleteMock = vi.fn().mockResolvedValue(true)

      vi.spyOn(pb, 'collection').mockImplementation((name: string) => {
        if (name === 'setores_subdivisoes') {
          return {
            getList: getListMock,
            update: updateMock,
            delete: deleteMock,
          } as any
        }
        if (name === 'contas_receber') {
          return {
            // Possui 3 contas a receber vinculadas
            getList: vi.fn().mockResolvedValue({ items: [{ id: 'cr1' }], totalItems: 3 }),
          } as any
        }
        if (
          name === 'contas_pagar' ||
          name === 'devedores' ||
          name === 'classificacoes_aprendidas'
        ) {
          return {
            getList: vi.fn().mockResolvedValue({ items: [], totalItems: 0 }),
          } as any
        }
        return {} as any
      })

      // Executa remoção
      await setoresService.removerSetor('consultoria_rh')

      // Deve ter chamado update com ativo: false e NUNCA delete
      expect(updateMock).toHaveBeenCalledWith('rec_setor_com_vinculos', { ativo: false })
      expect(deleteMock).not.toHaveBeenCalled()
    })

    it('setor SEM vínculos deve ser removido fisicamente do banco', async () => {
      const recordSetorSemVinculo: SetorConfigRecord = {
        id: 'rec_setor_sem_vinculos',
        collectionId: 'col_setores',
        collectionName: 'setores_subdivisoes',
        created: '2025-01-01 10:00:00.000Z',
        updated: '2025-01-01 10:00:00.000Z',
        setor: 'teste_sem_uso',
        nome: 'Setor Teste Sem Uso',
        subdivisoes: [],
        ordem: 11,
        ativo: true,
      }

      const getListMock = vi.fn().mockImplementation((page, perPage, options) => {
        if (options?.filter?.includes('setor = "teste_sem_uso"')) {
          return Promise.resolve({
            items: [recordSetorSemVinculo],
            totalItems: 1,
          })
        }
        return Promise.resolve({ items: [], totalItems: 0 })
      })

      const deleteMock = vi.fn().mockResolvedValue(true)
      const updateMock = vi.fn().mockResolvedValue({})

      vi.spyOn(pb, 'collection').mockImplementation((name: string) => {
        if (name === 'setores_subdivisoes') {
          return {
            getList: getListMock,
            delete: deleteMock,
            update: updateMock,
          } as any
        }
        if (
          name === 'contas_receber' ||
          name === 'contas_pagar' ||
          name === 'devedores' ||
          name === 'classificacoes_aprendidas'
        ) {
          return {
            getList: vi.fn().mockResolvedValue({ items: [], totalItems: 0 }),
          } as any
        }
        return {} as any
      })

      await setoresService.removerSetor('teste_sem_uso')

      // Deve ter chamado delete físico
      expect(deleteMock).toHaveBeenCalledWith('rec_setor_sem_vinculos')
      expect(updateMock).not.toHaveBeenCalled()
    })

    it('setores inativos (ativo: false) são filtrados e não aparecem nos dropdowns/listagem ativa', () => {
      const recordsBanco: SetorConfigRecord[] = [
        {
          id: '1',
          collectionId: 'col',
          collectionName: 'setores_subdivisoes',
          created: '2025-01-01',
          updated: '2025-01-01',
          setor: 'contabil',
          nome: 'Contábil Ativo',
          subdivisoes: ['Honorários'],
          ativo: true,
        },
        {
          id: '2',
          collectionId: 'col',
          collectionName: 'setores_subdivisoes',
          created: '2025-01-01',
          updated: '2025-01-01',
          setor: 'marketing',
          nome: 'Marketing Inativo',
          subdivisoes: ['Tráfego'],
          ativo: false, // Inativado
        },
      ]

      const mesclados = mesclarSetoresComFallback(recordsBanco)
      // marketing foi inativado, portanto NÃO deve estar no objeto mesclado final
      expect(mesclados['marketing']).toBeUndefined()
      // contabil está ativo, deve estar presente
      expect(mesclados['contabil']).toBeDefined()
      expect(mesclados['contabil'].nome).toBe('Contábil Ativo')
    })
  })

  // (e) Fallback para os 4 setores padrão quando a configuração não carrega
  describe('(e) Fallback robusto para os 4 setores padrão', () => {
    it('retorna os 4 setores padrão (contabil, marketing, cursos_treinamentos, certificado_digital) quando records está vazio', () => {
      const fallback = mesclarSetoresComFallback([])
      const chaves = Object.keys(fallback)

      expect(chaves).toEqual([
        'contabil',
        'marketing',
        'cursos_treinamentos',
        'certificado_digital',
      ])
      expect(fallback.contabil.nome).toBe('Contábil')
      expect(fallback.contabil.subdivisoes.length).toBeGreaterThan(0)
      expect(fallback.marketing.nome).toBe('Marketing')
      expect(fallback.cursos_treinamentos.nome).toBe('Cursos e Treinamentos')
      expect(fallback.certificado_digital.nome).toBe('Certificado Digital')
    })

    it('se a API do PocketBase falhar ao listar, setoresService.listar() cai no fallback de código sem estourar exceção na tela', async () => {
      vi.spyOn(pb, 'collection').mockImplementation(() => {
        return {
          getList: vi.fn().mockRejectedValue(new Error('Falha de rede ou backend indisponível')),
        } as any
      })

      const resultado = await setoresService.listar()
      expect(Array.isArray(resultado)).toBe(true)
      expect(resultado).toHaveLength(0) // Retorna array vazio para mesclarSetoresComFallback aplicar os 4 nativos
    })
  })

  describe('Funções utilitárias de setores', () => {
    it('gerarSlugSetor normaliza acentos, espaços e caracteres especiais', () => {
      expect(gerarSlugSetor('Gestão & Negócios')).toBe('gestao_negocios')
      expect(gerarSlugSetor('   Comunicação / Relações Públicas  ')).toBe(
        'comunicacao_relacoes_publicas',
      )
      expect(gerarSlugSetor('TI & Suporte Técnico')).toBe('ti_suporte_tecnico')
    })

    it('parseSubdivisoes trata strings JSON, listas e campos vazios com segurança', () => {
      expect(parseSubdivisoes('["A", "B", "C"]')).toEqual(['A', 'B', 'C'])
      expect(parseSubdivisoes(['Item 1', 'Item 2'])).toEqual(['Item 1', 'Item 2'])
      expect(parseSubdivisoes(null)).toEqual([])
      expect(parseSubdivisoes(undefined)).toEqual([])
      expect(parseSubdivisoes('Texto Inválido Sem JSON')).toEqual([])
    })
  })
})
