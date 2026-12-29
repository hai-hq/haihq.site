---
name: ReFHIR
version: 0.x
kind: software
date: 2026-12-19
summary: An open-source FHIR R4 server with live queries, for applications and AI agents.
links:
  page: https://refhir.haihq.org
  code: https://github.com/hai-hq/refhir
  docs: https://refhir.haihq.org/docs/introduction/
facts:
  for: Applications and AI agents that read FHIR R4 data and need the current answer to each query.
  notFor: Uses that need a certified product. ReFHIR is not a certified product.
  status: Version 0.x. Not a certified product.
  data: Not applicable
  results: Not applicable
  testedWhere: Not applicable
  limits: The configuration, the /sync protocol, and the HTTP API can change before 1.0. Upgrades run forward-only schema migrations, so back up the database before you upgrade.
  licence: Apache-2.0
  funders: The people who work on HAIHQ.
  contact:
    - label: GitHub issues
      url: https://github.com/hai-hq/refhir/issues
    - label: Security reports
      url: https://github.com/hai-hq/refhir/security/advisories/new
changes:
  - date: 2026-12-19
    change: Version 0.1.0 released.
---

Health applications and AI agents read FHIR data that changes all the time. Today, each team writes its own polling, caching, and refresh code to keep up.

ReFHIR moves that job into the server. An application or agent runs a FHIR query once. When a committed write changes the result, the server sends the new result.

ReFHIR is also an ordinary FHIR server. Existing clients use standard REST, search, and transactions.
