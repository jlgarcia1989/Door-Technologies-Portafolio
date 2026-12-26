---
name: enrich-us
description: Use when the user shares a user story or ticket text and asks to refine or complete it with implementation-ready technical detail, for example before writing an OpenSpec proposal.
author: LIDR.co
version: 1.0.0
---
# enrich-us Skill

Use it when this workflow is required in the project.

## Instructions

Please analyze and enrich the ticket: $ARGUMENTS.

Follow these steps:

1. Determine the ticket input source:
   - **Direct input mode (default when ticket text is provided):** Use the ticket content shared by the user in the prompt/chat.
   - **No external trackers:** this project does not use Jira. If the user gives only a ticket id or a short reference, ask for the full ticket text.
2. Act as a product expert with technical knowledge.
3. Understand the problem described in the ticket.
4. Decide whether or not the User Story is completely detailed according to product best practices. Validate that it includes:
   - Full functionality description
   - Comprehensive list of fields to update
   - Required endpoints structure and URLs
   - Files/modules to modify according to architecture and best practices
   - Definition of done (implementation and delivery steps)
   - Documentation and unit test updates
   - Non-functional requirements (security, performance, observability, etc.)
5. If the story lacks enough technical detail for autonomous implementation, provide an improved version that is clearer, more specific, and concise, aligned with step 4. Use project technical context from `AGENTS.md`, `docs/standards/`, `docs/reference/api-spec.yml` and `docs/reference/data-model.md`. Return the result in markdown.
6. Output format must always include:
   - `## Original`
   - `## Enhanced`
7. Return the result in chat only. Do not write to any external system.

## Notes

- If input is ambiguous (for example, the user gives a short reference without content), ask for the full ticket text.
