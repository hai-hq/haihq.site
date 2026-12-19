---
title: "ReFHIR 0.1.0: FHIR queries that stay true"
description: ReFHIR is an open-source FHIR R4 server with live queries. Ask a FHIR question once, and the server sends the new answer each time the data changes.
date: 2026-12-19T10:00:00Z
type: announcement
project: refhir
authors: ["HAIHQ"]
---

Every screen and every agent that reads FHIR data must ask the same question later: is this still true?

A worklist shows the active patients. A chart shows the current medications. An agent plans from the allergies that it read a minute ago. Other people and other systems change that data all day. Today, each team writes its own polling, caching, and refresh code to keep up.

ReFHIR moves that job into the server. Today we release version 0.1.0.

> FHIR defines healthcare state. ReFHIR keeps software and AI synchronized with it.

## Ask once, stay current

ReFHIR is an open-source, reactive FHIR R4 server. A client runs a FHIR query and stays subscribed to its result. When a committed write changes what the query returns, the server runs the query again and sends the new result.

This program prints the active patients, and prints a new list each time the list changes:

```js
import { dial } from "@haihq/refhir";

const client = await dial("http://127.0.0.1:8080");
const watch = await client.search("Patient", {
  active: "true",
  _sort: "family",
});

function show(bundle) {
  const names = (bundle.entry ?? []).map(
    (e) => e.resource.name?.[0]?.family ?? "(no name)",
  );
  console.log(`${bundle.total} active: ${names.join(", ") || "-"}`);
}

show(watch.latest());
for (;;) show(await watch.next());
```

It contains no polling and no refetching. Create Ann, create Bee, deactivate Ann, and then create Cho and Dee in one transaction. The program prints this:

```text
0 active: -
1 active: Ann
2 active: Ann, Bee
1 active: Bee
3 active: Bee, Cho, Dee
```

Three things in this output matter:

- **A patient can leave the answer.** Ann was not deleted. She stopped matching the query, so the next result is without her.
- **A transaction arrives as one step.** Cho and Dee arrive together. There is no moment in which the list holds only one of them.
- **The order is part of the answer.** The list stays sorted by family name as it changes.

> Queries, not events, are the primary unit of synchronization.

To see how this differs from FHIR Subscriptions, read [Live queries and Subscriptions](https://refhir.haihq.org/docs/concepts/vs-subscriptions/).

## Agents that notice, and writes that refuse

An agent can act on data that changed while it was thinking. ReFHIR gives an agent runtime two tools for this problem:

1. **Live working context.** The agent keeps a live query for each piece of state that its plan depends on. When that state changes, the agent hears about it and can plan again.
2. **Writes that rest on what was read.** A write can carry the query results that it depends on. The server checks them in the same transaction as the write. If a result changed, the server refuses the write.

In the [agents guide](https://refhir.haihq.org/docs/concepts/agents/), a nurse records an allergy while an agent decides to prescribe. The agent sees the change, and the server refuses the prescription:

```text
agent sees 0 allergy record(s) and decides to prescribe
context changed: now 1 allergy record(s)
write refused: assumption 1 no longer holds: the result of AllergyIntolerance?patient=Patient/… has changed since it was read
```

ReFHIR does not lock data while the agent thinks. It refuses a write that rests on old data. What to do next, decide again or ask a person, stays with the agent runtime.

## A normal FHIR server too

Software that speaks FHIR can use ReFHIR with standard REST, search, and transactions. Version 0.1.0 includes:

| Area       | Support                                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------------------------- |
| FHIR       | R4 (4.0.1): read, vread, create, update, patch, delete, history, search, conditional writes, batch, and atomic transactions |
| Search     | The full R4 search parameter set, chaining, `_has`, `_include`, `_revinclude`, and compartments                             |
| Operations | `$everything`, `$export`, `$validate`, terminology operations, SDC operations, and more                                     |
| Live data  | Live queries over `/sync`, and R4 Subscriptions with `rest-hook` and `websocket` channels                                   |
| Security   | SMART App Launch 2.2, with scope and patient-compartment enforcement                                                        |
| Governance | A tamper-evident audit trail, request logs, metering, rate limits, and quotas                                               |
| Storage    | SQLite or Postgres                                                                                                          |
| Clients    | TypeScript (`@haihq/refhir`, with React hooks) and Go                                                                       |
| Deployment | A Docker image, a Helm chart, standbys, and read replicas                                                                   |

ReFHIR is written in Rust and released under Apache-2.0.

## Status

ReFHIR is version 0.x. The configuration, the `/sync` protocol, and the HTTP API can change before 1.0. The [changelog](https://github.com/hai-hq/refhir/blob/main/CHANGELOG.md) says when they change. ReFHIR is not a certified product.

## Try it

To start a server with Docker, run these commands:

```bash
git clone https://github.com/hai-hq/refhir.git
cd refhir
docker compose up --build
```

Then follow the [tutorial](https://refhir.haihq.org/docs/tutorial/) to build the live patient list from this post.

- [Documentation](https://refhir.haihq.org/docs/introduction/)
- [Source code on GitHub](https://github.com/hai-hq/refhir)
- [TypeScript client on npm](https://www.npmjs.com/package/@haihq/refhir)

## Help build it

We want to hear what you build, what breaks, and what is missing. Open an issue or a discussion on [GitHub](https://github.com/hai-hq/refhir). To contribute code, docs, or tests, read the [call for collaborators](/publications/call-for-collaborators).
