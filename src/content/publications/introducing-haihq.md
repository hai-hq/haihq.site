---
title: "Introducing HAIHQ: open research and infrastructure for Health AI"
description: HAIHQ is a nonprofit, open-source research organization. We build models, datasets, benchmarks, and tooling for Health AI, and we release the work openly.
date: 2026-12-19T09:00:00Z
type: announcement
authors: ["HAIHQ"]
---

An AI agent reads a patient's record. It reasons for forty seconds, calls two tools, and then writes a prescription. During those forty seconds, a nurse records a new allergy.

Is the record that the agent read still true?

General AI research does not usually ask this question. In healthcare, the answer decides whether a system is safe to use. HAIHQ exists to work on questions like this one.

## What HAIHQ is

HAIHQ is a nonprofit, open-source research organization for Health AI. Our mission is to advance Health AI through open research and open technology.

We research technical problems in Health AI. We build the systems that we need to study them. We measure what works. Then we release the useful parts openly, so that others can inspect them, use them, and extend them.

## Why Health AI needs its own research

AI moves fast. But healthcare brings technical problems that general AI research does not solve:

- **Healthcare data has its own structure.** Records use standards such as FHIR, the standard for health records, and clinical code systems.
- **Healthcare systems must exchange data.** Interoperability is a requirement, not a feature.
- **Healthcare work has workflows and safety limits.** A model that does not know them can give an answer that is correct in general and wrong for the patient.
- **Healthcare data changes while software uses it.** Applications and agents must see the current state of a record and stay correct when it changes.

These problems need dedicated research and dedicated infrastructure. Progress depends on more than better models.

## What we build

| Area       | What it is                                                                          |
| ---------- | ----------------------------------------------------------------------------------- |
| Models     | Healthcare-specific and healthcare-adapted AI models                                |
| Datasets   | Open healthcare datasets to train, test, and study Health AI systems                |
| Benchmarks | Evaluations of capability, reliability, safety, robustness, and real-world behavior |
| Tooling    | Open infrastructure to build, test, and operate Health AI systems                   |

## How we work

We do research through building. Each project follows four steps:

1. **Research.** We start with a technical question.
2. **Build.** We build the system that we need to investigate it.
3. **Evaluate.** We measure what happens, and we report what failed.
4. **Open.** We release the useful parts: software, benchmarks, models, datasets, specifications, and reports.

Working systems show problems that theory alone can miss. That is why we build first and claim later.

## What we believe

- **Open by default.** Research becomes more valuable when others can inspect it and extend it.
- **Measure before claiming progress.** We evaluate systems against capabilities and failure modes that we define clearly.
- **Build to understand.** A system that runs teaches more than a system on paper.
- **Healthcare deserves healthcare-specific research.** General AI does not solve every healthcare problem.
- **Infrastructure matters.** Models need data layers, evaluations, and tools around them.

HAIHQ is not a healthcare provider, a software company, or a consultancy. We do not treat patients, and we do not sell products or services.

## Our first project: ReFHIR

Our first public project answers the question at the top of this page. [ReFHIR](https://refhir.haihq.org) is an open-source FHIR server whose query results stay live. An application or an agent asks a question once, and the server sends the new answer each time the data changes.

ReFHIR 0.1.0 is out now. Read [ReFHIR 0.1.0: FHIR queries that stay true](/publications/introducing-refhir) to learn what it does.

## Follow the work

We publish our research on this site: articles, announcements, and papers. To get new publications, subscribe to the [RSS feed](/publications/rss.xml). The code is on [GitHub](https://github.com/hai-hq).

## Build it with us

HAIHQ works with engineers, researchers, clinicians, universities, healthcare organizations, and sponsors. You can contribute, collaborate, or sponsor.

To take part, read the [call for collaborators](/publications/call-for-collaborators) or [apply on the Get involved page](/get-involved#join).
