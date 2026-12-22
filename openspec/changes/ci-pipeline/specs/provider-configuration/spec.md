## Purpose

Keep the configuration of the providers the server calls, Airtable and EmailJS, inside the server. The server reads it only to make its outbound calls and never returns it to a client, whatever the path, the method or the outcome.

## ADDED Requirements

### Requirement: No response reveals provider configuration

The server SHALL NOT include the value of any provider configuration variable in any response body or header, for any method or path, including error responses and the fallback page. The variables are the Airtable base id and API key, and the EmailJS service id, template id, auto-reply template id, public key and private key.

#### Scenario: Every path answers without the configured values

- **WHEN** the server runs with a distinct canary value in each provider variable except the Airtable API key and the EmailJS private key, which stay unset
- **AND** a client requests every page, every file the pages reference, each API route in each branch that answers before calling a provider, and paths the server does not define
- **THEN** no response body or header contains any canary value
- **AND** the server opens no outbound connection

#### Scenario: The former configuration route reveals nothing

- **WHEN** the server runs with a canary value in each EmailJS variable it reads before calling EmailJS
- **AND** a client sends `GET` and `HEAD` requests to `/api/emailjs-config`
- **THEN** no response body or header contains any canary value
