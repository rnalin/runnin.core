# Runnin.core — Arquitetura

Documento de referência **macro → micro**: da rede/serviços até padrões de código.
Última revisão: 2026-06-30.

Para aprofundamento em subsistemas específicos, ver [docs/architecture/](architecture/):
- [00-overview.md](architecture/00-overview.md)
- [01-coach-ai.md](architecture/01-coach-ai.md)
- [02-plan-generation.md](architecture/02-plan-generation.md)
- [03-rags.md](architecture/03-rags.md)
- [04-prompts.md](architecture/04-prompts.md)
- [05-app-protocols.md](architecture/05-app-protocols.md)
- [06-telemetry.md](architecture/06-telemetry.md)
- [07-observability.md](architecture/07-observability.md)

---

## 1. Visão Macro — Serviços e Rede

### 1.1 Topologia lógica

```
┌─────────────────────────────────────────────────────────────────┐
│                          CLIENTES                                │
├─────────────────────────────────────────────────────────────────┤
│  Flutter App (iOS / Android / Web)                               │
│     ├─ Watch OS Live Activity Extension (Swift)                  │
│     ├─ Wear OS Companion (Kotlin)                                │
│     └─ Background Service (GPS + notification during runs)       │
└──────────────┬───────────────────────────────┬──────────────────┘
               │ HTTPS REST (v1)               │ WebSocket (Coach Live)
               │ Firebase SDK direto           │
               ▼                               ▼
┌─────────────────────────────────────────────────────────────────┐
│  RUNNIN-API — Cloud Run (Express.js / TypeScript)                │
│  Endpoints staging: runnin-api-staging-*.a.run.app               │
│  Endpoints prod:    runnin-api-*.a.run.app                       │
│                                                                  │
│  Módulos: users · runs · plans · coach · notifications ·         │
│           subscriptions · stats · biometrics · health ·          │
│           weather · exams · admin · badges                       │
│                                                                  │
│  Middlewares: auth (Firebase ID token) · CORS · helmet ·         │
│               compression · winston · zod · request-id           │
└──────────────┬───────────────────────────────┬──────────────────┘
               │ WS proxy /v1/live             │ Firebase Admin SDK
               ▼                               │
┌───────────────────────────────┐              │
│  S6-AI — Cloud Run             │              │
│  (Express.js + ws)             │              │
│  ├─ /v1/plan/generate         │              │
│  ├─ /v1/plan/revise           │              │
│  └─ WS /v1/live (Gemini Live) │              │
└──────────────┬─────────────────┘              │
               │ Vertex AI                      │
               ▼                                ▼
┌───────────────────────────┐  ┌───────────────────────────────────┐
│  Google Vertex AI          │  │  Firebase / GCP                    │
│  ├─ Gemini 2.0 Flash      │  │  ├─ Auth (email · Google · Apple) │
│  ├─ Gemini Live (bidi)    │  │  ├─ Firestore (dado transacional) │
│  └─ Embeddings (RAG)      │  │  ├─ Storage (uploads)             │
└───────────────────────────┘  │  ├─ Remote Config (kill switches) │
                               │  ├─ Cloud Messaging (push)        │
                               │  └─ Crashlytics                   │
                               │                                    │
                               │  Cloud Scheduler (cron):          │
                               │  ├─ daily-push (staging + prod)   │
                               │  └─ weekly-proposals (both)       │
                               │                                    │
                               │  Cloud Monitoring: uptime + err%  │
                               └───────────────────────────────────┘
```

### 1.2 Serviços

| Serviço | Runtime | Rota pública | Função |
|---|---|---|---|
| **runnin-api** | Cloud Run — Node.js/Express | `runnin-api-*.a.run.app/v1/**` | API principal REST + WS proxy |
| **s6-ai** | Cloud Run — Node.js/Express + `ws` | Interno (invocado pelo server) | Geração/revisão de planos + Gemini Live |
| **Firebase Hosting** | CDN estática | `runnin.ai` (prod) / `runnin-staging.web.app` | App Flutter Web |
| **Firestore** | Managed | — | Persistência transacional |
| **Cloud Scheduler** | Managed cron | — | Dispara jobs HTTP autenticados por `X-Cron-Token` |
| **Vertex AI / Gemini** | Managed | — | LLM (plan gen + coach live) |

### 1.3 Ambientes

- **prod** — projeto GCP `runnin-494520`, branch `release`
- **staging** — mesmo projeto GCP mas serviços/collections separados, branch `homologation`
- App aponta pra staging via `--dart-define=API_BASE_URL=...` no build web ([feedback](../.claude/projects/-Users-eduardovasqueskaizer-Projects-runnin-core/memory/feedback_web_staging_api_base_url.md))

### 1.4 CI/CD

| Alvo | Ferramenta | Trigger |
|---|---|---|
| Server + s6-ai (staging) | GitHub Actions | push `homologation` |
| Server + s6-ai (prod) | GitHub Actions | push `release` |
| Web (staging/prod) | script local `deploy-web*.sh` + Firebase Hosting | manual |
| Android AAB / iOS IPA | Codemagic (`codemagic.yaml`) | push `release-android` / `release-ios` |
| Infra | Terraform em [infra/](../infra/) | manual (`terraform apply`) |

---

## 2. Protocolos e Contratos

### 2.1 Transporte

| Canal | Protocolo | Uso |
|---|---|---|
| REST síncrono | HTTPS + JSON (`application/json`) | CRUD, comandos |
| WebSocket | WSS bidi (upgrade em `/v1/live`) | Coach Live (áudio + texto) e telemetria em run |
| Push | Firebase Cloud Messaging (FCM) | Daily push, weekly proposals, run reminders |
| Firestore direto | Firestore SDK / gRPC | Auth state, listeners reativos em collections públicas do usuário |

### 2.2 Autenticação

- Fluxo: `firebase_auth` no client → ID token → header `Authorization: Bearer <token>` → middleware do server valida via `admin.auth().verifyIdToken(token)` → injeta `req.user`.
- Cron: Cloud Scheduler injeta `X-Cron-Token` (secret) validado por middleware separado.
- s6-ai: chamado apenas pelo server (não exposto ao público); auth por service-to-service via IAM ou header interno.

### 2.3 Contrato de API — versionamento

Prefixo obrigatório `/v1/*`. Nunca renomear rota sem bump de versão; deprecar com Remote Config.

### 2.4 Formato de erros

```json
{ "error": { "code": "PLAN_NOT_FOUND", "message": "...", "requestId": "uuid" } }
```

- `requestId` correlaciona com Cloud Logging.
- Códigos HTTP: 400 (validation, zod), 401 (auth), 403 (entitlement), 404, 409 (concurrency), 5xx.

### 2.5 Eventos canônicos

s6-ai emite 8 eventos canônicos (ver [project_s6ai_migration.md](../.claude/projects/-Users-eduardovasqueskaizer-Projects-runnin-core/memory/project_s6ai_migration.md)) para telemetria/observabilidade — instrumentados via winston em Cloud Logging.

---

## 3. Camadas do Sistema

### 3.1 Cliente (Flutter)

```
┌────────────────────────────────────────┐
│  Presentation                          │
│    Widgets · GoRouter · Riverpod UI   │
├────────────────────────────────────────┤
│  Application / State                   │
│    Riverpod Notifiers · BLoCs         │
│    (run_bloc, step_bloc)              │
├────────────────────────────────────────┤
│  Domain                                │
│    UseCases · Entities · Value Objects│
├────────────────────────────────────────┤
│  Data                                  │
│    Repositories (interface + impl)    │
│    Remote DataSource (Dio, WS, FStore)│
│    Local DataSource (Hive)            │
├────────────────────────────────────────┤
│  Core (cross-cutting)                  │
│    network · logger · analytics       │
│    theme · router · notifications     │
│    remote_config · health · audio     │
└────────────────────────────────────────┘
```

### 3.2 Backend (server e s6-ai)

Ambos seguem estrutura por módulo (feature-first):

```
src/
├── main.ts / server.ts           # bootstrap + middlewares globais
├── modules/<feature>/
│   ├── <feature>.controller.ts   # rota + validação zod
│   ├── <feature>.service.ts      # regra de negócio
│   ├── <feature>.repository.ts   # Firestore/HTTP calls
│   ├── <feature>.dto.ts          # zod schemas
│   └── use-cases/                # opcional, quando o service cresce
└── shared/
    ├── infra/
    │   ├── firebase/             # Admin SDK singleton
    │   ├── s6ai/                 # cliente HTTP + proxy WS
    │   └── gemini/               # cliente Vertex AI (s6-ai)
    ├── middleware/               # auth, error, cronToken, request-id
    └── logger/                   # winston structured JSON
```

### 3.3 Infra

Terraform em [infra/](../infra/) provisiona:
- Cloud Scheduler (4 jobs)
- Cloud Monitoring (uptime + error-rate policies)
- Billing budget alerts (50/80/100%)

State ainda local — pendente migrar pra backend GCS.

---

## 4. Fluxos-chave

### 4.1 Iniciar uma corrida

```
UI (RunScreen) → Riverpod runNotifier
   ↓
FlutterBackgroundService (foreground notification)
   ↓
Geolocator stream (2Hz) → GPS warm-up 60s ([memória: fix run+devices])
   ↓
buffer local (Hive) — coordena com Wear OS via WearableBridge
   ↓
POST /v1/runs (sync incremental, tolera offline)
   ↓
Firestore.runs/{uid}/sessions/{sessionId}
```

Coach Live opcional (premium):
```
Mic (record) → WS client → /v1/live (server proxy) → /v1/live (s6-ai)
                                                         ↓
                                            Gemini Live (Vertex AI)
                                                         ↓
audio player ← WS bidi (áudio + texto) ←──────────────────
```

Freemium: fallback pra `flutter_tts` local (sem Gemini Live).

### 4.2 Geração de plano

```
Client POST /v1/plans/generate
   ↓
server valida entitlement (subscriptions.service)
   ↓
server → HTTP POST s6-ai /v1/plan/generate
   ↓
s6-ai monta prompt (com RAG, ver docs/architecture/03-rags.md)
   ↓
Vertex AI (Gemini 2.0 Flash) → JSON estruturado
   ↓
s6-ai persiste em Firestore training_plans/{uid}
   ↓
server responde ao client (id + snapshot)
```

Revisões seguem regra: `weeks=BASE imutável`, `adjustedWeeks=vigente`, janela `current+1/+2`, clamp 70–110% ([memória: plan revision architecture](../.claude/projects/-Users-eduardovasqueskaizer-Projects-runnin-core/memory/project_plan_revision_architecture.md)).

### 4.3 Cron diário / semanal

```
Cloud Scheduler (X-Cron-Token) →
  POST /v1/notifications/send-daily-push       (diário, 9h BR)
  POST /v1/notifications/send-weekly-proposals (seg, 7h BR)
       ↓
    server calcula elegíveis (Firestore query)
       ↓
    FCM sendMulticast → devices
```

---

## 5. Persistência

### 5.1 Firestore — collections principais

| Collection | Owner | Uso |
|---|---|---|
| `users/{uid}` | user | perfil, KYC, entitlements |
| `runs/{uid}/sessions/{id}` | user | telemetria de corrida |
| `training_plans/{uid}` | user | plano vigente + revisions[] |
| `coaching_sessions/{uid}/{sid}` | user | histórico de Coach Live |
| `app_config/*` | admin | Remote Config alternativo, LLM usage |
| `llm_usage/*` | server | contabilidade Vertex |

Regras em [firestore.rules](../firestore.rules); índices compostos em [firestore.indexes.json](../firestore.indexes.json). Firebase precisa que `firebase.json` referencie o `firestore.indexes.json` ([memória](../.claude/projects/-Users-eduardovasqueskaizer-Projects-runnin-core/memory/project_firestore_indexes_history.md)).

### 5.2 Local (app)

- **Hive** para cache de dados de sessão, preferências, plano offline
- **shared_preferences** apenas para flags simples
- Sem SQLite/Isar

---

## 6. Padrões de Código

### 6.1 Arquitetura

| Padrão | Onde | Motivação |
|---|---|---|
| **Clean Architecture (light)** | `app/lib/features/**` | separar UI ↔ regra ↔ dado |
| **Feature-first modules** | `server/src/modules/**` e `s6-ai/src/modules/**` | isolar mudanças por domínio |
| **Repository Pattern** | client + server | abstrai Firestore/Dio, facilita testes |
| **Provider/Notifier (Riverpod)** | client | state reativo, injeção implícita |
| **BLoC** | run e steps | máquina de estados com transições complexas |
| **Service + Controller** | server/s6-ai | rota fina, service concentra regra |
| **Zod DTOs** | server/s6-ai | validação declarativa, type-safe boundary |
| **Middlewares em cadeia** | server | auth, cors, helmet, compression, cronToken |
| **Structured logging (Winston, JSON)** | server/s6-ai | integra com Cloud Logging |

### 6.2 Convenções aplicadas

- **Auth boundary única**: só o server aceita ID token; s6-ai confia no chamador (server) e não expõe rota pública.
- **API versionada**: prefixo `/v1/`; mudança quebradora exige `/v2/` + kill switch em Remote Config.
- **Erros padronizados**: `{ error: { code, message, requestId } }` com `requestId` propagado do middleware.
- **Kill switches** via Remote Config para features de risco (Coach Live, Gemini) — permite desligar sem redeploy.
- **Feature flags de entitlement**: freemium vs premium avaliado em `subscriptions.service`, refletido no client via `/v1/users/me`.
- **Type-boundary com zod**: nenhum handler consome `req.body` bruto; sempre schema `.parse()`.
- **Idempotência**: rotas de escrita crítica aceitam `Idempotency-Key` header e deduplicam em Firestore.
- **Retry client-side**: Dio interceptors com backoff exponencial (máx 3), cancelam em 401.

### 6.3 Testes

- **Vitest** em server e s6-ai — unit + integration com Firestore emulator.
- **flutter_test / bloc_test / mocktail** no app.
- Golden tests em widgets críticos (theme, run stats).
- Smoke manual formalizado em [docs/smoke-runbook.md](smoke-runbook.md).

### 6.4 Observabilidade

- **Cloud Logging** consome JSON estruturado (winston no server/s6-ai, logger próprio no app via Crashlytics + Analytics).
- **Cloud Monitoring** uptime + alertas de erro em [infra/](../infra/).
- **Telemetria de negócio** (`byType.bpm` é contador, não valor — ver [memória](../.claude/projects/-Users-eduardovasqueskaizer-Projects-runnin-core/memory/wearable_telemetry_field_semantics.md)).
- Detalhes em [docs/architecture/06-telemetry.md](architecture/06-telemetry.md) e [07-observability.md](architecture/07-observability.md).

---

## 7. Segurança

- **ID token verificado em toda rota autenticada** (`admin.auth().verifyIdToken`).
- **Firestore rules** garantem escopo por `uid`: usuário só lê/escreve seus documentos.
- **Cron token** em Secret Manager, nunca em código.
- **Helmet** ativa CSP/HSTS/no-sniff no server.
- **CORS** whitelist explícita (staging e prod domínios do web app).
- **Chaves de service account** fora do repo — SA de deploy em `~/.paperclip/...`, SA GCP do server em runtime ([memória](../.claude/projects/-Users-eduardovasqueskaizer-Projects-runnin-core/memory/reference_server_gcp_sa_key.md)).

---

## 8. Escolhas Notáveis e Trade-offs

| Escolha | Alternativa | Motivo |
|---|---|---|
| Express.js sobre NestJS/Fastify | NestJS | menos boilerplate; sem necessidade de DI heavyweight ainda |
| Firestore sobre Postgres | Cloud SQL | modelo per-user, listeners reativos no app, sem migração de schema |
| s6-ai como microsserviço separado | monolito no server | isolamento de custo/latência de LLM; deploy independente |
| Riverpod + BLoC coexistindo | só um | BLoC herdado em `run/steps`, Riverpod novo padrão |
| Terraform state local | GCS backend | pendente — evolução planejada |
| Gemini via Vertex AI | OpenAI/Anthropic | integração nativa com projeto GCP + IAM |
| Codemagic para mobile | GitHub Actions com fastlane | assinatura iOS mais simples, workflows prontos |

---

## 9. Onde ir a seguir

- **Coach IA (prompts, RAG, live)** → [architecture/01-coach-ai.md](architecture/01-coach-ai.md), [03-rags.md](architecture/03-rags.md), [04-prompts.md](architecture/04-prompts.md)
- **Geração de plano** → [architecture/02-plan-generation.md](architecture/02-plan-generation.md), [plan-rules-matrix-v2.md](plan-rules-matrix-v2.md)
- **Protocolos app↔server** → [architecture/05-app-protocols.md](architecture/05-app-protocols.md)
- **Telemetria** → [architecture/06-telemetry.md](architecture/06-telemetry.md)
- **Observabilidade** → [architecture/07-observability.md](architecture/07-observability.md)
- **GCP setup** → [GCP_SETUP.md](GCP_SETUP.md)
- **Notificações** → [notifications.md](notifications.md), [notifications-schedule.md](notifications-schedule.md)
