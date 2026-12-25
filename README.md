# Ghost AI

**Describe a system in plain English. An AI agent draws the architecture, your team edits it live, and the app turns the diagram into a technical spec.**

[Watch the demo](https://drive.google.com/file/d/1pkGB-md4uvThyP2MgDRzlOizi_ttk6pZ/view?usp=sharing) · [How it works](#how-it-works) · [How I built it](#how-i-built-it-with-ai-agents) · [Run it locally](#run-it-locally)

![A food delivery architecture drawn on the canvas by the AI agent](docs/images/ai-generated-design.jpg)

Ghost AI is a portfolio project and my first one with agentic AI. I built it with Claude Code and GitHub Copilot, working from 40 written specs that are all in this repository.

## What it does

- **AI Architect.** Ask for a new system or a change to the current one. The agent adds, moves, edits or removes parts of the diagram, then rearranges it so the shapes don't overlap.
- **Live collaboration.** Everyone in a project edits the same canvas and sees each other's cursors and avatars. The AI agent appears there too, as another participant.
- **Spec generation.** One click turns the diagram into a Markdown spec that you can read in the app or download.
- **Visual editor.** Six shapes, labelled links, undo and redo, keyboard shortcuts and automatic saving.
- **Starter templates.** Microservices, CI/CD pipeline and event-driven system.
- **Private projects.** Only the owner and the people they invite can open a project.

| Ask the AI Architect | Work on it together |
| --- | --- |
| ![The AI sidebar with a prompt next to the canvas](docs/images/ai-architect.jpg) | ![Two people editing the same diagram, each seeing the other's cursor](docs/images/live-collaboration.jpg) |
| **Get the spec** | **Start from a template** |
| ![A generated technical specification open in the app](docs/images/generated-spec.jpg) | ![The starter template picker](docs/images/starter-templates.jpg) |

## How it works

```mermaid
flowchart LR
    Browser["Browser<br/>Next.js, React Flow"]
    API["API routes<br/>Next.js"]
    Worker["Background tasks<br/>Trigger.dev"]
    Room["Shared canvas<br/>Liveblocks"]
    Model["AI model<br/>OpenRouter"]
    DB[("PostgreSQL<br/>Prisma")]
    Blob[("Vercel Blob")]

    Browser <-->|live edits| Room
    Browser -->|requests| API
    API -->|check access| DB
    API -->|save canvas| Blob
    API -->|start task| Worker
    Worker <-->|prompt and result| Model
    Worker -->|draw the design| Room
    Worker -->|store the spec| Blob
```

Clerk handles sign-in. The main design decisions:

- **AI work runs in background tasks, not in web requests.** A run can take minutes, so the API starts a Trigger.dev task and returns straight away. Tasks retry on failure.
- **The agent returns actions, not a finished drawing.** It answers with a list such as `add_node`, `update_node_data` or `delete_edge`. Each list is validated before it touches the canvas. If it's invalid, the error goes back to the model, which gets up to three attempts.
- **The agent works on the live canvas.** People can keep editing while the model thinks, so the actions are checked again against the current canvas before they're applied.
- **Access is checked on the server.** Project routes check that the user is the owner or an invited collaborator. Canvas rooms are private, and collaborators are matched only by verified email addresses.
- **Metadata and files are stored separately.** PostgreSQL holds projects, collaborators and records of AI runs. Saved canvases and specs are private files in Vercel Blob.

## Tech stack

| Area | Tools |
| --- | --- |
| App | Next.js 16, React 19, TypeScript |
| Interface | Tailwind CSS 4, shadcn/ui, React Flow |
| Real-time collaboration | Liveblocks |
| Sign-in | Clerk |
| Data | PostgreSQL, Prisma ORM, Vercel Blob |
| AI | AI SDK, OpenRouter, Trigger.dev |
| Layout and validation | Dagre, Zod |
| Hosting | Vercel |

## How I built it with AI agents

The speed came less from clever prompts than from the work around them.

1. **Specs first.** Each feature got a short document before any code: what to build, what to leave alone and how to check it's done. There are [29 feature specs](context/Features-Specs) and [11 fix specs](context/Fixing-Specs).
2. **Shared context.** The agents worked from the same project docs: [overview](context/project-overview.md), [architecture](context/architecture-context.md), [code standards](context/code-standards.md), [UI rules](context/ui-context.md) and a [progress tracker](context/progress-tracker.md). One of the [workflow rules](context/ai-workflow-rules.md) is not to invent behaviour that isn't defined.
3. **Review.** CodeRabbit reviewed the AI-generated code, and I treated it like a teammate's pull request rather than a finished answer.
4. **Testing.** Automated tests cover the logic that is easy to break. I also tested with two accounts at the same time.

### A bug worth explaining

Every open tab saves the canvas automatically. A tab that had lost its connection kept saving its own outdated version, which could overwrite newer work from everyone else. It only showed up with two accounts open at once.

The fix was to save only while the tab is connected. When it reconnects, it saves the merged version instead.

## Run it locally

You need Node.js 22.12 or later, a PostgreSQL database, and accounts with [Clerk](https://clerk.com), [Liveblocks](https://liveblocks.io), [Trigger.dev](https://trigger.dev), [OpenRouter](https://openrouter.ai) and [Vercel](https://vercel.com) (for a private Blob store).

**1. Install**

```bash
git clone https://github.com/MARIEM-FRAJ021/ghost-ai.git
cd ghost-ai
npm install
```

**2. Create a `.env.local` file** in the project folder:

```bash
# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/editor
NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/editor

# PostgreSQL
DATABASE_URL=

# Liveblocks
LIVEBLOCKS_SECRET_KEY=

# Vercel Blob
BLOB_READ_WRITE_TOKEN=

# Trigger.dev
TRIGGER_SECRET_KEY=
TRIGGER_PROJECT_REF=

# OpenRouter (the model is optional; the default is openai/gpt-4o-mini)
OPENROUTER_API_KEY=
OPENROUTER_MODEL=
```

If you don't set a model, delete the `OPENROUTER_MODEL` line instead of leaving it empty.

**3. Create the database tables**

```bash
npx prisma migrate deploy --config prisma7.config.ts
```

**4. Start the app and the AI worker**, each in its own terminal:

```bash
npm run dev
```

```bash
npm run trigger:dev
```

Open [http://localhost:3000](http://localhost:3000). The editor works without the worker, but the AI features need it. The first time, the worker asks you to sign in to Trigger.dev.

## Tests

```bash
npm test
npm run lint
```

The tests cover saving, canvas layout, access rules, templates and the agent's actions.

There is also an evaluation for the design agent. It sends real prompts to the model on temporary canvases, then checks the results. It needs the worker running and uses real AI calls:

```bash
npm run eval:design-agent
```

## Project structure

```text
app/          Pages and API routes
components/   Editor, sidebars, dialogs and UI components
context/      Specs and project docs used by the AI agents
hooks/        Autosave, project actions and keyboard shortcuts
lib/          Access checks, canvas logic and shared helpers
prisma/       Database schema and migrations
scripts/      Design agent evaluation
src/trigger/  Background AI tasks
tests/        Automated tests
```

## Known limits

- Labels on links can overlap in dense diagrams.
- AI speed and quality depend on the model. A spec can take several minutes with a free one.
- Specs are saved one by one, with no version history or comparison.

## Author

Built by **Mariem Fraj**, software engineer. [LinkedIn](https://www.linkedin.com/in/mariem-fraj/) · [GitHub](https://github.com/MARIEM-FRAJ021)
