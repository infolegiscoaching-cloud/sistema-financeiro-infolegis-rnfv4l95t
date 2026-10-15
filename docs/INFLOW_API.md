# API REST Somente Leitura — Integração SAFI & Inflow

Esta documentação descreve a API REST somente leitura disponibilizada pelo **Sistema Financeiro Infolegis (SAFI)** para consulta cadastral por sistemas externos, especificamente a plataforma **Inflow**.

---

## 1. Princípios e Segurança

1. **Exclusivamente Somente Leitura:** Apenas requisições com o método HTTP `GET` são aceitas. Não existem rotas de escrita (`POST`, `PUT`, `PATCH`, `DELETE`).
2. **Autenticação por Chave Secreta (`X-API-Key`):** Todas as chamadas exigem o envio do cabeçalho HTTP:
   ```http
   X-API-Key: inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d
   ```
   Caso o cabeçalho não seja enviado ou o valor esteja incorreto, a API responde imediatamente com status HTTP `401 Unauthorized`.
3. **Isolamento de Dados Sensíveis:** **Nenhum** dado financeiro (saldos, receitas, despesas, contas a pagar ou receber, dívidas, comissões ou valores) é retornado por estes endpoints. São expostos estritamente dados de identificação cadastral, contato e endereço.
4. **Trilha de Auditoria (`audit_log`):** Cada consulta realizada pela integração é registrada automaticamente na coleção de auditoria do sistema com identificação de área `Inflow API` e usuário `Integração Inflow`, permitindo aos administradores do SAFI rastrear todos os acessos.

---

## 2. Endereço Base (Base URL) e Arquitetura de Rede

### ⚠ IMPORTANTE: URL do Backend vs. URL do Frontend

Na plataforma de nuvem Skip Cloud, o frontend SPA (React) e o backend (PocketBase) rodam em infraestruturas separadas:

- O domínio público do frontend (`https://safi.goskip.app`) serve **estritamente os assets estáticos do aplicativo (HTML/JS/CSS)** e a aplicação SPA do navegador. Ele **não faz proxy reverso** das rotas de backend `/backend/v1/*` nem `/api/*`. Chamar `https://safi.goskip.app/backend/v1/...` resulta em **404 do frontend** (página SPA não encontrada).
- O backend PocketBase é servido diretamente no endereço público dedicado de API:
  ```text
  https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev
  ```
  _(Nota técnica: apesar de conter o sufixo `.internal.`, esse hostname possui resolução DNS pública global, certificado TLS válido e aceita conexões HTTPS de qualquer servidor externo na internet, incluindo os servidores do Inflow, sem restrição de IP ou bloqueio de CORS)._

Portanto, no integrador **Inflow**, o endereço base configurado **DEVE SER OBRIGATORIAMENTE** a URL do Backend:

```text
https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev
```

---

## 3. Chave de Autenticação

- **Nome do Cabeçalho:** `X-API-Key`
- **Chave do Inflow:**
  ```text
  inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d
  ```
  _(Esta chave está configurada no backend tanto como variável de ambiente/segredo `INFLOW_API_KEY` quanto como fallback seguro no hook)._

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

Todos os endpoints de listagem aceitam os seguintes parâmetros opcionais:

- `busca` (ou `q`): Termo de busca abrangente em múltiplos campos (nome, razão social, documento, e-mail, telefone).
- `nome`: Filtra especificamente por correspondência no nome / razão social / nome fantasia.
- `documento` (ou `cpf_cnpj`): Filtra por CPF ou CNPJ.
- `email`: Filtra por endereço de e-mail.
- `telefone` (ou `tel`): Filtra por telefone ou WhatsApp.
- `status`: _(Específico para alunos)_ Filtra pelo status da matrícula (`pendente` ou `matriculado`).
- `page`: Número da página (padrão: `1`).
- `per_page` (ou `limit`): Quantidade de itens por página (padrão: `20`, máximo: `100`).
- `sort`: Campo de ordenação (padrão: `nome`, use `-nome` para descendente, `-created`, etc.).

---

## 6. Formatos de Resposta

### A. Resposta de Lista (HTTP 200)

Exemplo real truncado (`GET /backend/v1/inflow/clientes?per_page=2`):

```json
{
  "sucesso": true,
  "dados": [
    {
      "id": "roakcw32z0kus6v",
      "origem": "cliente",
      "nome": "ANA PAULA DE ARAÚJO",
      "nome_fantasia": "",
      "tipo_pessoa": "PF",
      "documento": "038.448.591-01",
      "cpf": "038.448.591-01",
      "cnpj": "",
      "rg": "",
      "email": "anap.araujoo@gmail.com",
      "telefone": "(67) 9286-0596",
      "whatsapp": "",
      "endereco": {
        "logradouro": "",
        "cidade": "",
        "estado": "",
        "cep": ""
      },
      "socio": {
        "nome": "ANA PAULA DE ARAÚJO",
        "endereco": "AVENIDA ANTERO LEMES, 992 - CENTRO",
        "cidade": "SIDROLÂNDIA",
        "estado": "MS",
        "cep": "79170-000"
      },
      "situacao_cadastral": "",
      "data_situacao_cadastral": "",
      "cnae_principal_codigo": "",
      "cnae_principal_descricao": "",
      "natureza_juridica": "",
      "porte": "",
      "observacao": "",
      "criado_em": "2026-10-05 17:15:34.259Z",
      "atualizado_em": "2026-10-05 17:15:34.259Z"
    }
  ],
  "paginacao": {
    "pagina_atual": 1,
    "por_pagina": 2,
    "total_registros": 563,
    "total_paginas": 282,
    "tem_proxima": true,
    "tem_anterior": false
  }
}
```

### B. Resposta de Detalhe por ID (HTTP 200)

Exemplo real truncado (`GET /backend/v1/inflow/clientes/roakcw32z0kus6v`):

```json
{
  "sucesso": true,
  "dados": {
    "id": "roakcw32z0kus6v",
    "origem": "cliente",
    "nome": "ANA PAULA DE ARAÚJO",
    "nome_fantasia": "",
    "tipo_pessoa": "PF",
    "documento": "038.448.591-01",
    "cpf": "038.448.591-01",
    "cnpj": "",
    "rg": "",
    "email": "anap.araujoo@gmail.com",
    "telefone": "(67) 9286-0596",
    "whatsapp": "",
    "endereco": {
      "logradouro": "",
      "cidade": "",
      "estado": "",
      "cep": ""
    },
    "socio": {
      "nome": "ANA PAULA DE ARAÚJO",
      "endereco": "AVENIDA ANTERO LEMES, 992 - CENTRO",
      "cidade": "SIDROLÂNDIA",
      "estado": "MS",
      "cep": "79170-000"
    },
    "situacao_cadastral": "",
    "data_situacao_cadastral": "",
    "cnae_principal_codigo": "",
    "cnae_principal_descricao": "",
    "natureza_juridica": "",
    "porte": "",
    "observacao": "",
    "criado_em": "2026-10-05 17:15:34.259Z",
    "atualizado_em": "2026-10-05 17:15:34.259Z"
  }
}
```

Exemplo real de Aluno (`GET /backend/v1/inflow/alunos/xj3oggf9n5s5eqt`):

```json
{
  "sucesso": true,
  "dados": {
    "id": "xj3oggf9n5s5eqt",
    "origem": "aluno",
    "nome": "ANA PAULA DE ARAÚJO",
    "tipo_pessoa": "PF",
    "documento": "038.448.591-01",
    "cpf": "038.448.591-01",
    "cnpj": "",
    "rg": "",
    "email": "anap.araujoo@gmail.com",
    "telefone": "(67) 9286-0596",
    "whatsapp": "",
    "endereco": {
      "logradouro": "AVENIDA ANTERO LEMES, 992 - CENTRO",
      "cidade": "",
      "estado": "",
      "cep": ""
    },
    "dados_pessoais": {
      "data_nascimento": "1996-01-02 12:00:00.000Z",
      "naturalidade": "SIDROLÂNDIA/MS",
      "estado_civil": "SOLTEIRA",
      "profissao": "ARQUITETA"
    },
    "responsavel": {
      "menor_ou_dependente": false,
      "nome": "",
      "cpf": "",
      "rg": ""
    },
    "turma": {
      "id": "jhmr35zhjfehyb3",
      "nome": "Turma VIP Inglês"
    },
    "status_matricula": "pendente",
    "data_ingresso": "2026-10-05 12:00:00.000Z",
    "criado_em": "2026-10-05 18:58:59.179Z",
    "atualizado_em": "2026-10-05 18:58:59.179Z"
  }
}
```

Exemplo real de Fornecedor (`GET /backend/v1/inflow/fornecedores/tkxlsuqzav4ejqq`):

```json
{
  "sucesso": true,
  "dados": {
    "id": "tkxlsuqzav4ejqq",
    "origem": "fornecedor",
    "nome": "HABIL SOFTWARE LTDA",
    "tipo_pessoa": "PJ",
    "documento": "85.093.250/0001-76",
    "cpf": "",
    "cnpj": "85.093.250/0001-76",
    "rg": "",
    "email": "administrativo@limbersoftware.com.br",
    "telefone": "(46) 3309-1500",
    "whatsapp": "",
    "endereco": {
      "logradouro": "AVENIDA ELISA ROSA COLLA PADOAN, 45 - FRARON",
      "cidade": "",
      "estado": "",
      "cep": ""
    },
    "observacao": "",
    "criado_em": "2026-10-14 14:49:28.244Z",
    "atualizado_em": "2026-10-14 14:49:28.244Z"
  }
}
```

---

## 7. Respostas de Erro Padronizadas

### 401 Não Autorizado (Cabeçalho X-API-Key ausente ou chave errada)

```json
{
  "sucesso": false,
  "erro": "Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.",
  "codigo": "NAO_AUTORIZADO"
}
```

### 404 Registro Não Encontrado (ID inexistente)

```json
{
  "sucesso": false,
  "erro": "Cliente com ID \"id_inexistente_123\" não encontrado.",
  "codigo": "NAO_ENCONTRADO"
}
```

### 400 Parâmetro Inválido

```json
{
  "sucesso": false,
  "erro": "Parâmetro de consulta inválido: ...",
  "codigo": "PARAMETRO_INVALIDO"
}
```

---

## 8. Resultados dos Testes de Homologação (Ponta a Ponta)

Os testes foram executados diretamente no ambiente de produção:

1. **Sem cabeçalho `X-API-Key`:**
   - **Resultado:** HTTP `401 Unauthorized`
   - Mensagem: `"Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida."`
2. **Com cabeçalho `X-API-Key` incorreto:**
   - **Resultado:** HTTP `401 Unauthorized`
   - Mensagem: `"Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida."`
3. **Com ID inexistente (`/backend/v1/inflow/clientes/id_inexistente_123`):**
   - **Resultado:** HTTP `404 Not Found`
   - Mensagem: `"Cliente com ID \"id_inexistente_123\" não encontrado."`
4. **Listagem e Busca de Clientes (`GET /backend/v1/inflow/clientes`):**
   - **Resultado:** HTTP `200 OK` (563 clientes disponíveis, paginação funcional e filtros por busca textual, nome, documento, e-mail e telefone validados).
5. **Detalhe de Cliente por ID (`GET /backend/v1/inflow/clientes/{id}`):**
   - **Resultado:** HTTP `200 OK` (dados cadastrais e quadro societário isolados, sem expor dados financeiros).
6. **Listagem e Detalhe de Alunos (`GET /backend/v1/inflow/alunos`):**
   - **Resultado:** HTTP `200 OK` (dados pessoais, turma e status de matrícula retornados).
7. **Listagem e Detalhe de Fornecedores (`GET /backend/v1/inflow/fornecedores`):**
   - **Resultado:** HTTP `200 OK` (dados de identificação, CNPJ/CPF e contato).
8. **Gravação em Trilha de Auditoria (`audit_log`):**
   - **Resultado:** Verificado no banco de dados. Todas as chamadas geram registros com `area: "Inflow API"` e `usuario_nome: "Integração Inflow"`.

---

## 9. Exemplos Práticos de Chamada (cURL)

### Listar clientes com filtro por nome

```bash
curl -X GET "https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev/backend/v1/inflow/clientes?nome=PAULA" \
  -H "X-API-Key: inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d"
```

### Detalhe de um cliente por ID

```bash
curl -X GET "https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev/backend/v1/inflow/clientes/roakcw32z0kus6v" \
  -H "X-API-Key: inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d"
```

### Listar alunos com filtro de status

```bash
curl -X GET "https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev/backend/v1/inflow/alunos?status=matriculado&page=1&per_page=20" \
  -H "X-API-Key: inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d"
```

### Detalhe de um aluno por ID

```bash
curl -X GET "https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev/backend/v1/inflow/alunos/xj3oggf9n5s5eqt" \
  -H "X-API-Key: inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d"
```

### Listar fornecedores buscando por documento

```bash
curl -X GET "https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev/backend/v1/inflow/fornecedores?documento=85.093.250" \
  -H "X-API-Key: inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d"
```

### Detalhe de um fornecedor por ID

```bash
curl -X GET "https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev/backend/v1/inflow/fornecedores/tkxlsuqzav4ejqq" \
  -H "X-API-Key: inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d"
```

---

## 10. Guia de Configuração no Painel do Inflow

Para conectar o Inflow ao SAFI, preencha os campos da integração no Inflow da seguinte forma:

1. **Host URL / Base URL:**
   ```text
   https://sistema-financeiro-infolegis-d73f9.shrd00.internal.goskip.dev
   ```
2. **Cabeçalhos Personalizados (Headers):**
   - **Header Name:** `X-API-Key`
   - **Header Value:** `inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d`
3. **Caminhos dos Endpoints (Path):**
   - **Clientes (Lista):** `/backend/v1/inflow/clientes`
   - **Clientes (Detalhe):** `/backend/v1/inflow/clientes/{id}`
   - **Alunos (Lista):** `/backend/v1/inflow/alunos`
   - **Alunos (Detalhe):** `/backend/v1/inflow/alunos/{id}`
   - **Fornecedores (Lista):** `/backend/v1/inflow/fornecedores`
   - **Fornecedores (Detalhe):** `/backend/v1/inflow/fornecedores/{id}`
4. **Método HTTP:** `GET`
5. Salve e teste a conexão inicial com a listagem de clientes.
