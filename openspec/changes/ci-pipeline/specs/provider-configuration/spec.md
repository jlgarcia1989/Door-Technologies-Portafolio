## Purpose

Keep the configuration of the providers the server calls, Airtable and EmailJS, inside the server. The server reads it from its environment only to make its outbound calls to that provider, and never returns it to a client, whatever the path, the method or the outcome.

## ADDED Requirements

### Requirement: No response reveals provider configuration

The server SHALL NOT return, in any response body or header, a value it reads from a provider configuration variable, for any method or path, including error responses and the fallback page. The variables are the Airtable base id and API key, and the EmailJS service id, template id, auto-reply template id, public key and private key.

#### Scenario: Every path answers without the configured values

- **WHEN** the server runs with a distinct canary value, new for each run, in each provider variable, and a test double stands in for both providers
- **AND** a client requests every page, every file the pages reference, each API route that the source of the server defines, in each of its branches (a provider's answer, a provider's error, a refused connection, and each refusal of the request), and paths the server does not define
- **THEN** no response body or header contains any canary value

#### Scenario: The former configuration route reveals nothing

- **WHEN** the server runs with a canary value in each EmailJS variable
- **AND** a client sends `GET` and `HEAD` requests to `/api/emailjs-config`
- **THEN** no response body or header contains any canary value

#### Scenario: Missing configuration answers without the configured values

- **WHEN** the server runs with canary values in some provider variables, but without the Airtable API key and without one of the EmailJS service id, template id and public key, once for each of the three
- **AND** a client calls each API route with a valid request
- **THEN** no response body or header contains any canary value
- **AND** the test double receives no request

### Requirement: Provider configuration goes only to its provider

The server SHALL send the Airtable base id and API key only in requests to the Airtable API, and the EmailJS identifiers and keys only in requests to EmailJS's send endpoint.

#### Scenario: Reading a table

- **WHEN** a client sends `GET /api/airtable/<table>` and the test double answers with records, compressed with gzip
- **THEN** the double receives exactly one request, a `GET` of `https://api.airtable.com/v0/<base id>/<table>` with the header `Authorization: Bearer <API key>`
- **AND** the client receives status 200 and the double's records

#### Scenario: Saving a record

- **WHEN** a client sends `POST /api/airtable/<table>` with a JSON body and the test double answers with records, compressed with gzip
- **THEN** the double receives exactly one request, a `POST` to `https://api.airtable.com/v0/<base id>/<table>` with the header `Authorization: Bearer <API key>` and the client's JSON body
- **AND** the client receives the double's answer

#### Scenario: Sending a contact message

- **WHEN** a client sends `POST /api/send-email` with a name, an e-mail address and a message, and the test double answers both calls, compressed with gzip
- **THEN** the double receives exactly two requests, each a `POST` to `https://api.emailjs.com/api/v1.0/email/send` whose JSON body holds the service id, the public key as `user_id` and the private key as `accessToken`
- **AND** one request uses the template id and the other the auto-reply template id
- **AND** the client receives a success answer that holds the double's answer to each e-mail
