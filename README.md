# Zezinho Assistência

Sistema web para gerenciar uma assistência técnica de eletrônicos (celulares, tablets, computadores, notebooks e videogames), da entrada do aparelho até a entrega, com orçamento, estoque de peças, pagamentos e acompanhamento pelo cliente.

Projeto final de **Banco de Dados I (2026.2)**, Tecnologia em Análise e Desenvolvimento de Sistemas, **IFPE Campus Garanhuns**, Prof. Paulo Perris.
Aluno: **Rômulo Fernando Ferreira Quintas** (trabalho individual).

> Nos documentos das etapas anteriores (pasta `docs/atividades/`) o projeto se chamava **EletroFix**. O modelo de dados é o mesmo, só o nome da loja mudou.

## Sumário

1. [Apresentação](#1-apresentação)
2. [Minimundo](#2-minimundo)
3. [Requisitos e matriz de rastreabilidade](#3-requisitos-e-matriz-de-rastreabilidade)
4. [Etapas do projeto](#4-etapas-do-projeto)
5. [Modelo entidade-relacionamento (MER)](#5-modelo-entidade-relacionamento-mer)
6. [Do MER ao modelo relacional (MR)](#6-do-mer-ao-modelo-relacional-mr)
7. [Dicionário de dados](#7-dicionário-de-dados)
8. [Normalização](#8-normalização)
9. [SQL: MySQL, PostgreSQL e Supabase](#9-sql-mysql-postgresql-e-supabase)
10. [Integridade dos dados](#10-integridade-dos-dados)
11. [Arquitetura](#11-arquitetura)
12. [Como rodar e como hospedar](#12-como-rodar-e-como-hospedar)
13. [Limitações](#13-limitações)

---

## 1. Apresentação

### 🔗 Sistema no ar: **https://zezinho-assistenciaproject-bd1.vercel.app**

- Área da loja: https://zezinho-assistenciaproject-bd1.vercel.app/painel
- Página do cliente: https://zezinho-assistenciaproject-bd1.vercel.app/acompanhar
- Seção acadêmica (modelo, dicionário e consultas SQL): https://zezinho-assistenciaproject-bd1.vercel.app/banco

**Não há usuário e senha** (justificativa na seção 13). Ao abrir, escolha no topo da tela o **"Funcionário em atendimento"**: Marcos Gerente (gerente), **Paula Atendente** (atendente, sugerida para testar), Rafael Técnico, Lívia Técnica ou Diego Martins (técnicos).

O sistema tem duas partes:

- **Área da loja** (`/painel`): painel, ordens de serviço, clientes, estoque, funcionários, relatórios e a seção acadêmica **Banco de dados**.
- **Página do cliente** (`/acompanhar`): o cliente digita o nº da OS e o CPF e vê o andamento do conserto, sem login.

| Painel inicial | Detalhe da OS |
|---|---|
| ![Painel](docs/prints/01_painel.jpg) | ![Detalhe da OS](docs/prints/02_detalhe_os.jpg) |

| Página do cliente | Banco de dados: consultas SQL |
|---|---|
| ![Acompanhar](docs/prints/03_acompanhar.jpg) | ![Consultas](docs/prints/04_banco_consultas.jpg) |

| Estoque insuficiente (ROLLBACK) | Celular |
|---|---|
| ![Estoque insuficiente](docs/prints/05_estoque_insuficiente.jpg) | ![Celular](docs/prints/06_celular_ordens.jpg) |

**Para testar a página do cliente** (`/acompanhar`), use um destes pares (com CPF errado, nada é exibido):

| Nº da OS | CPF | Situação |
|---|---|---|
| 32 | 333.444.555-66 | Entregue, com fluxo completo e garantia |
| 21 | 777.444.555-66 | Pronta para retirar |
| 23 | 234.234.234-23 | Aguardando peça |
| 30 | 456.456.456-45 | Aguardando aprovação |
| 31 | 666.333.444-55 | Aberta |

> **Atenção:** todos os dados são fictícios. Como o sistema não tem login (seção 13), qualquer pessoa com o link consegue ler e alterar os dados. Não cadastre dados reais.

### Tecnologias

| Camada | Tecnologia |
|---|---|
| Banco de dados | **PostgreSQL** no **Supabase** (plano gratuito) |
| Regras de negócio | Funções **PL/pgSQL** chamadas por RPC e **views** para leitura |
| Front-end | **React 19 + Vite + Tailwind CSS 4** e `@supabase/supabase-js` |
| Hospedagem | **Vercel** (front) e **Supabase** (banco), ambos com HTTPS |

---

## 2. Minimundo

A Zezinho Assistência faz manutenção de aparelhos eletrônicos: celulares, tablets, computadores de mesa, notebooks e consoles de videogame. O controle era feito em cadernos e planilhas, o que causava perda de informações, demora para responder ao cliente sobre o conserto e falta de controle das peças em estoque.

A loja cadastra seus **clientes** com nome, CPF (único), e-mail, endereço (logradouro, número, bairro, cidade e UF) e um ou mais **telefones**. Cada cliente pode deixar vários **aparelhos**, e cada aparelho pertence a um único cliente. Do aparelho são registrados o número de série ou IMEI, a cor, observações sobre o estado em que chegou e o **modelo**. Cada modelo pertence a uma **marca** e a uma **categoria** (Celular, Tablet, Computador, Notebook, Videogame).

Os **funcionários** têm nome, CPF, e-mail, senha de acesso, telefone e cargo: gerente, atendente ou técnico. Cada técnico informa as categorias de aparelho em que tem experiência, e uma categoria pode ser atendida por vários técnicos.

Quando o aparelho chega, o atendente abre uma **ordem de serviço (OS)** com a data de entrada, o defeito relatado e os acessórios entregues. Toda OS se refere a um único aparelho, mas um aparelho pode ter várias OS ao longo do tempo. A OS é atribuída a um técnico, que faz o diagnóstico e monta o orçamento com **serviços** e **peças**. Uma OS pode ter vários serviços e várias peças, e o mesmo serviço ou peça aparece em muitas OS; por isso, cada item guarda a quantidade e o valor cobrado naquela OS, já que os preços do catálogo mudam.

O cliente aprova ou recusa o orçamento. A OS passa pelos status aberta, em diagnóstico, aguardando aprovação, aprovada, em reparo, aguardando peça, pronta, entregue ou cancelada. Cada mudança fica num **histórico** com data/hora, funcionário e observação, e o cliente acompanha pelo número da OS e CPF.

As **peças** têm nome, categoria, fornecedor, preço de custo, preço de venda, quantidade em estoque e estoque mínimo; o sistema avisa quando o estoque chega ao mínimo. Os **fornecedores** têm nome, CNPJ, telefone e e-mail.

Ao final, a OS recebe a previsão e a data de entrega e um prazo de **garantia** (90 dias por padrão). O cliente pode pagar em uma ou mais vezes; cada **pagamento** registra data, valor, forma (dinheiro, PIX, débito ou crédito) e parcelas. O valor total da OS é calculado a partir dos serviços e peças, e o saldo é o total menos os pagamentos.

---

## 3. Requisitos e matriz de rastreabilidade

Os requisitos completos estão em `docs/atividades/05_Requisitos_Totais.pdf`. A matriz abaixo liga cada requisito à tela, às tabelas e ao objeto SQL que o atende.

### Requisitos funcionais

| RF | Requisito | Tela | Tabelas | SQL |
|---|---|---|---|---|
| RF01 | Login de funcionários | **Fora do escopo** (seção 13) | funcionario | coluna `senha_hash` existe, não é usada |
| RF02 | Perfis de acesso | **Fora do escopo** (seção 13) | funcionario | coluna `cargo` |
| RF03 | Gerenciar funcionários (desativar sem apagar) | Funcionários | funcionario | `salvar_funcionario()`, `definir_ativo_funcionario()` |
| RF04 | Categorias do técnico | Funcionários | tecnico_categoria | `salvar_funcionario(p_categorias)` |
| RF05 | Cadastrar cliente (CPF único, vários telefones) | Clientes, Nova OS | cliente, cliente_telefone | `salvar_cliente()` |
| RF06 | Consultar e editar cliente | Clientes, ficha do cliente | cliente, cliente_telefone | SELECT com filtro, `salvar_cliente()` |
| RF07 | Cadastrar aparelho | Ficha do cliente, Nova OS | aparelho | INSERT/UPDATE direto (RLS) |
| RF08 | Histórico do aparelho | Ficha do cliente | ordem_servico, aparelho | `vw_os_painel` filtrada por cliente |
| RF09 | Catálogo de marcas, modelos e categorias | Estoque > Aparelhos | marca, modelo, categoria | INSERT/UPDATE direto, `excluir_registro()` |
| RF10 | Abrir OS | Nova OS | ordem_servico, historico_status | `abrir_os()` |
| RF11 | Comprovante de entrada | Detalhe da OS > Comprovante | várias | `vw_os_painel` + itens, `window.print()` |
| RF12 | Atribuir técnico com sugestão | Nova OS, Detalhe > Resumo | funcionario, tecnico_categoria | `tecnicos_da_categoria()`, `atualizar_os()` |
| RF13 | Registrar diagnóstico | Detalhe > Resumo | ordem_servico | `atualizar_os()` |
| RF14 | Montar orçamento | Detalhe > Orçamento | os_servico, os_peca | `adicionar_servico_os()`, `adicionar_peca_os()`, `remover_*()`, `vw_os_totais` |
| RF15 | Aprovar ou recusar orçamento | Detalhe > Status | ordem_servico, historico_status | `mudar_status_os()` (grava `data_aprovacao`) |
| RF16 | Alterar status seguindo o fluxo | Detalhe > Status | ordem_servico | `transicoes_validas()`, `mudar_status_os()` |
| RF17 | Histórico de status automático | Detalhe > Status | historico_status | gravado dentro das funções de status |
| RF18 | Previsão de entrega | Nova OS, Detalhe > Resumo | ordem_servico | `abrir_os()`, `atualizar_os()` |
| RF19 | Registrar entrega e garantia | Detalhe > Entrega | ordem_servico, historico_status | `registrar_entrega()` |
| RF20 | Painel de OS com filtros e atrasadas | Ordens de serviço | 7 tabelas | `vw_os_painel` |
| RF21 | Consultar garantia ao abrir OS | Nova OS | ordem_servico | `verificar_garantia()` |
| RF22 | Catálogo de serviços | Estoque > Serviços | servico | INSERT/UPDATE direto |
| RF23 | Cadastro de peças | Estoque > Peças | peca | INSERT/UPDATE (sem `qtd_estoque`) |
| RF24 | Baixa e devolução de estoque | Detalhe > Orçamento / Status | peca, os_peca | `adicionar_peca_os()`, `remover_peca_os()`, `cancelar_os()` |
| RF25 | Entrada de estoque | Estoque > Peças | peca | `entrada_estoque()` |
| RF26 | Alerta de estoque mínimo | Início, Estoque | peca | `vw_pecas_estoque_baixo` |
| RF27 | Fornecedores | Estoque > Fornecedores | fornecedor | INSERT/UPDATE direto |
| RF28 | Registrar pagamento | Detalhe > Pagamentos | pagamento | `registrar_pagamento()` |
| RF29 | Saldo da OS | Detalhe da OS (topo) | os_servico, os_peca, pagamento | `vw_os_totais` |
| RF30 | Avisar entrega com saldo | Detalhe > Entrega | pagamento | `registrar_entrega(p_confirmar_saldo)` |
| RF31 | Acompanhamento pelo cliente | `/acompanhar` | várias | `consultar_os()` (SECURITY DEFINER) |
| RF32 | Aviso ao cliente (WhatsApp) | Detalhe da OS, ficha do cliente | cliente_telefone | link `wa.me` com mensagem pronta |
| RF33 | Relatório de faturamento | Relatórios | ordem_servico, os_* | `relatorio_faturamento()`, `vw_faturamento_mensal` |
| RF34 | Relatório de produtividade | Relatórios | funcionario, ordem_servico | `relatorio_produtividade()`, `vw_produtividade_tecnico` |
| RF35 | Indicadores do painel | Início | várias | `vw_painel_indicadores`, `vw_os_por_status` |

### Requisitos não funcionais

| RNF | Requisito | Como foi atendido |
|---|---|---|
| RNF01 | Web responsiva | Layout com barra lateral no computador e barra inferior no celular |
| RNF02 | MySQL normalizado até a 3FN | Modelo em 3FN mantido; o SGBD passou a ser PostgreSQL (justificativa na seção 9) |
| RNF03 | Senhas só como hash | Não se aplica sem login (seção 13); a coluna guarda `NAO_UTILIZADO` |
| RNF04 | Consulta do cliente só com nº + CPF | `consultar_os()` só retorna se os dois baterem |
| RNF05 | Hospedado com HTTPS | Vercel + Supabase |
| RNF06 | Painel em até 2 s | Views agregadas e índices nas FKs (migration 9) |
| RNF07 | pt-BR, dd/mm/aaaa, R$ | Formatação com `Intl` e fuso `America/Recife` |

### Regras de negócio

| RN | Regra | Onde é garantida |
|---|---|---|
| RN01 | CPF não repete | `UNIQUE` em `cliente.cpf` + mensagem em `salvar_cliente()` |
| RN02 | Em reparo só depois de aprovada | `mudar_status_os()` exige `data_aprovacao` |
| RN03 | Só técnico é responsável | `_exigir_tecnico()` nas funções de OS |
| RN04 | Valor copiado para a OS | `adicionar_*_os()` grava `valor_cobrado` / `valor_unitario` |
| RN05 | Sem estoque, sem peça | `UPDATE ... WHERE qtd_estoque >= qtd` + `RAISE EXCEPTION` (ROLLBACK) + `CHECK (qtd_estoque >= 0)` |
| RN06 | Garantia conta da entrega | `verificar_garantia()` usa `data_entrega + garantia_dias` |
| RN07 | Entregue/cancelada é só leitura | `_os_editavel()` em todas as funções que alteram a OS |

---

## 4. Etapas do projeto

| Etapa | Entrega | Arquivo |
|---|---|---|
| 1 | Reformulação do grupo e minimundo | `docs/atividades/01_Reformulacao_Grupo_e_Minimundo.pdf` |
| 2 | Cinco requisitos iniciais | `docs/atividades/02_5_Requisitos.pdf` |
| 3 | Lista de 40 questões | `docs/atividades/03_Lista_40_Questoes.pdf` |
| 4 | Banco normalizado (MER, MR, dicionário, DDL MySQL) | `docs/atividades/04_Banco_de_Dados_Normatizado.pdf`, `database/eletrofix_banco_mysql_original.sql` |
| 5 | Requisitos totais (35 RF, 7 RNF, 7 RN) | `docs/atividades/05_Requisitos_Totais.pdf` |
| 6 | Conversão para PostgreSQL sem mudar o modelo | `database/01_esquema.sql` |
| 7 | Views, funções, RLS e dados de exemplo | `supabase/migrations/`, `supabase/seed.sql` |
| 8 | Aplicação web e hospedagem | `src/`, este README |

---

## 5. Modelo entidade-relacionamento (MER)

```mermaid
erDiagram
    CLIENTE ||--o{ CLIENTE_TELEFONE : "tem"
    CLIENTE ||--o{ APARELHO : "possui"
    MARCA ||--o{ MODELO : "fabrica"
    CATEGORIA ||--o{ MODELO : "classifica"
    MODELO ||--o{ APARELHO : "identifica"
    APARELHO ||--o{ ORDEM_SERVICO : "gera"
    FUNCIONARIO ||--o{ ORDEM_SERVICO : "abre (atendente)"
    FUNCIONARIO |o--o{ ORDEM_SERVICO : "executa (técnico)"
    FUNCIONARIO ||--o{ TECNICO_CATEGORIA : "atende"
    CATEGORIA ||--o{ TECNICO_CATEGORIA : "é atendida"
    ORDEM_SERVICO ||--o{ OS_SERVICO : "contém"
    SERVICO ||--o{ OS_SERVICO : "aparece em"
    ORDEM_SERVICO ||--o{ OS_PECA : "utiliza"
    PECA ||--o{ OS_PECA : "aparece em"
    CATEGORIA ||--o{ PECA : "classifica"
    FORNECEDOR |o--o{ PECA : "fornece"
    ORDEM_SERVICO ||--o{ HISTORICO_STATUS : "registra"
    FUNCIONARIO ||--o{ HISTORICO_STATUS : "altera"
    ORDEM_SERVICO ||--o{ PAGAMENTO : "recebe"

    CLIENTE {
        int id_cliente PK
        varchar nome
        char cpf UK
        varchar email
        varchar logradouro
        varchar numero
        varchar bairro
        varchar cidade
        char uf
        timestamptz data_cadastro
    }
    CLIENTE_TELEFONE {
        int id_cliente PK,FK
        varchar telefone PK
    }
    APARELHO {
        int id_aparelho PK
        int id_cliente FK
        int id_modelo FK
        varchar numero_serie
        varchar cor
        varchar observacoes
    }
    MODELO {
        int id_modelo PK
        varchar nome
        int id_marca FK
        int id_categoria FK
    }
    MARCA {
        int id_marca PK
        varchar nome UK
    }
    CATEGORIA {
        int id_categoria PK
        varchar nome UK
    }
    FUNCIONARIO {
        int id_funcionario PK
        varchar nome
        char cpf UK
        varchar email UK
        varchar senha_hash
        varchar telefone
        enum cargo
        boolean ativo
    }
    TECNICO_CATEGORIA {
        int id_funcionario PK,FK
        int id_categoria PK,FK
    }
    ORDEM_SERVICO {
        int id_os PK
        int id_aparelho FK
        int id_atendente FK
        int id_tecnico FK
        timestamptz data_entrada
        varchar defeito_relatado
        varchar acessorios
        varchar diagnostico
        enum status
        timestamptz data_aprovacao
        date previsao_entrega
        timestamptz data_entrega
        int garantia_dias
    }
    SERVICO {
        int id_servico PK
        varchar descricao UK
        decimal valor_base
        int prazo_dias
    }
    OS_SERVICO {
        int id_os PK,FK
        int id_servico PK,FK
        int quantidade
        decimal valor_cobrado
    }
    PECA {
        int id_peca PK
        varchar nome
        int id_categoria FK
        int id_fornecedor FK
        decimal preco_custo
        decimal preco_venda
        int qtd_estoque
        int estoque_minimo
    }
    OS_PECA {
        int id_os PK,FK
        int id_peca PK,FK
        int quantidade
        decimal valor_unitario
    }
    FORNECEDOR {
        int id_fornecedor PK
        varchar nome
        char cnpj UK
        varchar telefone
        varchar email
    }
    HISTORICO_STATUS {
        int id_historico PK
        int id_os FK
        int id_funcionario FK
        enum status
        timestamptz data_hora
        varchar observacao
    }
    PAGAMENTO {
        int id_pagamento PK
        int id_os FK
        timestamptz data_pagamento
        decimal valor
        enum forma
        int parcelas
    }
```

### Diagrama do modelo relacional

Gerado a partir do esquema por `python database/gerar_diagrama.py` (também aparece no app, em Banco de dados > Modelo):

![Modelo relacional](docs/mr.png)

---

## 6. Do MER ao modelo relacional (MR)

| # | Regra aplicada | Elemento do MER | Resultado no MR |
|---|---|---|---|
| 1 | Entidade forte vira tabela com PK própria | Cliente, Funcionário, Marca, Categoria, Serviço, Fornecedor, Peça | Tabelas com PK `id_*` (IDENTITY) |
| 2 | Atributo composto vira várias colunas | Endereço do cliente | `logradouro`, `numero`, `bairro`, `cidade`, `uf` |
| 3 | Atributo multivalorado vira tabela própria | Telefones do cliente | `cliente_telefone(id_cliente, telefone)`, PK composta |
| 4 | Relacionamento 1:N: FK no lado N | Cliente possui Aparelho | `aparelho.id_cliente` |
| 5 | 1:N | Marca fabrica Modelo / Categoria classifica Modelo | `modelo.id_marca`, `modelo.id_categoria` |
| 6 | 1:N | Modelo identifica Aparelho | `aparelho.id_modelo` |
| 7 | 1:N | Aparelho gera OS | `ordem_servico.id_aparelho` |
| 8 | Dois relacionamentos 1:N com a mesma entidade (papéis) | Funcionário abre / executa OS | `id_atendente` (NOT NULL) e `id_tecnico` (NULL até ser atribuído) |
| 9 | N:N vira tabela associativa com PK composta | Técnico atende Categoria | `tecnico_categoria` |
| 10 | N:N com atributos do relacionamento | OS contém Serviço | `os_servico` com `quantidade` e `valor_cobrado` |
| 11 | N:N com atributos do relacionamento | OS utiliza Peça | `os_peca` com `quantidade` e `valor_unitario` |
| 12 | 1:N (participação opcional) | Fornecedor fornece Peça | `peca.id_fornecedor` aceita NULL |
| 13 | Entidade fraca / dependente com PK própria | Histórico de status, Pagamento | `historico_status.id_os`, `pagamento.id_os` |
| 14 | Domínio fechado vira tipo ENUM | cargo, status, forma de pagamento | `cargo_funcionario`, `status_os`, `forma_pagamento` |
| 15 | Atributo derivado não é armazenado | Valor total e saldo da OS | Calculados na view `vw_os_totais` |

---

## 7. Dicionário de dados

O dicionário completo é lido **em tempo real do catálogo do PostgreSQL** pela função `dicionario_dados()` e aparece no app em **Banco de dados > Dicionário de dados** (86 colunas). Todas as tabelas e colunas têm `COMMENT`. Resumo:

| Tabela | Descrição | Colunas principais e restrições |
|---|---|---|
| categoria | Tipo de aparelho atendido | `id_categoria` PK; `nome` VARCHAR(40) NOT NULL UNIQUE |
| marca | Fabricante | `id_marca` PK; `nome` VARCHAR(50) NOT NULL UNIQUE |
| modelo | Modelo comercial | `id_modelo` PK; `nome` VARCHAR(80); FK `id_marca`, `id_categoria`; UNIQUE (id_marca, nome) |
| cliente | Quem deixa aparelhos | `id_cliente` PK; `cpf` CHAR(11) NOT NULL UNIQUE; endereço em 5 colunas; `data_cadastro` DEFAULT now() |
| cliente_telefone | Telefones (multivalorado) | PK (id_cliente, telefone); FK `id_cliente` ON DELETE CASCADE |
| funcionario | Usuários internos | `id_funcionario` PK; `cpf`, `email` UNIQUE; `cargo` ENUM; `ativo` DEFAULT TRUE |
| tecnico_categoria | Categorias de cada técnico (N:N) | PK (id_funcionario, id_categoria); 2 FKs |
| aparelho | Equipamento de um cliente | `id_aparelho` PK; FK `id_cliente`, `id_modelo`; `numero_serie`, `cor`, `observacoes` |
| servico | Catálogo de serviços | `descricao` UNIQUE; `valor_base` DECIMAL(10,2) CHECK ≥ 0; `prazo_dias` DEFAULT 3 |
| fornecedor | Empresas que fornecem peças | `cnpj` CHAR(14) UNIQUE |
| peca | Peças em estoque | FK `id_categoria`, `id_fornecedor` (opcional); preços CHECK ≥ 0; `qtd_estoque` CHECK ≥ 0 |
| ordem_servico | Atendimento do aparelho | FK aparelho, atendente, técnico; `status` ENUM DEFAULT 'ABERTA'; `garantia_dias` DEFAULT 90 |
| os_servico | Serviços da OS (N:N) | PK (id_os, id_servico); `quantidade` CHECK > 0; `valor_cobrado` |
| os_peca | Peças da OS (N:N) | PK (id_os, id_peca); `quantidade` CHECK > 0; `valor_unitario` |
| historico_status | Linha do tempo da OS | FK `id_os` (CASCADE), `id_funcionario`; `data_hora` DEFAULT now() |
| pagamento | Pagamentos da OS | `valor` CHECK > 0; `forma` ENUM; `parcelas` CHECK 1 a 12 |

O dicionário detalhado (tipo, restrição e descrição de cada atributo) também está em `docs/atividades/04_Banco_de_Dados_Normatizado.pdf`, seção 7.

---

## 8. Normalização

**Ponto de partida:** a loja usava uma única "ficha de OS" em planilha:

> nº OS, data, nome do cliente, CPF, endereço, **telefones** ("87 99999-0001 / 87 3761-0001"), **aparelho** ("Galaxy A54 Samsung celular"), nº de série, defeito, técnico, telefone do técnico, **serviço 1, valor 1, serviço 2, valor 2...**, **peça 1, qtd 1, preço 1...**, status, valor pago

Anomalias: não dá para cadastrar uma peça ou cliente sem abrir uma OS (**inserção**); apagar a única OS de um cliente apaga o cliente (**remoção**); mudar o endereço exige alterar todas as OS (**atualização**).

### 1FN: atributos atômicos, sem grupos repetidos

| Problema | Solução |
|---|---|
| "telefones" com vários valores | Tabela `cliente_telefone` com PK composta |
| "endereço" composto | Colunas logradouro, numero, bairro, cidade, uf |
| "aparelho" mistura modelo, marca e categoria | Colunas separadas |
| Grupos serviço 1, serviço 2... e peça 1, peça 2... | Tabelas `os_servico` e `os_peca` |
| Vários pagamentos | Tabela `pagamento`, uma linha por pagamento |

### 2FN: sem dependência parcial da chave composta

| Tabela | Dependência parcial | Solução |
|---|---|---|
| os_peca (id_os, id_peca, nome_peca, preco_venda, qtd) | nome e preço dependem só de id_peca | Tabela `peca`; em `os_peca` fica o preço **praticado** (depende da chave inteira) |
| os_servico (id_os, id_servico, descricao, valor_base, qtd) | descrição e valor base dependem só de id_servico | Tabela `servico` |
| OS com dados do cliente | dependem só do cliente | Tabelas `cliente` e `aparelho` |

### 3FN: sem dependência transitiva

| Dependência transitiva | Solução |
|---|---|
| id_aparelho → modelo → marca, categoria | Tabelas `modelo`, `marca`, `categoria` |
| id_os → técnico → telefone do técnico | Tabela `funcionario`; a OS guarda só `id_tecnico` e `id_atendente` |
| id_peca → fornecedor → CNPJ, telefone | Tabela `fornecedor` |
| Valor total da OS (derivado) | **Não é gravado**: é calculado com SUM em `vw_os_totais` |

---

## 9. SQL: MySQL, PostgreSQL e Supabase

### Por que Supabase (PostgreSQL) e não MySQL

O RNF02 previa MySQL. A troca para PostgreSQL no Supabase foi feita porque:

1. **Hospedagem gratuita com HTTPS** (RNF05): o Supabase oferece Postgres gerenciado no plano free; MySQL gratuito e confiável na nuvem é raro.
2. **Regras no banco**: funções PL/pgSQL rodam como uma transação inteira; a regra de negócio fica no SGBD, perto dos dados, que é o foco da disciplina.
3. **Segurança sem servidor próprio**: RLS (Row Level Security) e GRANT por coluna permitem que o front fale direto com o banco sem expor operações perigosas.
4. **Ferramentas para estudo**: SQL Editor e Schema Visualizer no navegador.

**O modelo não mudou:** as mesmas 16 tabelas, colunas, chaves, tipos e restrições do script MySQL original (`database/eletrofix_banco_mysql_original.sql`). Só a sintaxe foi traduzida.

### Equivalências de sintaxe

| MySQL (original) | PostgreSQL (atual) |
|---|---|
| `INT AUTO_INCREMENT PRIMARY KEY` | `INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY` |
| `ENUM('A','B')` na coluna | `CREATE TYPE ... AS ENUM ('A','B')` e a coluna usa o tipo |
| `DATETIME DEFAULT CURRENT_TIMESTAMP` | `TIMESTAMPTZ DEFAULT now()` (guarda fuso) |
| `CONCAT(a, ' ', b)` | `a \|\| ' ' \|\| b` (CONCAT também existe) |
| `DATE_FORMAT(d, '%Y-%m')` | `date_trunc('month', d)` ou `to_char(d, 'YYYY-MM')` |
| `DATEDIFF(a, b)` | `a::date - b::date` |
| `IFNULL(x, 0)` | `COALESCE(x, 0)` |
| `LIMIT 10` | `LIMIT 10` (igual) |
| `START TRANSACTION` | `BEGIN` |
| Stored procedure | Função `CREATE FUNCTION ... LANGUAGE plpgsql` |
| `SIGNAL SQLSTATE '45000'` | `RAISE EXCEPTION '...'` |
| `CREATE DATABASE` / `USE` | Não usado: o Supabase já entrega o banco `postgres`, schema `public` |
| `CHARACTER SET utf8mb4` | UTF-8 é o padrão |

### Onde está cada parte do SQL

| Arquivo | Conteúdo |
|---|---|
| `database/01_esquema.sql` | **DDL**: tipos ENUM, 16 tabelas, chaves, CHECKs e COMMENTs |
| `database/02_dados_exemplo.sql` = `supabase/seed.sql` | **DML**: dados fictícios (15 clientes, 25 aparelhos, 5 funcionários, 13 serviços, 21 peças, 31 OS em 3 meses) |
| `database/03_consultas.sql` | **DQL** do painel e relatórios, **DML** de exemplo e **DTL** manual |
| `supabase/migrations/` | As 9 migrations aplicadas no Supabase (esquema, views, funções, RLS, índices) |

### Como usar o SQL Editor do Supabase

1. No painel do projeto, abra **SQL Editor** > **New query**.
2. Cole uma consulta de `database/03_consultas.sql` e clique em **Run** (ou Ctrl+Enter).
3. Para ver a definição de uma view ou função: `SELECT codigo_sql('vw_os_painel');`
4. **Schema Visualizer** (menu Database > Schema Visualizer) desenha as tabelas e FKs, equivalente ao diagrama `docs/mr.png` da seção 5. Para anexar o print dele, salve em `docs/prints/07_schema_visualizer.png` e adicione aqui `![Schema Visualizer](docs/prints/07_schema_visualizer.png)`.

### Exemplos por categoria

**DDL**: criação da tabela de itens de peça da OS:

```sql
CREATE TABLE os_peca (
    id_os          INT NOT NULL,
    id_peca        INT NOT NULL,
    quantidade     INT NOT NULL DEFAULT 1 CHECK (quantidade > 0),
    valor_unitario DECIMAL(10,2) NOT NULL CHECK (valor_unitario >= 0),
    PRIMARY KEY (id_os, id_peca),
    CONSTRAINT fk_osp_os   FOREIGN KEY (id_os)   REFERENCES ordem_servico(id_os) ON DELETE CASCADE,
    CONSTRAINT fk_osp_peca FOREIGN KEY (id_peca) REFERENCES peca(id_peca)
);
```

**DML**: novo serviço e reajuste de preço (as OS antigas não mudam, RN04):

```sql
INSERT INTO servico (descricao, valor_base, prazo_dias) VALUES ('Troca de alto-falante', 70.00, 2);
UPDATE servico SET valor_base = ROUND(valor_base * 1.10, 2) WHERE descricao = 'Troca de tela';
```

**DQL**: total, pago e saldo de cada OS sem gravar o total (3FN):

```sql
SELECT os.id_os,
       COALESCE(s.total,0) + COALESCE(p.total,0)                       AS valor_total,
       COALESCE(pg.pago,0)                                             AS valor_pago,
       COALESCE(s.total,0) + COALESCE(p.total,0) - COALESCE(pg.pago,0) AS saldo
FROM ordem_servico os
LEFT JOIN (SELECT id_os, SUM(quantidade*valor_cobrado)  total FROM os_servico GROUP BY id_os) s  ON s.id_os  = os.id_os
LEFT JOIN (SELECT id_os, SUM(quantidade*valor_unitario) total FROM os_peca    GROUP BY id_os) p  ON p.id_os  = os.id_os
LEFT JOIN (SELECT id_os, SUM(valor) pago FROM pagamento GROUP BY id_os)                      pg ON pg.id_os = os.id_os;
```

**DTL**: transações (seção 10 tem o detalhe):

```sql
BEGIN;
  UPDATE peca SET qtd_estoque = qtd_estoque - 1 WHERE id_peca = 4 AND qtd_estoque >= 1;
  INSERT INTO os_peca (id_os, id_peca, quantidade, valor_unitario)
  SELECT 21, 4, 1, preco_venda FROM peca WHERE id_peca = 4;
COMMIT;      -- ou ROLLBACK; se o UPDATE não achou estoque
```

---

## 10. Integridade dos dados

### Restrições declarativas (no DDL)

- **PK** em todas as tabelas; **PK composta** nas associativas (`os_servico`, `os_peca`, `tecnico_categoria`, `cliente_telefone`).
- **FK** em todos os relacionamentos. `ON DELETE CASCADE` só onde o filho não existe sem o pai (telefones, itens e histórico da OS). Nas demais, a FK **impede** apagar o pai em uso (ex.: cliente com aparelho).
- **UNIQUE**: CPF do cliente e do funcionário, e-mail do funcionário, CNPJ, nome de marca/categoria/serviço, (marca, nome) do modelo.
- **CHECK**: preços ≥ 0, quantidades > 0, `qtd_estoque >= 0`, `valor > 0` no pagamento, parcelas de 1 a 12, `garantia_dias >= 0`.
- **ENUM**: só os status, cargos e formas de pagamento válidos.
- **NOT NULL / DEFAULT**: datas de entrada, status inicial ABERTA, garantia de 90 dias.

### Transações nas funções (DTL)

No Supabase, o app chama funções PL/pgSQL por RPC (`supabase.rpc('adicionar_peca_os', {...})`). **Cada chamada é uma transação**: se qualquer comando falhar ou a função fizer `RAISE EXCEPTION`, o PostgreSQL desfaz tudo (ROLLBACK). Por isso o front nunca deixa o banco "pela metade".

| Função | O que faz na mesma transação |
|---|---|
| `abrir_os` | INSERT da OS + INSERT do histórico ABERTA |
| `adicionar_peca_os` | Copia `preco_venda`, baixa o estoque com `WHERE qtd_estoque >= qtd`; se nenhuma linha mudou, `RAISE EXCEPTION 'Estoque insuficiente...'` e o front mostra o aviso |
| `remover_peca_os` | DELETE do item + devolve ao estoque |
| `mudar_status_os` | Valida a transição, UPDATE do status (+ `data_aprovacao`) + INSERT no histórico |
| `cancelar_os` | Devolve todas as peças, status CANCELADA, histórico |
| `registrar_entrega` | Exige PRONTA, avisa saldo devedor, grava `data_entrega`, garantia e histórico |
| `registrar_pagamento` | Recusa valor acima do saldo e parcelas fora do crédito |

**Equivalente manual** do que `adicionar_peca_os()` faz:

```sql
-- Caso com estoque: confirma
BEGIN;
  UPDATE peca SET qtd_estoque = qtd_estoque - 1
   WHERE id_peca = 11 AND qtd_estoque >= 1;          -- UPDATE 1
  INSERT INTO os_peca (id_os, id_peca, quantidade, valor_unitario)
  SELECT 32, 11, 1, preco_venda FROM peca WHERE id_peca = 11;
COMMIT;

-- Caso sem estoque: desfaz
BEGIN;
  UPDATE peca SET qtd_estoque = qtd_estoque - 3
   WHERE id_peca = 11 AND qtd_estoque >= 3;          -- UPDATE 0: não há estoque
ROLLBACK;                                            -- nada foi gravado
```

**SAVEPOINT:** a função `demonstrar_rollback()` (botão **Executar** em Banco de dados > Consultas SQL) baixa o estoque de uma peça dentro de um bloco `BEGIN ... EXCEPTION`, força um erro e mostra que a quantidade voltou ao valor anterior.

### Teste ponta a ponta realizado

Fluxo feito pela interface, conferido no banco depois:
abrir OS 32 (Dell Inspiron da Juliana) → orçamento com "Troca de teclado de notebook" e 1 "Teclado Inspiron 15" (pedir 3 deu "Estoque insuficiente" e nada foi gravado; com 1, o estoque foi de 2 para 1) → em diagnóstico → aguardando aprovação → aprovada → em reparo → pronta → tentativa de entregar com saldo (aviso) → pagamento PIX de R$ 270,00 → entregue (garantia até 03/03/2027, OS bloqueada) → `/acompanhar` com nº 32 e CPF errado (nada exibido) e com o CPF certo (andamento completo).

---

## 11. Arquitetura

```
Navegador (React)  ──supabase-js (chave anon, HTTPS)──>  Supabase / PostgREST  ──>  PostgreSQL
   telas                                                    /rest/v1/<view>            views (leitura)
                                                            /rest/v1/rpc/<função>      funções PL/pgSQL (escrita crítica)
                                                            /rest/v1/<tabela>          INSERT/UPDATE de cadastros (RLS)
```

Não há servidor próprio: o front fala direto com o banco, e **as regras ficam no banco**.

### Views (leitura)

| View | Uso |
|---|---|
| `vw_os_totais` | Total de serviços, peças, total, pago e saldo por OS |
| `vw_os_painel` | Lista de OS com cliente, aparelho, técnico, atendente, atraso e totais |
| `vw_pecas_estoque_baixo` | Peças no mínimo ou abaixo, com sugestão de compra |
| `vw_painel_indicadores`, `vw_os_por_status` | Painel inicial |
| `vw_faturamento_mensal`, `vw_produtividade_tecnico`, `vw_servicos_mais_realizados`, `vw_pecas_mais_usadas` | Relatórios gerais |

Todas usam `security_invoker = true` (respeitam o RLS de quem consulta).

### Funções (RPC)

- **OS:** `abrir_os`, `atualizar_os`, `adicionar_servico_os`, `remover_servico_os`, `adicionar_peca_os`, `remover_peca_os`, `mudar_status_os`, `cancelar_os`, `registrar_pagamento`, `registrar_entrega`, `transicoes_validas`, `verificar_garantia`, `tecnicos_da_categoria`.
- **Cadastros:** `salvar_cliente`, `salvar_funcionario`, `definir_ativo_funcionario`, `entrada_estoque`, `excluir_registro`.
- **Relatórios:** `relatorio_faturamento`, `relatorio_produtividade`, `relatorio_servicos`, `relatorio_pecas` (com período).
- **Acadêmicas / públicas:** `consultar_os`, `dicionario_dados`, `contagem_tabelas`, `codigo_sql`, `demonstrar_rollback`.
- Funções internas começam com `_` (`_os_editavel`, `_exigir_tecnico`...) e **não** podem ser chamadas pelo app.

### Fluxo de status da OS

```mermaid
stateDiagram-v2
    [*] --> ABERTA : abrir_os
    ABERTA --> EM_DIAGNOSTICO : exige técnico
    EM_DIAGNOSTICO --> AGUARDANDO_APROVACAO : exige orçamento
    AGUARDANDO_APROVACAO --> APROVADA : grava data_aprovacao
    AGUARDANDO_APROVACAO --> EM_DIAGNOSTICO : cliente pediu revisão
    APROVADA --> EM_REPARO
    EM_REPARO --> AGUARDANDO_PECA
    AGUARDANDO_PECA --> EM_REPARO
    EM_REPARO --> PRONTA
    PRONTA --> ENTREGUE : registrar_entrega
    ABERTA --> CANCELADA
    EM_DIAGNOSTICO --> CANCELADA
    AGUARDANDO_APROVACAO --> CANCELADA : orçamento recusado
    APROVADA --> CANCELADA
    EM_REPARO --> CANCELADA
    AGUARDANDO_PECA --> CANCELADA
    ENTREGUE --> [*]
    CANCELADA --> [*] : peças voltam ao estoque
```

### Segurança: RLS e permissões

O sistema **não tem login** (seção 13), então tudo que o navegador faz usa o papel `anon` do Supabase. As permissões foram desenhadas para que o navegador **não consiga fazer operações perigosas direto nas tabelas**:

| O quê | Permissão do `anon` |
|---|---|
| Todas as 16 tabelas | RLS ligado; **SELECT** liberado (política `leitura_publica`) |
| Cadastros: categoria, marca, modelo, cliente, aparelho, servico, fornecedor | INSERT e UPDATE (políticas `cadastro_inserir` e `cadastro_alterar`) |
| peca | INSERT e UPDATE **por coluna**, sem `qtd_estoque` (estoque só muda pelas funções) |
| ordem_servico, os_servico, os_peca, historico_status, pagamento, funcionario, tecnico_categoria, cliente_telefone | **Sem** INSERT/UPDATE direto: só pelas funções |
| DELETE em qualquer tabela | **Negado**; exclusão de cadastros só por `excluir_registro()` |
| Funções `_` internas | EXECUTE revogado |

**Security Advisor do Supabase** (rodado em 03/12/2026):

- Corrigido: views com `security_invoker`, `search_path` fixo em todas as funções, funções de leitura acadêmica trocadas para SECURITY INVOKER, EXECUTE revogado de `PUBLIC`/`authenticated` e das funções internas.
- **Permanecem 17 avisos** "Public Can Execute SECURITY DEFINER Function" (`abrir_os`, `adicionar_peca_os`, `consultar_os`...). São **intencionais**: sem login, o app inteiro roda como `anon`, e essas funções são o **único** caminho de escrita nas tabelas críticas. Elas precisam ser SECURITY DEFINER justamente porque o `anon` não tem INSERT/UPDATE nessas tabelas. Só seria possível eliminar esses avisos com autenticação (fora do escopo).
- **Performance Advisor:** apontou 14 FKs sem índice; corrigido na migration 9 (`20261203130009_indices_fk.sql`). Depois disso, restam só avisos informativos de "índice ainda não usado", normais em índices recém-criados com tabelas pequenas (com poucos registros o PostgreSQL prefere varrer a tabela).

### Estrutura de pastas

```
database/          esquema, dados de exemplo, consultas e gerador do diagrama
docs/              atividades (PDF), mr.png e prints
supabase/
  migrations/      9 migrations, na ordem em que foram aplicadas
  seed.sql         dados de exemplo (cópia de database/02_dados_exemplo.sql)
src/
  lib/             cliente Supabase, formatação pt-BR, contexto (funcionário, toasts)
  components/      UI, layout, formulários de cliente e aparelho
  pages/           Painel, OS (lista, nova, detalhe, comprovante), Clientes, Estoque,
                   Funcionários, Relatórios, Banco de dados, Acompanhar
```

---

## 12. Como rodar e como hospedar

### Pré-requisitos

- Node.js 20 ou mais novo
- Uma conta gratuita no [Supabase](https://supabase.com) e outra na [Vercel](https://vercel.com)
- (Opcional) [Supabase CLI](https://supabase.com/docs/guides/cli)

### Passo 1: criar o banco no Supabase

1. Em supabase.com, **New project**. Escolha um nome (ex.: `zezinho-assistencia`), uma senha forte para o banco e a região **South America (São Paulo)**.
2. Aplique as migrations. Escolha **um** dos caminhos:
   - **SQL Editor (mais simples):** abra cada arquivo de `supabase/migrations/` **na ordem** (130001 a 130009), cole no SQL Editor e clique em Run.
   - **Supabase CLI:**
     ```powershell
     npx supabase login
     ```
     ```powershell
     npx supabase link --project-ref SEU_PROJECT_REF
     ```
     ```powershell
     npx supabase db push
     ```
3. Carregue os dados de exemplo: cole `supabase/seed.sql` no SQL Editor e rode.
4. Confira: `SELECT * FROM contagem_tabelas();` deve listar as 16 tabelas com registros.

### Passo 2: pegar a URL e a chave pública

Em **Project Settings > API** (ou **Connect**), copie:

- **Project URL** (`https://xxxx.supabase.co`)
- **anon / publishable key** (a pública)

> **Nunca** use a chave `service_role` (ou "secret") no front nem a coloque no `.env` deste projeto. Ela ignora o RLS.

### Passo 3: rodar no seu computador

```powershell
npm install
```

Copie `.env.example` para `.env` e preencha:

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon
```

```powershell
npm run dev
```

Abra `http://localhost:5173`. Para gerar a versão de produção: `npm run build` (a pasta `dist/` é o site).

### Passo 4: publicar na Vercel

1. Envie o projeto para um repositório no GitHub (o `.env` **não** vai junto, está no `.gitignore`).
2. Em vercel.com, **Add New > Project** e importe o repositório. A Vercel detecta o Vite sozinha (build `npm run build`, saída `dist`).
3. Em **Environment Variables**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os mesmos valores do `.env`.
4. Clique em **Deploy**. O `vercel.json` já faz as rotas do React funcionarem ao recarregar a página.
5. Coloque o link gerado na seção 1 deste README. Use o domínio principal (`nome-do-projeto.vercel.app`), não o endereço com código da publicação (`...-xxxxxxx-usuario-projects.vercel.app`): esse segundo pede login da Vercel.

### Recriar o diagrama

```powershell
pip install pillow
```

```powershell
python database/gerar_diagrama.py
```

---

## 13. Limitações

- **Sem login (RF01, RF02 e RNF03 fora do escopo).** O foco da disciplina é o banco de dados; autenticação exigiria Supabase Auth, telas de login, recuperação de senha e políticas RLS por usuário, o que aumentaria muito o escopo. No lugar, o topo da tela tem o seletor **"Funcionário em atendimento"** (guardado no navegador), usado para registrar quem abriu a OS e quem mudou cada status. A coluna `funcionario.senha_hash` continua no modelo (que não foi alterado) e guarda o texto `NAO_UTILIZADO`.
- **Dados abertos.** Sem login, qualquer pessoa com o link pode ver e alterar os cadastros e as OS (sempre pelas regras das funções). Por isso o sistema usa **somente dados fictícios**.
- **Perfis de acesso.** Como não há login, todos os funcionários veem todas as telas. O cargo é usado nas regras do banco (só técnico pode ser responsável pela OS, RN03).
- **Aviso ao cliente (RF32)** abre o WhatsApp com a mensagem pronta (`wa.me`); não há envio automático nem e-mail.
- **Avisos do Security Advisor** sobre funções SECURITY DEFINER executáveis por `anon` permanecem pela mesma razão (seção 11).
- **SGBD diferente do RNF02** (PostgreSQL em vez de MySQL), com o modelo relacional idêntico (seção 9).
- **Lucro estimado** das peças usa o preço de custo atual, não o custo da época da compra (o modelo guarda só o custo vigente).
