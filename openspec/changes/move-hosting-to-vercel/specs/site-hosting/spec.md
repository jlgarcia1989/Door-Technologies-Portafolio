# Spec Delta

## Purpose

Define what the public site publishes and from which branch, so that a change of host neither exposes the repository's other files nor changes the answer of any address that visitors use.

## ADDED Requirements

### Requirement: Only the site's files are published

The site SHALL publish as static files only its pages, page fragments, styles, browser modules, images and downloads, its sitemap and its crawler rules. It SHALL NOT publish the server's source, tests, scripts, documents, specifications, or package and tool configuration.

#### Scenario: Every file that the pages use is published

- **WHEN** the site is prepared for publication from a clean copy of the repository
- **THEN** every page, and every file that a page, fragment, style or module of the site refers to, is in the published files under the same address, with the same bytes

#### Scenario: Nothing else of the repository is published

- **WHEN** the site is prepared for publication from a clean copy of the repository
- **THEN** the published files hold no file outside the pages, fragments, styles, browser modules, assets, sitemap and crawler rules

### Requirement: Every address keeps its answer

The site SHALL answer each address of a page, a file or the API in the same way whether the server is started directly or run by the host as a function: the same status, the same body, and the same calls to the providers.

#### Scenario: An API address answers the same through the host's function

- **WHEN** a client sends the same request to each API route, in each of its branches, to the server started directly and to the host's function, with a test double in the place of both providers
- **THEN** both give the same status and the same body
- **AND** the test double receives the same calls from both

#### Scenario: An unknown address answers the same on the host

- **WHEN** a client requests an address that is no page, file or API route
- **THEN** the host is configured to give the status and the page that the server gives

### Requirement: Only the release branch is published

The site SHALL be published only from the release branch. A push to any other branch, or a pull request, SHALL NOT produce a public copy of the site.

#### Scenario: Another branch is not published

- **WHEN** the host prepares a version that is not for production, or does not say which kind it is
- **THEN** the preparation stops and nothing is published

#### Scenario: The release branch is published

- **WHEN** the host prepares the production version
- **THEN** the preparation continues

### Requirement: Dates in e-mails follow the owner's time zone

Every date or year that the site writes in an e-mail SHALL be the one of the America/Bogota time zone, whatever the time zone of the machine is.

#### Scenario: The last evening of the year

- **WHEN** the machine runs in UTC, the instant is 1 January 02:00 UTC, and a visitor sends a contact message
- **THEN** both e-mails show the year that ends, because in Bogota it is still 31 December
