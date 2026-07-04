#!/usr/bin/env bash
# Prepara o split de runnin.core em runnin.app e runnin.server.
#
# O que faz (100% local, não toca em remoto):
#   1. Cria /tmp/runnin-split/runnin.app e /tmp/runnin-split/runnin.server
#   2. Copia arquivos por destino, ajusta paths (firebase.json, workflows, deploy scripts)
#   3. Roda `git init && git add && git commit` em cada um
#
# O que NÃO faz (deixa pro humano depois do OK do CTO):
#   - gh repo create S6lab/runnin.app / runnin.server
#   - git remote add + git push
#   - Deletar arquivos do runnin.core
#   - Mexer em Firebase project targets / GCP SAs
#
# Uso:
#   bash scripts/prepare-split.sh
#
# Para recomeçar do zero:
#   rm -rf /tmp/runnin-split && bash scripts/prepare-split.sh

set -euo pipefail

MONO="$(cd "$(dirname "$0")/.." && pwd)"
OUT=/tmp/runnin-split
APP="$OUT/runnin.app"
SRV="$OUT/runnin.server"

if [[ -e "$OUT" ]]; then
  echo "✖ $OUT já existe. rm -rf $OUT antes de rodar de novo." >&2
  exit 1
fi

echo "→ Preparando estrutura em $OUT"
mkdir -p "$APP" "$SRV"

# ------------------------------------------------------------------
# runnin.app
# ------------------------------------------------------------------
echo "→ Copiando conteúdo do app/ pra runnin.app"
# rsync -a preserva permissões (importante pro gradlew/tool node scripts)
# Excludes replicam o .gitignore do monorepo — evita arrastar artefatos locais
# (Pods, ephemeral, symlinks) que são gerados por `pod install` / `flutter pub get`.
rsync -a \
  --exclude 'build/' \
  --exclude '.dart_tool/' \
  --exclude 'node_modules/' \
  --exclude 'ios/Pods/' \
  --exclude 'ios/.symlinks/' \
  --exclude 'ios/Flutter/ephemeral/' \
  --exclude 'ios/Flutter/Flutter.framework' \
  --exclude 'ios/Flutter/Flutter.podspec' \
  --exclude '.gradle/' \
  --exclude 'android/.gradle/' \
  --exclude 'android/local.properties' \
  --exclude 'android/key.properties' \
  --exclude 'android/app/upload-keystore.jks' \
  --exclude 'DerivedData/' \
  --exclude '*.log' \
  "$MONO/app/" "$APP/"

# Docs específicas do app: FIGMA_IMPLEMENTATION_PLAN + figma/
mkdir -p "$APP/docs"
[[ -f "$MONO/docs/FIGMA_IMPLEMENTATION_PLAN.md" ]] && cp "$MONO/docs/FIGMA_IMPLEMENTATION_PLAN.md" "$APP/docs/"
[[ -d "$MONO/docs/figma" ]] && rsync -a "$MONO/docs/figma/" "$APP/docs/figma/"

# firebase.json com `hosting` como array de targets (production/staging).
# Sem os targets casados aqui e no .firebaserc, a action-hosting-deploy quebra
# com "Hosting site or target production not detected in firebase.json".
# `flutter.platforms` mantém o Firebase SDK apontando pros app IDs certos
# em cada plataforma (o arquivo é usado pelo firebase configure).
cat > "$APP/firebase.json" <<'JSON'
{
  "flutter": {
    "platforms": {
      "android": {
        "default": {
          "projectId": "runnin-494520",
          "appId": "1:506126899076:android:9bbb474eb65e655c4b6fd1",
          "fileOutput": "android/app/google-services.json"
        }
      },
      "dart": {
        "lib/firebase_options.dart": {
          "projectId": "runnin-494520",
          "configurations": {
            "android": "1:506126899076:android:9bbb474eb65e655c4b6fd1",
            "ios": "1:506126899076:ios:968144101ba52a864b6fd1",
            "web": "1:506126899076:web:d4fd630dc0d2b9364b6fd1"
          }
        }
      },
      "ios": {
        "default": {
          "projectId": "runnin-494520",
          "appId": "1:506126899076:ios:968144101ba52a864b6fd1",
          "uploadDebugSymbols": true,
          "fileOutput": "ios/Runner/GoogleService-Info.plist"
        }
      }
    }
  },
  "hosting": [
    {
      "target": "production",
      "public": "build/web",
      "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
      "headers": [
        { "source": "/index.html", "headers": [
          { "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" },
          { "key": "Cross-Origin-Opener-Policy", "value": "same-origin-allow-popups" }
        ]},
        { "source": "/flutter_bootstrap.js", "headers": [{ "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" }] },
        { "source": "/flutter_service_worker.js", "headers": [{ "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" }] },
        { "source": "**/*.js", "headers": [{ "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" }] },
        { "source": "**/*.json", "headers": [{ "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" }] }
      ],
      "rewrites": [{ "source": "**", "destination": "/index.html" }]
    },
    {
      "target": "staging",
      "public": "build/web",
      "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
      "headers": [
        { "source": "**/*.@(js|html)", "headers": [{ "key": "Cache-Control", "value": "max-age=60" }] }
      ],
      "rewrites": [{ "source": "**", "destination": "/index.html" }]
    }
  ]
}
JSON

# .firebaserc do app (só hosting; targets prod+staging)
cat > "$APP/.firebaserc" <<'JSON'
{
  "projects": {
    "default": "runnin-494520",
    "staging": "runnin-staging"
  },
  "targets": {
    "runnin-494520": {
      "hosting": {
        "production": ["runnin-494520"],
        "staging": ["runnin-staging"]
      }
    }
  },
  "etags": {}
}
JSON

# codemagic.yaml (mobile builds) — root do repo
cp "$MONO/codemagic.yaml" "$APP/codemagic.yaml"

# tool/ (scripts node de deploy hosting) — usado pelos deploy-web.sh
mkdir -p "$APP/tool"
cp -R "$MONO/tool/"* "$APP/tool/"

# deploy scripts: passam a rodar do root do runnin.app (sem prefixo app/)
cat > "$APP/deploy-web.sh" <<'SH'
#!/usr/bin/env bash
set -euo pipefail

echo "→ Build Flutter web (production)..."
flutter build web --release \
  --dart-define=FLAVOR=prod \
  --dart-define=API_BASE_URL=https://runnin-api-rogiz7losq-rj.a.run.app \
  -t lib/main.dart \
  --no-tree-shake-icons

echo "→ Deploy Firebase Hosting (runnin-494520)..."
node tool/firebase_hosting_deploy_gcloud.js runnin-494520 runnin-494520 build/web

echo "✓ Deploy web concluído!"
SH
chmod +x "$APP/deploy-web.sh"

cat > "$APP/deploy-web-staging.sh" <<'SH'
#!/usr/bin/env bash
set -e

echo "Deploying Flutter web to Firebase Hosting staging..."

if ! command -v firebase &> /dev/null; then
  echo "Error: Firebase CLI not found"; exit 1
fi

echo "Building Flutter web..."
flutter build web --release \
  --dart-define=API_BASE_URL=https://runnin-api-staging-rogiz7losq-rj.a.run.app \
  --dart-define=FIREBASE_VAPID_KEY=BE1oX84SuJLSCWO-JqYSyIFEtCEPj8d4ol3xWlwPHmBp_ncd372Fsau6Fr5mYxIjzpWKfg5KZcM8ueoMQu78P5Q

if [ -z "${GCLOUD_SERVICE_ACCOUNT_KEY:-}" ]; then
  echo "Error: GCLOUD_SERVICE_ACCOUNT_KEY not set"; exit 1
fi

echo "Authenticating with Firebase..."
echo "$GCLOUD_SERVICE_ACCOUNT_KEY" | base64 -d > /tmp/service-account-key.json
gcloud auth activate-service-account --key-file=/tmp/service-account-key.json
firebase use staging
firebase deploy --only hosting:staging

echo "✓ Deployment complete!"
SH
chmod +x "$APP/deploy-web-staging.sh"

# .github/workflows
mkdir -p "$APP/.github/workflows"

cat > "$APP/.github/workflows/tests.yml" <<'YML'
name: Tests

on:
  push:
    branches: [main, homologation, release, release-ios, release-android]
  pull_request:
  workflow_call: {}

jobs:
  flutter-tests:
    name: Flutter
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: subosito/flutter-action@v2
        with:
          flutter-version: '3.41.9'
          channel: 'stable'
          cache: true
      - run: flutter pub get
      - run: flutter analyze --no-fatal-infos
      - run: flutter test
YML

cat > "$APP/.github/workflows/ci.yml" <<'YML'
name: ci

on:
  push:
    branches: [main, release, release-android, release-ios]
  pull_request:

jobs:
  app:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: subosito/flutter-action@v2
        with: { channel: stable, cache: true }
      - run: flutter pub get
      - run: flutter analyze --no-fatal-infos lib
      - run: flutter test
YML

cat > "$APP/.github/workflows/deploy-production.yml" <<'YML'
name: Deploy Production (Flutter Web)

on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  tests:
    uses: ./.github/workflows/tests.yml

  deploy-production:
    needs: tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: subosito/flutter-action@v2
        with: { channel: stable }
      - run: flutter pub get
      - name: Build Flutter web (production)
        run: |
          flutter build web --release \
            --dart-define=FLAVOR=prod \
            --dart-define=API_BASE_URL=https://runnin-api-rogiz7losq-rj.a.run.app \
            -t lib/main.dart \
            --no-tree-shake-icons
      - name: Deploy to Firebase Hosting (production)
        uses: FirebaseExtended/action-hosting-deploy@v0
        with:
          repoToken: ${{ secrets.GITHUB_TOKEN }}
          firebaseServiceAccount: ${{ secrets.FIREBASE_SERVICE_ACCOUNT }}
          projectId: runnin-494520
          target: production
          channelId: live
YML

cat > "$APP/.github/workflows/deploy-staging.yml" <<'YML'
name: Deploy Staging (Flutter Web)

on:
  push:
    branches: [homologation]
  workflow_dispatch:

jobs:
  tests:
    uses: ./.github/workflows/tests.yml

  deploy-staging:
    needs: tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: subosito/flutter-action@v2
        with: { channel: stable }
      - run: flutter pub get
      - name: Build Flutter web (staging)
        run: |
          flutter build web --release \
            --dart-define=FLAVOR=staging \
            --dart-define=API_BASE_URL=https://runnin-api-staging-rogiz7losq-rj.a.run.app \
            -t lib/main_staging.dart \
            --no-tree-shake-icons
      - name: Deploy to Firebase Hosting (staging)
        uses: FirebaseExtended/action-hosting-deploy@v0
        with:
          repoToken: ${{ secrets.GITHUB_TOKEN }}
          firebaseServiceAccount: ${{ secrets.FIREBASE_SERVICE_ACCOUNT }}
          projectId: runnin-494520
          target: staging
          channelId: live
YML

# .gitignore (Flutter/mobile-focused)
cat > "$APP/.gitignore" <<'GI'
# Build artifacts
build/
dist/
.dart_tool/
.gradle/
DerivedData/

# APK output folders
builds-*/

# Dependencies
node_modules/
.pub-cache/
Pods/

# Logs
*.log
firebase-debug.log
flutter_*.log

# Environment files
.env
.env.local
.env.development
.env.staging
.env.production

# Flutter / Dart generated
.flutter-plugins
.flutter-plugins-dependencies
.packages
generated_plugin_registrant.dart
*.freezed.dart
*.g.dart

# IDE / OS
.DS_Store
.idea/
*.iml
.vscode/launch.json

# Claude
.claude/

# Firebase local caches
.firebase/hosting.*.cache

# GCP SA keys
runnin-*-*.json
*service-account*.json
*-firebase-adminsdk-*.json
GI

cat > "$APP/README.md" <<'MD'
# runnin.app

Flutter mobile + web do Runnin. Origem: `S6lab/runnin.core` (split em 2026-07-03).

## Estrutura
- `lib/` — código Dart (features + core + shared)
- `ios/` `android/` — plataformas nativas
- `web/` — bootstrap Flutter web
- `tool/` — helpers Node de deploy hosting

## Ambientes
- Produção — Firebase Hosting `runnin-494520`, API `runnin-api` (Cloud Run)
- Staging — Firebase Hosting `runnin-staging`, API `runnin-api-staging`

## Deploy
- Web produção — push em `main` → `.github/workflows/deploy-production.yml`
- Web staging — push em `homologation` → `.github/workflows/deploy-staging.yml`
- iOS/Android — `codemagic.yaml`

## Repositórios relacionados
- `runnin.server` — API + IA + Firestore rules/indexes
- `runnin.admin` — painel administrativo (Next.js)
- `runnin.site` — landing (Netlify)
MD

# Git init
(
  cd "$APP"
  git init -q -b main
  git add .
  git -c user.name="split" -c user.email="split@runnin.local" commit -q -m "import from runnin.core"
)

# ------------------------------------------------------------------
# runnin.server
# ------------------------------------------------------------------
echo "→ Copiando conteúdo do server/ + s6-ai/ + infra/ pra runnin.server"
rsync -a --exclude 'dist/' --exclude 'node_modules/' \
  "$MONO/server/" "$SRV/server/"
rsync -a --exclude 'dist/' --exclude 'node_modules/' \
  "$MONO/s6-ai/" "$SRV/s6-ai/"
rsync -a \
  --exclude '.terraform/' \
  --exclude '.terraform.lock.hcl' \
  --exclude 'terraform.tfstate' \
  --exclude 'terraform.tfstate.backup' \
  --exclude 'terraform.tfvars' \
  "$MONO/infra/" "$SRV/infra/"

# Firebase rules + indexes vão pro root do server
cp "$MONO/firestore.rules" "$SRV/firestore.rules"
cp "$MONO/firestore.indexes.json" "$SRV/firestore.indexes.json"
cp "$MONO/storage.rules" "$SRV/storage.rules"

# firebase.json enxuto: só firestore + storage (hosting foi pro runnin.app)
cat > "$SRV/firebase.json" <<'JSON'
{
  "firestore": {
    "rules": "firestore.rules",
    "indexes": "firestore.indexes.json"
  },
  "storage": {
    "rules": "storage.rules"
  }
}
JSON

cat > "$SRV/.firebaserc" <<'JSON'
{
  "projects": {
    "default": "runnin-494520",
    "staging": "runnin-staging"
  }
}
JSON

# Deploy scripts na raiz — caminhos passam a ser relativos ao repo
cp "$MONO/deploy-server.sh" "$SRV/deploy-server.sh"
cp "$MONO/deploy-server-staging.sh" "$SRV/deploy-server-staging.sh"
cp "$MONO/deploy-s6-ai.sh" "$SRV/deploy-s6-ai.sh"
cp "$MONO/deploy-s6-ai-staging.sh" "$SRV/deploy-s6-ai-staging.sh"
chmod +x "$SRV"/deploy-*.sh

# scripts/
mkdir -p "$SRV/scripts"
cp "$MONO/scripts/validate-s6ai-migration.sh" "$SRV/scripts/" 2>/dev/null || true

# docs (menos figma, que foi pro app)
mkdir -p "$SRV/docs"
rsync -a --exclude 'figma/' --exclude 'FIGMA_IMPLEMENTATION_PLAN.md' \
  "$MONO/docs/" "$SRV/docs/"
[[ -f "$MONO/runnin-live-plan.md" ]] && cp "$MONO/runnin-live-plan.md" "$SRV/docs/"
[[ -f "$MONO/Runnin_AI_Plano_de_Revisao_v3.docx" ]] && cp "$MONO/Runnin_AI_Plano_de_Revisao_v3.docx" "$SRV/docs/"

# .github/workflows
mkdir -p "$SRV/.github/workflows"

cat > "$SRV/.github/workflows/tests.yml" <<'YML'
name: Tests

on:
  push:
    branches: [main, homologation, release]
  pull_request:
  workflow_call: {}

jobs:
  server-tests:
    name: Server (Vitest)
    runs-on: ubuntu-latest
    defaults:
      run: { working-directory: server }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
          cache-dependency-path: server/package-lock.json
      - run: npm ci
      - run: npm test

  s6-ai-tests:
    name: s6-ai (Vitest)
    runs-on: ubuntu-latest
    defaults:
      run: { working-directory: s6-ai }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'
          cache-dependency-path: s6-ai/package-lock.json
      - run: npm ci
      - run: npx tsc --noEmit
      - run: npx vitest run
YML

cat > "$SRV/.github/workflows/ci.yml" <<'YML'
name: ci

on:
  push:
    branches: [main, release]
  pull_request:

jobs:
  server:
    runs-on: ubuntu-latest
    defaults:
      run: { working-directory: server }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm, cache-dependency-path: server/package-lock.json }
      - run: npm ci
      - run: npx tsc --noEmit
      - run: npx vitest run

  s6-ai:
    runs-on: ubuntu-latest
    defaults:
      run: { working-directory: s6-ai }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm, cache-dependency-path: s6-ai/package-lock.json }
      - run: npm ci
      - run: npx tsc --noEmit
      - run: npx vitest run
YML

cat > "$SRV/.github/workflows/deploy-server-production.yml" <<'YML'
name: Deploy Server Production (Cloud Run)

on:
  push:
    branches: [release]
  workflow_dispatch:

jobs:
  tests:
    uses: ./.github/workflows/tests.yml

  deploy:
    needs: tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: google-github-actions/auth@v2
        with:
          credentials_json: ${{ secrets.GCP_SA_KEY }}
      - uses: google-github-actions/setup-gcloud@v2
      - name: Materialize server/.env.production
        run: printf '%s' "$ENV_CONTENT" > server/.env.production
        env:
          ENV_CONTENT: ${{ secrets.ENV_PRODUCTION }}
      - name: Deploy to Cloud Run (production)
        run: bash deploy-server.sh
YML

cat > "$SRV/.github/workflows/deploy-server-staging.yml" <<'YML'
name: Deploy Server Staging (Cloud Run)

on:
  push:
    branches: [homologation]
  workflow_dispatch:

jobs:
  tests:
    uses: ./.github/workflows/tests.yml

  deploy:
    needs: tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: google-github-actions/auth@v2
        with:
          credentials_json: ${{ secrets.GCP_SA_KEY }}
      - uses: google-github-actions/setup-gcloud@v2
      - name: Materialize server/.env.staging
        run: printf '%s' "$ENV_CONTENT" > server/.env.staging
        env:
          ENV_CONTENT: ${{ secrets.ENV_STAGING }}
      - name: Deploy to Cloud Run (staging)
        run: bash deploy-server-staging.sh
YML

# .gitignore
cat > "$SRV/.gitignore" <<'GI'
# Build artifacts
**/dist/
**/coverage/

# Dependencies
**/node_modules/

# Logs
**/*.log
**/firebase-debug.log

# Environment files
**/.env
**/.env.local
**/.env.development
**/.env.staging
**/.env.production

# IDE / OS
**/.DS_Store
**/.idea/
**/*.iml

# Claude
.claude/

# Firebase caches
.firebase/hosting.*.cache

# GCP SA keys
runnin-*-*.json
*service-account*.json
*-firebase-adminsdk-*.json

# Terraform state
infra/*.tfstate
infra/*.tfstate.backup
infra/.terraform/
infra/terraform.tfvars
GI

cat > "$SRV/README.md" <<'MD'
# runnin.server

Backend do Runnin. Origem: `S6lab/runnin.core` (split em 2026-07-03).

## Componentes
- `server/` — API Node/TS (Cloud Run `runnin-api`)
- `s6-ai/` — microsserviço IA / Gemini Live (Cloud Run `runnin-s6-ai`)
- `infra/` — Terraform (GCP)
- `firestore.rules` / `firestore.indexes.json` / `storage.rules` — regras Firestore/Storage
- `docs/` — arquitetura, coach-ai-v3, prompts, smoke runbook, postman

## Ambientes
- Produção — GCP `runnin-494520`
- Staging — Firebase `runnin-staging` (Firestore + Storage) + Cloud Run `runnin-api-staging` no mesmo project GCP `runnin-494520`

## Deploy
- Server produção — push em `release` → `deploy-server.sh`
- Server staging — push em `homologation` → `deploy-server-staging.sh`
- s6-ai produção — `bash deploy-s6-ai.sh`
- s6-ai staging — `bash deploy-s6-ai-staging.sh`
- Firestore rules/indexes — `firebase deploy --only firestore`

## Repositórios relacionados
- `runnin.app` — Flutter mobile + web
- `runnin.admin` — painel administrativo (Next.js)
- `runnin.site` — landing (Netlify)
MD

(
  cd "$SRV"
  git init -q -b main
  git add .
  git -c user.name="split" -c user.email="split@runnin.local" commit -q -m "import from runnin.core"
)

# ------------------------------------------------------------------
# Sumário
# ------------------------------------------------------------------
echo
echo "✓ Split preparado em $OUT"
echo
echo "  runnin.app:    $(find "$APP" -type f | wc -l | tr -d ' ') arquivos"
echo "  runnin.server: $(find "$SRV" -type f | wc -l | tr -d ' ') arquivos"
echo
echo "Próximos passos (executar manualmente quando o CTO der OK):"
echo
echo "  # 1. Criar repos no GitHub"
echo "  gh repo create S6lab/runnin.app --private --description 'Flutter mobile + web do Runnin'"
echo "  gh repo create S6lab/runnin.server --private --description 'Backend Node + s6-ai + Firestore rules'"
echo
echo "  # 2. Push inicial"
echo "  (cd $APP && git remote add origin git@github.com:S6lab/runnin.app.git && git push -u origin main)"
echo "  (cd $SRV && git remote add origin git@github.com:S6lab/runnin.server.git && git push -u origin main)"
echo
echo "  # 3. Configurar secrets no GitHub (mesmos usados no monorepo hoje):"
echo "     runnin.app     — FIREBASE_SERVICE_ACCOUNT, GCLOUD_SERVICE_ACCOUNT_KEY"
echo "     runnin.server  — GCP_SA_KEY, ENV_PRODUCTION, ENV_STAGING"
echo
echo "  # 4. Depois de validar builds/deploys nos novos repos, marcar runnin.core como arquivado"
echo "     (gh repo edit S6lab/runnin.core --archived) — NÃO deletar."
