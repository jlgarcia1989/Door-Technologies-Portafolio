# The audit of the whole product, 2026-12-28

Version 1.4.0 of the standard asks a product that is already in production for an audit of the whole product by the eight specialists, right after its setup (constitution C3.9). The eight took place on 2026-12-28, two at a time, and none of them changed a file. The owner asked for them that day: "y envia en segundo plano las revisiones de los agentes de todo el codigo".

| Specialist | What it read | Which changes own its findings |
|---|---|---|
| `software-architect` | `5efc9f6` | `secure-airtable-proxy`, `harden-contact-email`, `harden-web-server`, `contact-data-consent`, `fix-cv-generation`, `content-and-accessibility-fixes` |
| `application-security` | `5efc9f6`, and `main` at `fab5710` | `secure-airtable-proxy`, `harden-contact-email`, `harden-web-server`, a later change, and steps of the owner |
| `devops-infrastructure` | `8118a2d`, and `main` at `fab5710` | `ci-pipeline`, `harden-web-server`, `move-hosting-to-vercel`, a later change, and steps of the owner |
| `qa-test-architect` | `8118a2d`, and `main` at `fab5710` | `secure-airtable-proxy`, `harden-contact-email`, `browser-test-suite`, `fix-cv-generation`, `harden-web-server`, a later change |
| `legal-compliance` | `8118a2d` | `contact-data-consent`, `harden-contact-email`, `move-hosting-to-vercel`, `content-and-accessibility-fixes`, `fix-cv-generation`, a later change |
| `ui-ux-designer` | `8118a2d` | `harden-contact-email`, `contact-data-consent`, `fix-cv-generation`, `browser-test-suite`, `content-and-accessibility-fixes`, `light-theme-and-tokens`, a later change |
| `database-administrator` | A trial merge of #3 with the release of `secure-airtable-proxy` | `harden-web-server`, `contact-data-consent`, `fix-cv-generation`, `legacy-documents`, a later change |
| `product-strategy-analyst` | The same trial merge | `content-and-accessibility-fixes`, `contact-data-consent`, `fix-cv-generation`, a later change |

- **The first six** read the tip of the stack of open pull requests, which is what production will have once they merge. The last two read the same with the release of `secure-airtable-proxy` in it.
- **The findings,** and how many there are of each severity, stay out of this public repository until the changes that close them are in production ([base standards](/docs/standards/base-standards.md), section 13). Those of security are in the private security advisories of the project. The others are in `artifacts/.audit/`, which git ignores, in the owner's working copy. The report of each of those changes then names the findings that it closes.
- **One private list,** `artifacts/.audit/open-findings.md`, says what is still open. When the change that closes a finding is archived, its line goes to the closed ones, and the go/no-go of each release counts the open ones ([infrastructure notes](/docs/infra/README.md#before-a-release)).
- **Each finding has its change.** Some of these changes have no plan in this repository yet, and the private list names the ones that the table calls a later change. The order of the queue is a decision of the owner ([development guide](/docs/standards/development-guide.md#open-questions)).
