# Tech 8 — Arquitetura e operação

Este documento descreve a versão de demonstração presente no código, não um sistema de produção.

## C4 — Contexto

```mermaid
flowchart TB
    gestor["Gestor<br/>Pessoa<br/>Administra catálogo, pedidos e usuários"]
    vendedor["Vendedor<br/>Pessoa<br/>Consulta produtos e registra pedidos"]
    loja["Lili&Gu<br/>Sistema de software<br/>Gestão de loja infantil"]
    gestor -->|"Gerencia dados via HTTP"| loja
    vendedor -->|"Utiliza via HTTP"| loja
    classDef pessoa fill:#08427b,stroke:#052e56,color:#fff
    classDef sistema fill:#1168bd,stroke:#0b4884,color:#fff
    class gestor,vendedor pessoa
    class loja sistema
```

## C4 — Contêineres

```mermaid
flowchart TB
    usuario["Usuário<br/>Pessoa"]
    subgraph loja["Sistema Lili&Gu — demonstração"]
        proxy["Nginx<br/>Proxy reverso"]
        web["Frontend<br/>React / Vite<br/>Interface"]
        api["Backend<br/>Node.js / Express<br/>API e dados em memória"]
        redis[("Redis<br/>Cache e Pub/Sub")]
        proxy <-->|"Entrega interface / chamadas HTTP"| web
        proxy -->|"Encaminha API, saúde e uploads"| api
        api -->|"Cache e eventos / RESP"| redis
    end
    usuario -->|"Acessa via HTTP"| proxy
    classDef pessoa fill:#08427b,stroke:#052e56,color:#fff
    classDef container fill:#1168bd,stroke:#0b4884,color:#fff
    class usuario pessoa
    class proxy,web,api,redis container
```

## ADRs

### ADR-001: monólito modular como evolução

- **Problema:** manter uma solução pequena e compreensível para uma loja.
- **Decisão:** manter um backend único, separando infraestrutura de cache/eventos em serviço próprio; `app.ts` ainda concentra rotas e dados simulados.
- **Consequências:** menos complexidade operacional; crescimento exige extrair controllers, serviços e repositórios por contexto. Não há microsserviços.

### ADR-002: PostgreSQL como banco-alvo, ainda não integrado

- **Problema:** produtos, pedidos e estoque requerem persistência e transações.
- **Decisão:** adotar PostgreSQL como destino da evolução, compatível com o provider do schema Prisma existente; Redis permanece cache e transporte efêmero, não banco principal.
- **Alternativas:** SQLite para avaliação local simples, MySQL (usado na configuração Docker antiga, incompatível com o schema PostgreSQL).
- **Consequências:** PostgreSQL permite transações e integridade, mas exige serviço, migrações e backup. **Nesta versão a API usa arrays em memória, não Prisma/PostgreSQL**; reiniciar apaga usuários e dados de negócio. O Compose não inicia um banco que a API não utiliza.

## DDD — Context map

```mermaid
flowchart LR
    Identidade["Identidade e acesso<br/>apoio"]
    Catalogo["Catálogo e estoque<br/>principal"]
    Vendas["Pedidos e vendas<br/>principal"]
    Financeiro["Financeiro<br/>apoio"]
    Identidade -->|"autorização"| Catalogo
    Identidade -->|"autorização"| Vendas
    Catalogo -->|"produto, preço e estoque"| Vendas
    Vendas -->|"informações de venda (evolução)"| Financeiro
```

- **Bounded contexts:** Identidade (usuário/perfil), Catálogo e Estoque (produto/categoria/quantidade), Vendas (pedido/itens), Financeiro (transações). Os limites são lógicos: hoje compartilham um processo e arrays.
- **Catálogo e Estoque:** entidades `Produto` e `Categoria`, identificadas por ID; possíveis value objects `Preco` (valor monetário e moeda) e `QuantidadeEstoque` (inteiro não negativo); agregado `Produto` com raiz Produto, que controla seu estoque. Os value objects são proposta de modelagem e ainda não são classes no código.
- A integração de vendas com financeiro indicada é uma evolução, não fluxo automático implementado.

## Cenários e objetivos de qualidade

Metas propostas, não resultados medidos:

| Cenário | SLI | SLO proposto | Coleta |
|---|---|---|---|
| Usuário lista produtos durante funcionamento normal | Percentil 95 da duração HTTP | p95 abaixo de 500 ms em 5 min | Logs `duracao_ms`, agregados por rota |
| Usuário tenta acessar o serviço | Percentual de respostas bem-sucedidas de `/health` | 99% por mês | Sondagem externa periódica |
| Redis cai | Tempo para responder usando memória | p95 abaixo de 1 s | Logs de erro e duração |

Esses objetivos não têm medição contínua nem garantia implementada. `/health` confirma apenas o processo HTTP; não comprova disponibilidade do Redis ou persistência.

## Resiliência e observabilidade

**Implementado:** reconexão do cliente Redis, cache-aside com TTL de 60 s, invalidação nas alterações de catálogo e estoque, fallback para dados locais se o Redis falhar, timeout de conexão/leitura no proxy, logs HTTP com status/duração e logs de cache/publicação/consumo. Se a invalidação falha, o cache fica desativado até reinicialização ou reconexão segura. Pub/Sub é melhor esforço: mensagens não são persistidas e podem ser perdidas. Não há retry de publicação nem circuit breaker implementado.

**Plano:** coletar taxa e p95 de requisições, contagem de 5xx, cache HIT/MISS/BYPASS, falhas de conexão Redis e eventos publicados/consumidos; centralizar logs sem senhas/tokens, correlacionar requisições e alertar sobre disponibilidade, erro e latência. Eventos críticos futuramente devem usar fila persistente/outbox e consumidores idempotentes.

**Limite importante:** como a fonte de dados é local ao processo, usar apenas **uma instância do backend**. Escalar réplicas com os arrays atuais gera dados divergentes; primeiro integrar banco compartilhado e rever consistência do cache.

## Deploy e runbook

- **CI:** `.github/workflows/ci.yml` instala, testa e compila. O job de deploy é apenas esqueleto manual, sem ambiente ou credenciais configurados.
- **Estratégia proposta:** deploy simples de uma versão identificada por tag após CI; manter imagem anterior para rollback. HTTP em `http://localhost:8080` é apenas demonstração. Para produção, configurar HTTPS, segredos, autenticação real e persistência.
- **Incidente:** (1) verificar acesso e `/health`; (2) executar `docker compose -p liligu-tech8 ps` e `docker compose -p liligu-tech8 logs --tail=100 backend redis nginx`; (3) se Redis estiver indisponível, verificar logs e reiniciar apenas o serviço afetado com `docker compose -p liligu-tech8 restart redis`; (4) se a última versão causar erro, restaurar a versão de imagem anterior conforme a plataforma; (5) verificar novamente saúde, login e lista; (6) registrar horários, impacto e causa. Reiniciar o backend **apaga dados em memória**; não há backup recuperável nesta versão.
