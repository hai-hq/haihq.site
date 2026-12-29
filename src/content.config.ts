import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

export const publicationTypes = {
  article: "Article",
  announcement: "Announcement",
  paper: "Paper",
} as const;

export const projects = {
  haihq: "HAIHQ",
  refhir: "ReFHIR",
} as const;

const publications = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/publications" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    type: z.enum(["article", "announcement", "paper"]),
    project: z.enum(["haihq", "refhir"]).default("haihq"),
    authors: z.array(z.string()).min(1),
    url: z.url().optional(),
    pdf: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

export const releaseKinds = {
  model: "Model",
  benchmark: "Benchmark",
  dataset: "Dataset",
  software: "Software",
} as const;

const releases = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/releases" }),
  schema: z.object({
    name: z.string(),
    version: z.string(),
    kind: z.enum(["model", "benchmark", "dataset", "software"]),
    date: z.coerce.date(),
    summary: z.string(),
    links: z.object({
      page: z.url().optional(),
      code: z.url().optional(),
      weights: z.url().optional(),
      data: z.url().optional(),
      paper: z.url().optional(),
      docs: z.url().optional(),
    }),
    facts: z.object({
      for: z.string(),
      notFor: z.string(),
      status: z.string(),
      data: z.string(),
      results: z.string(),
      testedWhere: z.string(),
      limits: z.string(),
      licence: z.string(),
      funders: z.string(),
      contact: z.array(z.object({ label: z.string(), url: z.url() })).min(1),
    }),
    changes: z
      .array(z.object({ date: z.coerce.date(), change: z.string() }))
      .default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { publications, releases };
