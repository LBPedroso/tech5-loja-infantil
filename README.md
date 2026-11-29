# Lili&Gu Moda Infantil — Tech 8

Aplicação de demonstração de gestão de loja com React, Express/TypeScript, Redis e Nginx.

## Entrega Módulo 8 — Arquitetura, Back-end Avançado e Gestão

- [Arquitetura: C4, DDD, ADRs e cenários de qualidade](docs/tech8-arquitetura.md)
- [OpenAPI dos endpoints principais](docs/openapi.yaml)
- [Gestão: Cynefin e backlog](docs/tech8-gestao.md)
- [Evidências: Docker, Redis e quadro Jira](docs/evidencias/)
- Subir a demonstração: `docker compose -p liligu-tech8 up -d --build`
- Credenciais de demonstração local: `admin@liligu.com` / `Admin123!`.

> **Limitações importantes:** os dados e usuários estão em memória e são perdidos ao reiniciar o backend. A autenticação existente utiliza senha em texto e token simulado, não JWT/bcrypt. A aplicação não está pronta para produção nem deve receber dados reais. O schema Prisma existente aponta para PostgreSQL, mas a API atual não o utiliza.

## Executar com Docker Compose

Requisitos: Docker Desktop iniciado e Compose.

```bash
docker compose -p liligu-tech8 up -d --build
docker compose -p liligu-tech8 ps
docker compose -p liligu-tech8 logs -f backend
```

Interface: http://localhost:8080. API: http://localhost:8080/api. Saúde: http://localhost:8080/health. Para parar: `docker compose -p liligu-tech8 down` (as imagens enviadas ficam no volume `uploads`; dados de negócio não são persistidos). Não escale o backend: seus dados em memória não são compartilhados.

O acesso de demonstração existente é `admin@liligu.com` / `Admin123!`. É uma credencial pública e insegura, válida apenas para o protótipo.

## Demonstrar cache e eventos

Com o Compose em execução, no PowerShell:

```powershell
$base = 'http://localhost:8080'
$login = Invoke-RestMethod -Method Post "$base/api/auth/login" -ContentType 'application/json' -Body '{"email":"admin@liligu.com","senha":"Admin123!"}'
$headers = @{ Authorization = "Bearer $($login.data.token)" }
$produto = Invoke-RestMethod -Method Post "$base/api/produtos" -Headers $headers -ContentType 'application/json' -Body '{"nome":"Vestido","preco":49.9,"quantidade":5}'
(Invoke-WebRequest "$base/api/produtos" -Headers $headers -UseBasicParsing).Headers['X-Cache']
(Invoke-WebRequest "$base/api/produtos" -Headers $headers -UseBasicParsing).Headers['X-Cache']
Invoke-RestMethod -Method Put "$base/api/produtos/$($produto.id)" -Headers $headers -ContentType 'application/json' -Body '{"nome":"Vestido azul"}'
(Invoke-WebRequest "$base/api/produtos" -Headers $headers -UseBasicParsing).Headers['X-Cache']
docker compose -p liligu-tech8 logs --tail=100 backend
```

Espera-se `MISS`, `HIT`, `MISS`, além de logs de invalidação, publicação e recebimento do evento. O Pub/Sub é efêmero; se Redis ou assinante estiver indisponível, a mensagem pode ser perdida. Na indisponibilidade do cache, o cabeçalho é `BYPASS` e a lista vem da memória do processo.

## Execução local sem Docker

Instale Node 22 e, para usar cache/eventos, inicie Redis em `localhost:6379`. No PowerShell:

```powershell
cd backend
npm install
Copy-Item .env.example .env
npm run dev
```

O backend usa por padrão `http://localhost:3000`. Em outro terminal, execute `cd frontend`, `npm install` e `npm run dev`. Para rodar sem Redis, remova `REDIS_URL` do `.env`; a aplicação avisará que cache e eventos estão desativados. `DATABASE_URL` é exigida pela configuração atual, embora a aplicação não se conecte ao banco.

## Testes e documentos

Com `.env` configurado: no backend, `npm test` e `npm run build`; no frontend, `npm run build`. Os testes Redis usam um cliente simulado, não substituem a demonstração com Redis real.

- [Arquitetura, ADRs, qualidade, observabilidade e runbook](docs/tech8-arquitetura.md)
- [Gestão, Cynefin, backlog e orientação para Jira](docs/tech8-gestao.md)
- [OpenAPI dos endpoints principais](docs/openapi.yaml)
- [Pipeline CI e esqueleto de deploy](.github/workflows/ci.yml)
- [Documentação anterior](docs/)

O quadro Jira foi criado e há uma captura de progresso nas evidências; ele deve ser atualizado conforme o trabalho real. O pipeline de deploy é apenas um esqueleto e não publica o site.
