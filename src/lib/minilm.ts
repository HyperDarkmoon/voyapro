import { hotelText } from "./recommend";
import type { Hotel } from "./types";

/** ONNX weights of sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2. */
const MODEL = "onnx-community/paraphrase-multilingual-MiniLM-L12-v2-ONNX";

type EmbeddingOutput = { tolist: () => number[][] };

type Extractor = (texts: string[], options: { pooling: "mean"; normalize: boolean }) => Promise<EmbeddingOutput>;

let loading: Promise<Extractor> | null = null;
const hotelVectors = new Map<string, number[]>();

function cacheKey(hotel: Hotel): string {
  return `${hotel.id}:${hotelText(hotel)}`;
}

export async function embedQueryAndHotels(
  hotels: Hotel[],
  query: string,
  onProgress?: (message: string) => void,
): Promise<{ query: number[]; hotels: number[][] }> {
  const missing = hotels.filter((hotel) => !hotelVectors.has(cacheKey(hotel)));
  const texts = [...missing.map((hotel) => hotelText(hotel)), query];
  const rows = await embed(texts, onProgress);
  missing.forEach((hotel, index) => {
    const row = rows[index];
    if (row) hotelVectors.set(cacheKey(hotel), row);
  });
  const queryVector = rows[rows.length - 1];
  if (!queryVector) throw new Error("embedding");
  return {
    query: queryVector,
    hotels: hotels.map((hotel) => hotelVectors.get(cacheKey(hotel)) ?? []),
  };
}

async function embed(texts: string[], onProgress?: (message: string) => void): Promise<number[][]> {
  const extractor = await model(onProgress);
  onProgress?.("Comparaison des descriptions…");
  const output = await extractor(texts, { pooling: "mean", normalize: true });
  const rows = output.tolist();
  if (rows.length !== texts.length) throw new Error("shape");
  return rows;
}

function model(onProgress?: (message: string) => void): Promise<Extractor> {
  if (!loading) {
    loading = load(onProgress).catch((error: unknown) => {
      loading = null;
      throw error;
    });
  }
  return loading;
}

async function load(onProgress?: (message: string) => void): Promise<Extractor> {
  onProgress?.("Téléchargement du modèle…");
  const transformers = await import("@huggingface/transformers");
  transformers.env.allowLocalModels = false;
  const pipe = await transformers.pipeline("feature-extraction", MODEL, {
    dtype: "q8",
    progress_callback: (info: { status?: string; progress?: number }) => {
      if (info.status === "progress" && typeof info.progress === "number") {
        onProgress?.(`Téléchargement du modèle… ${Math.round(info.progress)} %`);
      }
    },
  });
  return pipe as unknown as Extractor;
}
