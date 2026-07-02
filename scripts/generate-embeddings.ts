/**
 * One-off authoring script: embeds the demo corpus and query set with a small
 * local model and writes data/embeddings.json, which is committed. It is never
 * imported at runtime — the app ships with precomputed vectors so no embedding
 * provider or model download is needed to run the example.
 *
 * Regenerate with: bun run generate:embeddings
 */
import { pipeline } from "@huggingface/transformers";

const MODEL = "Xenova/all-MiniLM-L6-v2";

const documents = [
  "A marooned botanist survives alone on Mars by growing food in the dust while mission control races to bring him home.",
  "Two astronauts drift untethered above Earth after debris shreds their shuttle, improvising a path to a distant station.",
  "A deep-space mining crew answers a distress beacon and brings something back aboard that hunts them one by one.",
  "A generation ship's crew wakes decades early and must decide whether to save the sleeping passengers or themselves.",
  "A retired safecracker assembles an old crew for one last casino vault job that unravels spectacularly on the night.",
  "Three small-time thieves plan a subway heist, but a hostage inside the train knows more about the loot than they do.",
  "An undercover detective infiltrates a bank-robbery ring while the ring's own mole rises through the police force.",
  "A getaway driver who orchestrates escapes to the beat of his playlists wants out after meeting a diner waitress.",
  "A washed-up boxer gets an impossible title shot and trains through the winter streets to go the distance.",
  "A small-town high-school hockey team of misfits rides a new coach's system all the way to the state final.",
  "An aging racehorse and an undersized jockey become an unlikely champion duo during the Depression.",
  "A young chess prodigy from an orphanage battles addiction on her way to facing the world champion.",
  "Two strangers keep meeting across decades of missed trains and near misses before finally saying hello.",
  "A lonely lighthouse keeper exchanges letters with a widow on the mainland, one letter per passing ship.",
  "A wedding planner falls for a groom two weeks before the ceremony she is being paid to perfect.",
  "An android caretaker raises the last human child in a bunker and learns what it means to be a parent.",
  "A cartographer discovers a village that appears on no map and vanishes every hundred years with the fog.",
  "A chef who lost his sense of taste rebuilds his life running a midnight food truck for insomniacs.",
  "A court composer grows obsessed with a rival whose effortless genius he can neither match nor stop hearing.",
  "A rookie firefighter must lead her crew out of a canyon blaze when the wind turns against them.",
] as const;

const queries = [
  {
    label: "space-survival",
    text: "stranded in space and fighting to make it back to Earth",
  },
  { label: "heist", text: "a carefully planned robbery that goes wrong" },
  { label: "underdog-sports", text: "an underdog chasing an improbable championship" },
  { label: "love-story", text: "two people slowly falling in love" },
] as const;

const DEFAULT_QUERY = "space-survival";

const embed = await pipeline("feature-extraction", MODEL);

async function embedText(text: string): Promise<number[]> {
  const output = await embed(text, { pooling: "mean", normalize: true });
  return Array.from(output.data as Float32Array).map((value) => Number(value.toFixed(8)));
}

const embeddedDocuments = [];
for (const content of documents) {
  embeddedDocuments.push({ content, embedding: await embedText(content) });
}

const embeddedQueries = [];
for (const query of queries) {
  embeddedQueries.push({ ...query, embedding: await embedText(query.text) });
}

const dimensions = embeddedDocuments[0]?.embedding.length;
if (!dimensions) throw new Error("No embeddings generated");

await Bun.write(
  new URL("../data/embeddings.json", import.meta.url),
  JSON.stringify(
    {
      model: MODEL,
      dimensions,
      defaultQuery: DEFAULT_QUERY,
      queries: embeddedQueries,
      documents: embeddedDocuments,
    },
    null,
    2,
  ),
);

console.log(`Wrote data/embeddings.json (${embeddedDocuments.length} documents, ${dimensions} dims)`);
