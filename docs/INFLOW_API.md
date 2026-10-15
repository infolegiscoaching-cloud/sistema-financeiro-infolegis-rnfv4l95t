# API REST Somente Leitura — Integração SAFI & Inflow

Esta documentação descreve a API REST somente leitura disponibilizada pelo **Sistema Financeiro Infolegis (SAFI)** para consulta cadastral por sistemas externos, especificamente a plataforma **Inflow**.

---

## 1. Princípios e Segurança

1. **Exclusivamente Somente Leitura:** Apenas requisições com o método HTTP `GET` são aceitas. Não existem rotas de escrita (`POST`, `PUT`, `PATCH`, `DELETE`).
2. **Autenticação por Chave Secreta (`X-API-Key`):** Todas as chamadas exigem o envio do cabeçalho HTTP:
   ```http
   X-API-Key: <CHAVE_SECRETA>
   ```
   Caso o cabeçalho não seja enviado ou o valor esteja incorreto, a API responde imediatamente com status HTTP `401 Unauthorized`.
3. **Isolamento de Dados Sensíveis:** **Nenhum** dado financeiro (saldos, receitas, despesas, contas a pagar ou receber, dívidas, comissões ou valores) é retornado por estes endpoints. São expostos estritamente dados de identificação cadastral, contato e endereço.
4. **Trilha de Auditoria (`audit_log`):** Cada consulta realizada pela integração é registrada automaticamente na coleção de auditoria do sistema com identificação de origem `Inflow API` e usuário `Integração Inflow`, permitindo aos administradores do SAFI rastrear os acessos.

---

## 2. Endereço Base (Base URL)

- **URL Base do Backend:**
  ```text
  https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev
  ```

> **Atenção:** Em ambientes de nuvem PocketBase / Skip Cloud, as rotas customizadas de servidor ficam sob o prefixo `/backend/v1/`. Caso seu proxy no domínio principal `https://safi.goskip.app` encaminhe requisições para o backend, use o caminho completo `/backend/v1/inflow/...`.

---

## 3. Chave de Autenticação

- **Nome do Cabeçalho:** `X-API-Key`
- **Chave Gerada para o Inflow:**
  ```text
  inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d
  ```
  _(Esta chave está registrada de forma segura nas variáveis de ambiente do backend sob a chave `INFLOW_API_KEY`)._

---

## 4. Endpoints Disponíveis

| Método | Endpoint                               | Descrição                                                       |
| :----- | :------------------------------------- | :-------------------------------------------------------------- |
| `GET`  | `/backend/v1/inflow/clientes`          | Lista clientes cadastrados com suporte a busca e paginação.     |
| `GET`  | `/backend/v1/inflow/clientes/{id}`     | Retorna os detalhes cadastrais de um cliente específico.        |
| `GET`  | `/backend/v1/inflow/alunos`            | Lista alunos cadastrados com suporte a busca e paginação.       |
| `GET`  | `/backend/v1/inflow/alunos/{id}`       | Retorna os detalhes cadastrais de um aluno específico.          |
| `GET`  | `/backend/v1/inflow/fornecedores`      | Lista fornecedores cadastrados com suporte a busca e paginação. |
| `GET`  | `/backend/v1/inflow/fornecedores/{id}` | Retorna os detalhes cadastrais de um fornecedor específico.     |

---

## 5. Parâmetros de Consulta (Query Params nas Listagens)

Todos os endpoints de listagem aceitam os seguintes parâmetros:

- `busca` (ou `q`): Termo livre para busca textual simultânea (nome, documento, e-mail, telefone).
- `nome`: Filtra especificamente pelo nome / razão social.
- `documento` (ou `cpf_cnpj`): Filtra por CPF ou CNPJ (com ou sem pontuação).
- `email`: Filtra por endereço de e-mail.
- `telefone`: Filtra por telefone ou WhatsApp.
- `status`: _(Específico para alunos)_ Filtra pelo status da matrícula (`pendente` ou `matriculado`).
- `page`: Número da página (padrão: `1`).
- `per_page` (ou `limit`): Quantidade de itens por página (padrão: `20`, máximo: `100`).
- `sort`: Campo de ordenação (exemplo: `nome`, `-created`, `created`).

---

## 6. Formato de Resposta

### Resposta de Sucesso em Lista (HTTP 200)

```json
{
  "sucesso": true,
  "dados": [
    {
      "id": "j9oj0bipe8n9aam",
      "origem": "cliente",
      "nome": "49.643.861 HORDILEY SOUZA CRUZ",
      "nome_fantasia": "",
      "tipo_pessoa": "PJ",
      "documento": "49.643.861/0001-87",
      "cpf": "",
      "cnpj": "49.643.861/0001-87",
      "rg": "",
      "email": "infolegis.contabil@gmail.com",
      "telefone": "",
      "whatsapp": "",
      "endereco": {
        "logradouro": "SAO BENTO",
        "cidade": "SIDROLANDIA",
        "estado": "MS",
        "cep": "79170-000"
      },
      "socio": {
        "nome": "",
        "endereco": "",
        "cidade": "",
        "estado": "",
        "cep": ""
      },
      "situacao_cadastral": "INAPTA",
      "data_situacao_cadastral": "2026-06-17",
      "cnae_principal_codigo": "5212500",
      "cnae_principal_descricao": "Carga e descarga",
      "natureza_juridica": "Empresário (Individual)",
      "porte": "MICRO EMPRESA",
      "observacao": "",
      "criado_em": "2026-09-19 01:54:14.044Z",
      "atualizado_em": "2026-09-19 19:09:14.888Z"
    }
  ],
  "paginacao": {
    "pagina_atual": 1,
    "por_pagina": 20,
    "total_registros": 1,
    "total_paginas": 1,
    "tem_proxima": false,
    "tem_anterior": false
  }
}
```

### Resposta de Sucesso em Detalhe (HTTP 200)

```json
{
  "sucesso": true,
  "dados": {
    "id": "pi1xo98f8s2filb",
    "origem": "aluno",
    "nome": "CRISLAINE MIRANDA LEMES",
    "tipo_pessoa": "PF",
    "documento": "052.170.691-20",
    "cpf": "052.170.691-20",
    "cnpj": "",
    "rg": "",
    "email": "crislaine.miranda27@gmail.com",
    "telefone": "(67) 99641-9866",
    "whatsapp": "",
    "endereco": {
      "logradouro": "RUA GUARANI, 459 - JARDIM PETRÓPOLIS",
      "cidade": "",
      "estado": "",
      "cep": ""
    },
    "dados_pessoais": {
      "data_nascimento": "1999-01-08 12:00:00.000Z",
      "naturalidade": "SIDROLÂNDIA/MS",
      "estado_civil": "DIVORCIADA",
      "profissao": "ASSISTENTE PESSOAL"
    },
    "responsavel": {
      "menor_ou_dependente": false,
      "nome": "",
      "cpf": "",
      "rg": ""
    },
    "turma": {
      "id": "llgbu76jvt2xybf",
      "nome": "Turma VIP Inglês"
    },
    "status_matricula": "matriculado",
    "data_ingresso": "2026-09-26 12:00:00.000Z",
    "criado_em": "2026-09-25 20:39:01.425Z",
    "atualizado_em": "2026-09-27 04:44:52.780Z"
  }
}
```

---

## 7. Tratamento de Erros

Em casos de erro, a API retorna respostas padronizadas em português com o código correspondente:

### 401 Não Autorizado (Chave ausente ou inválida)

```json
{
  "sucesso": false,
  "erro": "Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.",
  "codigo": "NAO_AUTORIZADO"
}
```

### 404 Registro Não Encontrado

```json
{
  "sucesso": false,
  "erro": "Cliente com ID \"xyz123\" não encontrado.",
  "codigo": "NAO_ENCONTRADO"
}
```

### 400 Parâmetro Inválido

```json
{
  "sucesso": false,
  "erro": "ID do cliente não informado.",
  "codigo": "PARAMETRO_INVALIDO"
}
```

---

## 8. Exemplos Práticos de Requisição (cURL)

### Listar clientes com filtro por nome ou documento

```bash
curl -X GET "https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev/backend/v1/inflow/clientes?busca=HORDILEY" \
  -H "X-API-Key: inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d"
```

### Obter detalhe de um cliente por ID

```bash
curl -X GET "https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev/backend/v1/inflow/clientes/j9oj0bipe8n9aam" \
  -H "X-API-Key: inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d"
```

### Listar alunos matriculados com paginação

```bash
curl -X GET "https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev/backend/v1/inflow/alunos?status=matriculado&page=1&per_page=50" \
  -H "X-API-Key: inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d"
```

### Listar fornecedores buscando por e-mail ou telefone

```bash
curl -X GET "https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev/backend/v1/inflow/fornecedores?email=marcelo" \
  -H "X-API-Key: inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d"
```

---

## 9. Como Configurar no Inflow (Passo a Passo)

1. No painel de integrações do **Inflow**, acesse a seção de **Conexões HTTP / Webhooks / APIs Externas**.
2. Defina o endereço base (Host URL):
   `https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev`
3. Adicione o cabeçalho HTTP personalizado padrão (Custom Header):
   - **Header Name:** `X-API-Key`
   - **Header Value:** `inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d`
4. Configure as rotas de consulta GET apontando para:
   - Clientes: `/backend/v1/inflow/clientes`
   - Alunos: `/backend/v1/inflow/alunos`
   - Fornecedores: `/backend/v1/inflow/fornecedores`
5. Teste uma requisição de listagem (`GET /backend/v1/inflow/clientes`) para validar a conexão.
