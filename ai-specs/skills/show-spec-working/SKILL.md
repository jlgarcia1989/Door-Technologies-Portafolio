---
name: show-spec-working
description: Use when the user explicitly asks for a live local demo of an OpenSpec change, feature or ticket ("show me X working", "demo X", "prove X works"). Not for conceptual questions about how something works.
author: LIDR.co
version: 1.0.0
---

# show-spec-working Skill

Demonstrate a spec in a runnable way.

If the user does not provide explicit context, use the spec/change currently being worked on in this session.

Always end by reporting completion in chat.

## Trigger phrases (high priority)

Treat these expressions as a request for a live local demo:

- `show me X`
- `demo X`
- `walk me through X`
- `show X working`
- `prove X works`

Before starting services or sending any request, state the plan (commands, URLs, data) and wait for the user's approval.
Once approved, do not stop at a feature summary or quick report.

## Inputs

- Optional spec context from user:
  - OpenSpec change name in text (for example: `harden-contact-email`)
  - Feature name
  - Endpoint
  - Frontend route
- If missing, infer from current session context and currently active work.

## Workflow

### Step 1 - Resolve target spec and scope

1. Identify the target spec/change:
   - Prefer explicit user-provided context.
   - If user text names an OpenSpec change (a folder in `openspec/changes/`), use it as primary context (example: `show me harden-contact-email working`).
   - Otherwise, infer the spec currently being worked on.
2. Determine modality:
   - `frontend` when the spec includes UI behavior.
   - `backend-only` when it only defines API behavior.
   - `mixed` when both exist.
3. List concrete scenarios to demo from the spec acceptance criteria.

### Step 1.1 - Anti-report guardrail

Before continuing, enforce this rule:

- Never finish after only analyzing requirements.
- Never return only a quick report when the user asked to "show" or "demo".
- If execution is blocked, explicitly report the blocker and ask for exactly what is needed to continue the live demo.

### Step 2 - Frontend demonstration path

Run this path when modality is `frontend` or `mixed`.

1. Start the local server with the test harness, the only way that `AGENTS.md`, section 8, allows ([development guide](../../../docs/standards/development-guide.md#the-http-suite-and-its-harness)). Never `npm start`, which the deny rules block: npm runs the script from the package root, where dotenv loads the real `.env`. Write a script outside the repository that uses the modules of `test/support/`:
   - `startProviderDouble` gives the double that answers for Airtable and EmailJS, and `runPositiveControl` proves that the repository's axios sends its calls to it;
   - `double.answer` sets the data of the demo, always synthetic;
   - `startServer` starts the server with the values of `makeCanaries`. Its `origin` is the address of the demo, on a free port;
   - the script keeps running during the demo, because the server ends with it. At the end it calls `server.stop` and `double.close`.

   If the demo needs something that the double cannot answer, stop and report the blocker.
2. Use Playwright or an available browser tool to open the address of the demo and navigate to the target feature. Never open production URLs.
3. Demonstrate feature behavior from the spec, one interaction at a time.
   - Example sequence for list/table features:
     - Open listing page
     - Verify table data appears
     - Use search box
     - Apply filters
     - Change sorting
     - Open details view
4. After each meaningful action:
   - Verify visible result matches spec expectations.
5. Stop on a stable end state and let the user continue manual exploration or close the window.
6. Keep the browser open unless the user asks to close it.

### Step 3 - Backend API demonstration path

Run this path when modality is `backend-only` or `mixed`.

1. Identify the endpoint(s) and sample payload(s) defined by the spec.
2. Send curl requests only to the local server started as Step 2, item 1, says.
3. Never call Airtable or EmailJS, directly or through a server running with real credentials. There is no QA backend: Airtable is the production database and EmailJS delivers to real people.
4. If the test doubles are not in place, send no request; stop and report the blocker.
5. Include command and key response evidence in chat (concise).

## Browser MCP requirements

Before calling any MCP browser tool:

1. Read the browser tool's instructions before the first call.
2. Prefer Playwright, which is already planned for end-to-end tests.
3. Avoid repeated blind retries; if blocked, report blocker and best next action.

## API demo requirements

- Use explicit `curl` commands (not pseudocode) against the address of the demo only.
- Do not read `.env` or use real credentials.
- Mask sensitive values in chat output.
- Send state-changing requests only while Airtable and EmailJS are replaced by test doubles.

## Completion contract

Always send a final chat message containing:

1. Target spec/change demonstrated.
2. What was executed:
   - Frontend flows shown.
   - Backend curl commands executed.
3. Verification result per demonstrated scenario (pass/fail with short note).
4. Confirmation that Airtable and EmailJS were replaced by test doubles.
5. Final handoff:
   - "Demo complete. You can continue checking in the open browser window or ask me to close it."

## Output format

Use this concise structure in the final chat response:

```markdown
Spec demo completed for: <spec/change>

Frontend walkthrough:
- <step/result>

Backend API walkthrough:
- <curl + key response note>

External services:
- <Airtable and EmailJS replaced by test doubles: yes / blocked + reason>

Next:
- You can continue in the open browser window, or ask me to close it.
```
