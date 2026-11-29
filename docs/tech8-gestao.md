# Tech 8 — Planejamento e gestão

## Cynefin e abordagem

Classificação proposta: **complexo**. O domínio da loja é conhecido, mas a integração entre catálogo, estoque, eventos e infraestrutura exige descobrir consequências por experimentação. A abordagem recomendada é **ágil com Kanban**: quebrar o trabalho em histórias, validar em incrementos e ajustar a prioridade. Essa classificação é uma análise do projeto, não uma evidência de reuniões realizadas.

## Quadro Jira — em andamento

O quadro **Lili&Gu - Tech Forge 8** foi criado, com tarefas atribuídas e estados de progresso. A [captura do quadro](evidencias/jira-quadro.png) registra um momento do trabalho. Continuar cadastrando e atualizando histórias e tarefas conforme o trabalho efetivamente realizado, incluindo a versão de entrega; disponibilizar evidências ou link acessível ao avaliador. Não preencher datas, nomes de equipe ou status que não correspondam à realidade.

## Product backlog priorizado

| Prioridade | Tipo | História | Critérios de aceite verificáveis |
|---|---|---|---|
| P1 | Story | Como gestor, quero listar produtos rapidamente para consultar o catálogo. | GET autenticado sem filtro responde lista; primeira consulta usa MISS, repetida usa HIT; TTL é 60 s. |
| P1 | Story | Como gestor, quero atualizar produtos sem manter informações antigas no cache. | Criar, editar e excluir invalidam a lista; pedido que altera estoque também invalida; nova leitura reflete a alteração. |
| P1 | Story | Como desenvolvedor, quero receber eventos do catálogo para acompanhar mudanças. | Alteração publica tipo e ID no canal Redis; consumidor inscrito registra mensagem no log; falhas são registradas. |
| P1 | Task | Como avaliador, quero iniciar a aplicação por Compose com proxy reverso. | Redis, backend, frontend e Nginx são definidos; `/api` preserva o prefixo e `/` encaminha à interface. |
| P2 | Task | Como avaliador, quero conhecer a arquitetura e principais decisões. | Diagramas C4, context map, ADRs, cenários e OpenAPI estão versionados. |
| P2 | Task | Como operador, quero um plano de resposta a incidentes. | SLOs propostos, logs, deploy e runbook estão documentados sem afirmar medições inexistentes. |
| P2 | Story | Como equipe, quero visualizar prioridades e progresso no Jira. | Quadro real possui issues, responsáveis e status atualizados; link ou evidências são entregues. |
| P3 | Bug | Como gestor, quero dados e acessos seguros e persistentes. | Substituir arrays por banco transacional; senhas com hash e tokens reais; testes de regressão. Ainda não implementado. |

## Versões

Padrão proposto SemVer `MAJOR.MINOR.PATCH`: `0.8.0` para um incremento Tech 8 após testes e aceite; `0.8.1` para correções compatíveis. Uma versão só existe quando a tag/release for criada de fato; nenhuma tag foi criada por este documento.
