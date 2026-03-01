# AI Data Catalog

AI Data Catalog is a modern data workspace for analytics and platform teams. It combines natural language chat, metadata discovery, dbt model context, and secure PostgreSQL connectivity so teams can answer data questions faster with fewer context switches.

<p align="left">
  <img src="https://img.shields.io/badge/Next.js-15-black?logo=next.js" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/React-19-20232A?logo=react" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Supabase-Postgres-3ECF8E?logo=supabase" alt="Supabase" />
  <img src="https://img.shields.io/badge/Auth-Clerk-6C47FF" alt="Clerk Auth" />
</p>

## Table of contents

- [Why this project](#why-this-project)
- [Core capabilities](#core-capabilities)
- [Architecture at a glance](#architecture-at-a-glance)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Quick start](#quick-start)
  - [1) Prerequisites](#1-prerequisites)
  - [2) Install dependencies](#2-install-dependencies)
  - [3) Configure environment variables](#3-configure-environment-variables)
  - [4) Initialize database schema](#4-initialize-database-schema)
  - [5) Run the app](#5-run-the-app)
- [Example prompts](#example-prompts)
- [API overview](#api-overview)
- [Security and operational notes](#security-and-operational-notes)
- [Available scripts](#available-scripts)
- [Roadmap ideas](#roadmap-ideas)

## Why this project

Data catalogs are often static and hard to query. This project focuses on a more interactive approach:

- Ask questions in plain language
- Get answers grounded in real metadata and schema context
- Link raw database objects with dbt transformations
- Keep user data isolated with row-level security policies

## Core capabilities

### AI assistant for metadata exploration
- Conversational interface for schema discovery and analysis
- Reasoning-enabled responses with tool execution
- Token usage visibility in the UI

### PostgreSQL connection management
- Per-user connection management (host, database, schema, SSL mode)
- Connection test endpoint
- Metadata sync from `information_schema`
- Encrypted password storage before persistence

### dbt + GitHub integration
- Sync dbt SQL models from a GitHub repository
- Parse source YAML files and model dependencies
- Unify dbt metadata with database table metadata

### Persistent chat history
- Save/retrieve/delete chat sessions and messages
- Session ownership enforced by authenticated user context

## Architecture at a glance

1. User authenticates with Clerk.
2. App maps Clerk user IDs to internal UUIDs in Supabase.
3. Server routes use Supabase (service role) for metadata and app state.
4. AI chat route invokes tool modules to fetch live metadata and run read-only SQL.
5. UI renders unified dbt + database context for discovery and lineage workflows.

## Tech stack

- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript
- **UI**: React 19, Tailwind CSS 4, Radix UI, shadcn/ui
- **AI**: Vercel AI SDK, Anthropic provider integration
- **Database**: Supabase (PostgreSQL)
- **Auth**: Clerk
- **GitHub access**: Octokit REST SDK

## Project structure

```text
app/
  api/
    chat/                         # AI chat streaming endpoint
    chats/                        # chat session + message persistence
    database-connections/         # CRUD, test, sync metadata
    github/                       # dbt models/sources fetch from GitHub
components/
  views/                          # feature views (chat, catalog, settings)
  ui/                             # design system components
database/
  schema.sql                      # main application schema + RLS
  chat_history_schema.sql         # chat sessions/messages schema
  migration_add_dbt_table_relationship.sql
lib/
  ai/tools/                       # metadata + SQL tool implementations
  supabase.ts                     # client and admin clients
  encryption.ts                   # password encryption utilities
```

## Quick start

### 1) Prerequisites

- Node.js 20+
- Yarn 4+ (recommended for this project)
- Supabase project
- Clerk application
- Anthropic and/or OpenAI API key

### 2) Install dependencies

```bash
yarn install
```

### 3) Configure environment variables

Copy `.env.example` to your local env file:

```bash
cp .env.example .env.local
```

Set values in `.env.local`:

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk frontend key |
| `CLERK_SECRET_KEY` | Yes | Clerk backend key |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service role key (server-only) |
| `SUPABASE_ACCESS_TOKEN` | Optional | Supabase access token for platform workflows |
| `ANTHROPIC_API_KEY` | Yes (if using Anthropic) | LLM provider key |
| `OPENAI_API_KEY` | Optional | Alternative LLM provider key |
| `ENCRYPTION_KEY` | Strongly recommended | Key used to encrypt stored DB passwords |

### 4) Initialize database schema

Run these SQL files in your Supabase SQL editor (or via `psql`):

1. `database/schema.sql`
2. `database/chat_history_schema.sql`

If upgrading older environments that predate the dbt-table relationship, run:

3. `database/migration_add_dbt_table_relationship.sql`

Additional migration details are documented in:

- `database/README_MIGRATION.md`

### 5) Run the app

```bash
yarn dev
```

Open [http://localhost:3000](http://localhost:3000).

## Example prompts

- "What tables contain customer_id?"
- "Show me all columns in orders with data types."
- "Find dbt models that reference the events table."
- "Give me a high-level schema overview for production."
- "Run a read-only query for yesterday's order count."

## API overview

High-level endpoint map:

- `POST /api/chat` - streaming AI responses with tool calls
- `GET, POST /api/chats` - list/create chat sessions
- `GET, DELETE /api/chats/[chatId]` - fetch/delete a session
- `POST /api/chats/[chatId]/messages` - save chat messages
- `GET, POST, PUT, DELETE /api/database-connections` - manage DB connections
- `POST /api/database-connections/test` - test DB connectivity
- `POST /api/database-connections/sync` - sync metadata
- `GET /api/github/repos` - validate GitHub repo access
- `GET /api/github/models` - fetch dbt SQL models
- `GET /api/github/sources` - fetch dbt source YAML files
- `POST /api/models/sync` - persist synced dbt metadata

## Security and operational notes

- Keep all real credentials in `.env.local` (never commit secrets).
- Use a strong `ENCRYPTION_KEY` in all non-local environments.
- `SUPABASE_SERVICE_ROLE_KEY` must remain server-side only.
- SQL execution tooling enforces read-only query patterns.
- Schema includes Row Level Security policies for user data isolation.

## Available scripts

```bash
yarn dev      # start development server (Turbopack)
yarn build    # build production bundle
yarn start    # run production server
yarn lint     # lint codebase
```

## Roadmap ideas

- Better observability for AI tool traces and cost metrics
- Stronger secret-handling patterns for third-party tokens
- Expanded lineage visualization for downstream impact analysis
- Automated schema drift detection and alerts