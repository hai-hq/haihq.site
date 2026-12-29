import { getCollection, type CollectionEntry } from "astro:content";

export type Release = CollectionEntry<"releases">;
type Links = Release["data"]["links"];
type Facts = Release["data"]["facts"];

export const linkLabels: Record<keyof Links, string> = {
  page: "Release page",
  code: "Code",
  weights: "Weights",
  data: "Data",
  paper: "Paper",
  docs: "Docs",
};

export const factLabels: Record<keyof Facts, string> = {
  for: "What it is for",
  notFor: "What it is not for",
  status: "Status",
  data: "Data",
  results: "Results",
  testedWhere: "Tested where",
  limits: "Limits",
  licence: "Licence",
  funders: "Funders",
  contact: "Contact",
};

export async function getReleases(): Promise<Release[]> {
  const entries = await getCollection(
    "releases",
    ({ data }) => import.meta.env.DEV || !data.draft,
  );
  return entries.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export function releasePath(entry: Release): string {
  return `/releases/${entry.id}`;
}

export function releaseTitle(entry: Release): string {
  return `${entry.data.name} ${entry.data.version}`;
}

export function releaseUpdated(entry: Release): Date {
  const times = entry.data.changes.map((change) => change.date.valueOf());
  return new Date(Math.max(entry.data.date.valueOf(), ...times));
}

export function releaseLinks(entry: Release) {
  return (Object.keys(linkLabels) as (keyof Links)[]).flatMap((key) => {
    const href = entry.data.links[key];
    return href ? [{ key, label: linkLabels[key], href }] : [];
  });
}
