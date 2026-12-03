
<div align="center">

<img src="./docs/assets/agentstation-readme-hero.svg" alt="AgentStation Factory command deck" width="100%"/>

# AgentStation Factory

### Autonomous AI Operations Command Center

**Turn objectives into controlled missions. Coordinate specialist agents. Execute real tools. Verify outcomes. Deliver traceable artifacts.**

<p>
<a href="https://github.com/Olori24/AgentStation-Factory/actions"><img src="https://img.shields.io/github/actions/workflow/status/Olori24/AgentStation-Factory/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI"/></a>
<img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"/>
<img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=111827" alt="React"/>
<img src="https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite"/>
<img src="https://img.shields.io/badge/Node-22+-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node"/>
</p>

<p>
<img src="https://img.shields.io/badge/PWA-Ready-5A0FC8?style=flat-square&logo=pwa&logoColor=white"/>
<img src="https://img.shields.io/badge/PostgreSQL-Neon-00E699?style=flat-square&logo=postgresql&logoColor=07130f"/>
<img src="https://img.shields.io/badge/WebSocket-Live-0F172A?style=flat-square"/>
<img src="https://img.shields.io/badge/Security-Hardened-16A34A?style=flat-square"/>
<img src="https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square"/>
</p>

**Precision · Control · Observability · Human Oversight**

</div>

---

## ⚡ What is AgentStation?

AgentStation Factory is an **AI operations platform** built around a simple idea:

> **AI should not stop at generating an answer. It should move an objective through planning, tools, execution, verification and delivery.**

Instead of treating an agent as a chat window, AgentStation treats AI as a **digital workforce operating inside a controlled command environment**.

The product is designed to feel like stepping onto the bridge of a powerful AI operations system:

**Precise. Alive. Intelligent. Controlled.**

---

## 🛰️ The Mission Loop

```
┌──────────────────┐
│   HUMAN INTENT   │
│ Objective / Goal │
└──────────────────┘
         ▼
┌──────────────────┐
│  MISSION CONTROL │
│ Plan → State     │
└──────────────────┘
         ▼
┌──────────────────┐
│ SPECIALIST SQUAD │
│ Roles + Context  │
└──────────────────┘
         ▼
┌──────────────────┐
│ CONTROLLED TOOLS │
│ Web / Files / QA │
└──────────────────┘
         ▼
┌──────────────────┐
│ EXECUTION LAYER  │
│ Sandbox + Stream │
└──────────────────┘
         ▼
┌──────────────────┐
│   VERIFICATION   │
│ Tests + Approval │
└──────────────────┘
         ▼
┌──────────────────┐
│ ARTIFACT DELIVERY│
│ Code / Reports   │
└──────────────────┘
```

Every stage has an operational boundary. The objective is not simply to make agents powerful.

<p align="center"><img src="./docs/assets/agentstation-mission-architecture.svg" alt="AgentStation mission architecture" width="100%"/></p>


**The objective is to make agent power observable, bounded and controllable.**

---

## 🎛️ Command Deck

The interface follows a premium, cinematic operations model rather than a generic SaaS dashboard.

### Command
- Command Center
- Agents
- Missions
- Executions

### Build
- Agent Factory
- Templates
- Integrations

### Operate
- Activity
- Approvals
- Monitoring

### System
- Analytics
- Settings
- Security

### Experience principles

- **Jakob's Law:** familiar navigation and interaction patterns.
- **Operational clarity:** state is visible without decorative noise.
- **Cinematic depth:** hierarchy, motion and ambient feedback communicate system state.
- **Trust layer:** who, what, when, why and result.
- **Mobile-first:** responsive command surfaces and installable PWA experience.
- **Reduced motion:** respect user accessibility preferences.
- **Truthful status:** disabled capabilities are shown as disabled, never simulated as live.

---

## 🤖 Specialist Fleet

| Specialist | Mission role |
|---|---|
| **Atlas** | Architecture, decomposition and technical strategy |
| **Cypher** | Full-stack engineering and implementation |
| **Sentinel** | QA, testing and verification |
| **Vesper** | Research synthesis and executive documentation |
| **Nova** | Motion, presentation and creative production |
| **Hermes** | Market and technology intelligence |
| **Nexus** | Data analysis and spreadsheet workflows |
| **Sterling** | Business operations and outreach |
| **Aegis** | Operations, compliance and final delivery |

> Exact provider/model selection is configuration-dependent. The fleet represents the product's specialist-role architecture.

---

## 🛠️ Tooling Philosophy

AgentStation treats tools as **controlled capabilities**, not unrestricted superpowers.

Representative operations:

```
web_search       web_fetch
file_read        file_write
file_patch       file_list
code_execute     test_runner
document_generate
artifact_bundle
```

Risk is deliberately layered:

```
LOW
  Inspect / read / research
       ↓
MEDIUM
  Write / patch / test
       ↓
HIGH
  Destructive or privileged operations
       ↓
HUMAN APPROVAL
       ↓
ALLOW  /  DENY
```

This model is reflected in server-side authorization, approval gates, bounded inputs, audit records and sandbox controls.

---

## 🔐 Security Posture

Security is part of the architecture.

### Hardened controls

- Signed, expiring sessions
- HttpOnly + Secure + SameSite cookie protection
- Server-side role authorization
- Object/mission access checks
- Bounded request and command sizes
- Workspace traversal protection
- Symlink escape detection
- Recursive audit redaction
- SSRF and DNS-rebinding defenses
- Authenticated WebSocket upgrades
- Terminal/sandbox fail-closed controls
- Docker isolation requirements for production execution
- No-network sandbox mode
- Dropped capabilities and no-new-privileges
- Non-root execution and resource limits
- Gitleaks secret scanning
- High-severity dependency audit
- Static security regression tests
- CSP and hardened response headers

### Evidence

The detailed security register is maintained in:

**[Security Audit](./docs/SECURITY_AUDIT_2026-10-05.md)**

Security language is intentionally evidence-based. **Hardening does not automatically equal production certification.**

<p align="center"><img src="./docs/assets/agentstation-security-model.svg" alt="AgentStation security boundary model" width="100%"/></p>


---

## ♾️ Persistent workforce runtime

Vercel serverless functions are request-scoped and are not the always-on worker.
Durable agent tasks are processed by a separate Node.js worker process using
PostgreSQL-backed task records, atomic task claims, expiring leases, bounded
retries and crash recovery.

The optional Render worker blueprint is `render.worker.yaml`. It is deliberately
separate from the default web blueprint because provisioning a persistent worker
may incur a recurring hosting charge. The worker requires `DATABASE_URL` and
`AGENTIC_API_KEY`; it fails closed if either is missing. Queued durable agent
tasks run continuously when `WORKFORCE_WORKER_ENABLED=true`. Recurring autonomous
goals remain separately opt-in through `AUTONOMY_ENABLED=true` because they can
generate ongoing model-provider usage.

The worker is designed to recover abandoned task leases after a process crash.
A successful build or unit test is not evidence of 24/7 operation: production
readiness requires a deployed worker heartbeat, an offline-browser task test,
a worker-restart recovery test and sustained runtime observation.

## 🗄️ Persistence & Runtime

The remediation architecture uses a **PostgreSQL compatibility bridge backed by Neon** for durable AgentStation state, with production configured to fail closed when required persistence configuration is unavailable.

Runtime-sensitive capabilities remain explicit:

| Capability | Policy |
|---|---|
| PostgreSQL persistence | Required in production |
| Session secret | Required |
| Encryption key | Required |
| Bootstrap credential | Required |
| Autonomous runtime | Explicitly enabled |
| Terminal execution | Explicitly enabled |
| Docker sandbox | Required before production execution |
| Multi-instance JSONB concurrency | Not certified |

This separation prevents the UI from claiming infrastructure capabilities that have not actually been verified.

---

## 📱 Installable PWA

AgentStation includes a lightweight PWA layer for the web experience.

**Included:**
- Web App Manifest
- Standalone display mode
- Android/mobile metadata
- iOS home-screen metadata
- Service-worker registration
- App-shell offline fallback
- Static asset caching
- API and WebSocket cache exclusion
- Cache versioning and cleanup

### Intended flow

```
Vercel URL
   ↓
Open AgentStation
   ↓
Install / Add to Home Screen
   ↓
AgentStation launches as an app
```

The PWA does **not** fake offline backend functionality. Authenticated APIs, missions, WebSockets and server execution remain network-dependent.

---

## 🧰 Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 + TypeScript |
| Build | Vite 6 + esbuild |
| Styling | Tailwind CSS + custom cinematic CSS |
| Motion | Motion |
| Icons | Lucide React |
| Backend | Node.js + Express |
| Real-time | WebSocket + SSE |
| AI | Google GenAI integration |
| Database | PostgreSQL / Neon |
| Testing | TypeScript + Python verification |
| Security | CSP + auth/RBAC + sandbox controls |
| Delivery | Vercel-compatible frontend + Render runtime configuration |
| App mode | PWA / Service Worker |

---

## 🧪 Verification Pipeline

The repository CI is intentionally broader than "does it compile?"

```
DEPENDENCIES
     ↓
npm audit
     ↓
SECRET SCAN
     ↓
TYPE CHECK
     ↓
PRODUCTION BUILD
     ↓
STATIC SECURITY AUDIT
     ↓
TEST SUITE
     ↓
EVIDENCE
```

The workflow verifies dependency safety, secret history, TypeScript, production compilation, security regressions and automated tests.

---

## 🚀 Quick Start

### Requirements

- Node.js 22+
- npm
- PostgreSQL/Neon for production persistence
- Provider credentials for capabilities you intend to enable

### Install

```bash
git clone https://github.com/Olori24/AgentStation-Factory.git
cd AgentStation-Factory
npm ci
cp .env.example .env
```

### Development

```bash
npm run dev
```

### Type check

```bash
npm run lint
```

### Build

```bash
npm run build
```

### Production

```bash
npm run start
```

### Database migration

```bash
npm run db:migrate
```

**Never commit secrets to the repository.**

---

## ⚡ Quickstart — run it end to end

```bash
npm install
cp .env.example .env      # optional for local dev; the defaults are safe
npm run dev               # full-stack server on http://localhost:3000
```

In a second terminal, drive a complete autonomous mission through the API:

```bash
npm run demo
```

The demo signs up a fresh workspace, plans a mission, runs the multi-agent
execution loop (write → test → document → bundle), and prints the deliverable.

### Sandbox runtime

Mission and terminal commands are executed by a **sandbox runtime**. Three modes
are supported; the app selects one from `SANDBOX_RUNTIME`:

| Runtime | Where commands run | Isolation | Use it for |
|---|---|---|---|
| `local` (dev default) | Child process of the app, in an isolated per-run directory with a scrubbed environment | Process-level only | Fast local iteration, **no Docker required** |
| `remote` | A dedicated sandbox service that runs each command in a throwaway container | Container-level | The Docker Compose dev profile |
| `docker` (production) | The app spawns a hardened container per command | Container-level, fail-closed | Production |

Every containerized execution is launched with:

```
--network=none --read-only --cap-drop=ALL --security-opt=no-new-privileges
--ipc=none --pids-limit=128 --memory=512m --cpus=1 --ulimit nofile=256:256
--user 65532:65532
```

and its per-run workspace is deleted afterwards.

#### Docker Compose dev profile — stronger isolation, one command

The plain `local` runtime runs mission code as a child process of the app. For
materially stronger isolation without production credentials, the compose
profile runs the app together with a **dedicated sandbox service**:

```bash
docker compose up --build
```

That starts three services:

- **app** — the full-stack server (UI + API) on http://localhost:3000. It never
  executes mission code and has no access to the container engine.
- **sandbox** — accepts execution requests from the app over the internal
  compose network and runs each command in a throwaway, hardened container.
  Reachable only on the compose network; never published to the host.
- **sandbox-image** — a one-shot helper that builds the hardened execution
  image, so `up --build` needs no separate build step.

The app is wired to the service with `SANDBOX_RUNTIME=remote` and
`SANDBOX_REMOTE_URL=http://sandbox:7070`; the two share a token
(`SANDBOX_REMOTE_TOKEN`). Copy `.env.compose.example` to `.env` to change the
port, token, image, concurrency or run-root.

> **Privilege boundary.** The `sandbox` service mounts `/var/run/docker.sock` so
> it can start execution containers — that is the trust boundary of this
> profile. It is a *development* convenience: the app container itself stays
> unprivileged, but anyone who can reach the sandbox service can ask it to run
> a container. Keep it on the compose network (as configured) and do not expose
> port 7070.

> **Docker Desktop note.** Per-run workspaces live under
> `COMPOSE_SANDBOX_RUN_ROOT` (default `/tmp/agentstation-sandbox-runs`), mounted
> at the identical path inside the service because the Docker daemon resolves
> bind-mount sources on the host. On Docker Desktop, set it under `$HOME`
> (e.g. `/Users/you/agentstation-sandbox-runs`) — host file sharing is limited
> to `$HOME` there.

#### Production

Build the hardened sandbox image and select the Docker runtime:

```bash
npm run sandbox:build
```

Set `SANDBOX_RUNTIME=docker`. Production refuses to run the sandbox unless the
Docker runtime is selected.

---

## 📂 Repository Architecture

```
AgentStation-Factory/
│
├── .github/workflows/       # CI + security verification
├── docker-compose.yml       # Dev profile: app + dedicated sandbox service
├── Dockerfile               # App image (full-stack server)
├── db/migrations/           # PostgreSQL migrations
├── docs/
│   ├── assets/              # Product / README SVG artwork
│   ├── PREMIUM_UI_UX_CINEMATIC_SPEC.md
│   └── SECURITY_AUDIT_2026-10-05.md
├── public/
│   ├── manifest.webmanifest # PWA manifest
│   ├── sw.js                # Service worker
│   ├── icon.svg
│   └── favicon.svg
├── sandbox/
│   ├── Dockerfile           # Hardened execution image (per-command container)
│   ├── service.Dockerfile   # Dedicated sandbox service image
│   └── server.mjs           # Sandbox service (runs commands in containers)
├── scripts/
│   └── migrate.mjs          # Transactional migration runner
├── server/
│   ├── orchestrator/        # Mission planning / execution
│   ├── tools/               # Tool registry + security boundaries
│   ├── auth.ts              # Authentication
│   ├── db.ts                # Durable state layer
│   ├── sandbox.ts            # Sandboxed execution
│   └── terminalWs.ts         # Terminal WebSocket
├── src/
│   ├── components/          # Command-deck UI
│   ├── services/            # Client orchestration
│   ├── data/                # Agent / mission definitions
│   ├── App.tsx
│   ├── index.css            # Premium visual system
│   └── main.tsx             # App entry + PWA registration
├── render.yaml
├── vercel.json
├── package.json
└── README.md
```

---

## 📊 Engineering Maturity

| Surface | Evidence state |
|---|---|
| Command-deck UI | 🟢 Implemented |
| Mission workflow | 🟢 Implemented |
| Specialist fleet | 🟢 Implemented |
| Auth + RBAC | 🟢 Hardened |
| Tool boundaries | 🟢 Hardened |
| PostgreSQL persistence bridge | 🟢 Implemented |
| PWA shell | 🟢 Implemented |
| CI security verification | 🟢 Tested |
| Production sandbox isolation | 🟡 Runtime certification required |
| Full relational tenant decomposition | 🟡 Hardening / roadmap |
| Distributed rate limiting | 🟡 Roadmap |
| Production certification | 🔴 Not claimed |

**Green means shipped/tested. Yellow means remaining engineering or runtime work. Red means deliberately not certified.**

---

## 🗺️ Roadmap

- Deeper relational multi-tenant persistence
- Production-grade artifact/object storage
- Distributed rate limiting
- Certified isolated execution runtimes
- Expanded integrations
- Richer monitoring and analytics
- Autonomous recurring objectives with bounded controls
- Stronger agent evaluation and reliability telemetry
- More powerful mission templates
- Deeper memory and state management

Roadmap items are not presented as shipped capabilities until implemented and verified.

---

## 🤝 Contributing

AgentStation is built around a few non-negotiables:

**Security before convenience.  
Evidence before claims.  
Server-side authorization.  
Observable execution.  
Explicit operational boundaries.  
Tests for meaningful behavior.  
Intentional UX.**

Create a branch, make the change, run the verification suite, and open a pull request with:

- what changed
- why it changed
- security implications
- tests performed
- deployment/runtime implications

---

## 📜 License

MIT. See [LICENSE](./LICENSE).

---

<div align="center">

## AgentStation Factory

**Build agents. Run missions. Verify outcomes. Ship with control.**

<sub>Engineered for autonomous AI operations · 2026</sub>

</div>

## Enzonic persistent runtime

AgentStation's Express app is intended to run in Enzonic Deploy **server mode**, not request-scoped functions. It listens on `PORT`; Enzonic detects the long-running Express listener. The existing Business plan is the target runtime so SSE connections and long-running mission requests are not constrained by Vercel's 300-second function lifecycle.

Set these in Enzonic's encrypted environment: `NODE_ENV=production`, `AGENTSTATION_STORAGE=postgres`, `DATABASE_URL`, `AGENTIC_API_KEY` or `GEMINI_API_KEY`, `ENZONIC_CLOUD_MCP_TOKEN`, `SESSION_SECRET`, `ENCRYPTION_KEY`, `WORKFORCE_WORKER_ENABLED=true`, and `AUTONOMY_ENABLED=false`. The durable worker starts inside the persistent server process, checks PostgreSQL before reporting online, and stops gracefully on SIGTERM/SIGINT. Durable tasks use AgentRouter when configured and otherwise fall back to the existing Gemini API key; recurring goals remain disabled so the worker only consumes model usage for queued work. Recurring autonomous goals remain disabled by default.

The manual workflow `.github/workflows/deploy-enzonic-preview.yml` is preview-only and requires a separately scoped `ENZONIC_TOKEN` GitHub Actions secret. The existing Enzonic MCP token is read-only and must not be reused for deployment. No production promotion is configured.

**Budget guardrail:** AgentStation may use at most **$100** of the existing Enzonic grant; **$400 remains reserved for NSOS**. No extra charges, overages, paid add-ons or provisioning are authorized. Deployment remains blocked until the current balance and enforceable spend boundary are verified.
