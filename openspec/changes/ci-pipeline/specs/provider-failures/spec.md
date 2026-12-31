## Purpose

Tell the client of the site's API when a call to a provider, Airtable or EmailJS, failed. The contact form, the e-mail service and the CV page decide by the status of the answer, so a failure with a success status would tell a visitor that a message was sent when it may not have been.

## ADDED Requirements

### Requirement: A failed provider call is answered as an error

When a call to Airtable or EmailJS fails, the server SHALL answer its client with the provider's status if that status is 400 or higher, and with 500 in any other case. A call also fails when the provider's answer breaks before its end, or cannot be read, whatever its status is.

#### Scenario: Reading a table when the answer breaks

- **WHEN** a client sends `GET /api/airtable/<table>`, and the test double answers with status 200 and closes the connection in the middle of the body
- **THEN** the client receives status 500 and a JSON body that holds only an `error`

#### Scenario: Saving a record when the answer breaks

- **WHEN** a client sends `POST /api/airtable/<table>` with a JSON body, and the test double answers with status 200 and closes the connection in the middle of the body
- **THEN** the client receives status 500 and a JSON body that holds only an `error`

#### Scenario: Sending a contact message when the answer breaks

- **WHEN** a client sends `POST /api/send-email` with a name, an e-mail address and a message, and the test double answers with status 200 and closes the connection in the middle of the body
- **THEN** the client receives status 500 and a JSON body that holds only an `error`

#### Scenario: A provider gives no answer

- **WHEN** a client sends a valid request to each API route, and the test double closes the connection without an answer
- **THEN** the client receives status 500 and a JSON body that holds only an `error`

#### Scenario: A provider answers with an error status

- **WHEN** a client sends a valid request to each API route, and the test double answers with an error status, first 400, the lowest one, and then 503, a failure of the provider itself
- **THEN** the client receives that status and a JSON body that holds only an `error`

#### Scenario: EmailJS refuses only one of the two e-mails

- **WHEN** a client sends `POST /api/send-email` with a name, an e-mail address and a message, and the test double accepts one of its two e-mails and answers the other with status 400, once for the notification and once for the confirmation
- **THEN** the client receives status 400 each time, and a JSON body that holds only an `error`

#### Scenario: A provider answers with neither a success nor an error

- **WHEN** a client sends a valid request to each API route, and the test double answers with status 399, the highest one under 400, and gives no other address
- **THEN** the client receives status 500 and a JSON body that holds only an `error`

#### Scenario: Airtable answers with no JSON object

- **WHEN** a client reads a table, and another one saves a record, and the test double answers each with status 200 and a body that is a page of HTML, that is empty, that is JSON without its end, or that is a JSON value but no object: `null`, an array or a number
- **THEN** each client receives status 500 and a JSON body that holds only an `error`
