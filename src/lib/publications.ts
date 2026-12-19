import { getCollection, type CollectionEntry } from "astro:content";

export type Publication = CollectionEntry<"publications">;

export async function getPublications(): Promise<Publication[]> {
  const entries = await getCollection(
    "publications",
    ({ data }) => import.meta.env.DEV || !data.draft,
  );
  return entries.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export function publicationPath(entry: Publication): string {
  return `/publications/${entry.id}`;
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
