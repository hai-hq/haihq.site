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

export const collections = { publications };
