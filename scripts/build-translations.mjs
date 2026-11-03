// Development-only catalog generation. Sends static UI copy, never workspace data.
import { readFile, writeFile } from "node:fs/promises";
const source = JSON.parse(
  await readFile("scripts/translation-source.json", "utf8"),
);
const key = process.env.GEMINI_API_KEY;
if (!key)
  throw new Error("GEMINI_API_KEY is required to generate the static catalog.");
const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
let result = {};
try {
  result = JSON.parse(await readFile("src/lib/locales/en.json", "utf8"));
} catch {
  /* first run */
}
const pending = source.filter((text) => !Object.hasOwn(result, text));
const chunks = Array.from({ length: Math.ceil(pending.length / 30) }, (_, i) =>
  pending.slice(i * 30, i * 30 + 30),
);
let index = 0,
  completed = 0;
async function worker() {
  while (index < chunks.length) {
    const chunk = chunks[index++];
    let translations;
    for (let retry = 0; retry < 8; retry++) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      let response;
      try {
        response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": key,
            },
            signal: AbortSignal.timeout(35000),
            body: JSON.stringify({
              system_instruction: {
                parts: [
                  {
                    text: "Translate the supplied French UI strings into clear British English for VoyaPro, an internal travel agency management app. Preserve every {0}, {1}, etc. placeholder exactly; preserve VoyaPro, Gemini, Nusuk, hotel names, TND, URLs, IDs and technical identifiers. Already-English strings and identifiers should be returned unchanged. Do not invent content. Return only a JSON array of strings in the exact same order and length as the input.",
                  },
                ],
              },
              contents: [
                { role: "user", parts: [{ text: JSON.stringify(chunk) }] },
              ],
              generationConfig: {
                temperature: 0,
                maxOutputTokens: 8000,
                responseMimeType: "application/json",
                responseSchema: { type: "ARRAY", items: { type: "STRING" } },
              },
            }),
          },
        );
      } catch {
        continue;
      }
      if (!response.ok) {
        console.log(
          `Catalog provider status ${response.status}; retry ${retry + 1}.`,
        );
        if (response.status === 429 || response.status >= 500) {
          await new Promise((resolve) =>
            setTimeout(resolve, response.status === 429 ? 60000 : 10000),
          );
          continue;
        }
        throw new Error(`Translation provider returned ${response.status}`);
      }
      const payload = await response.json();
      const raw =
        payload.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? "")
          .join("") ?? "";
      try {
        translations = JSON.parse(raw);
      } catch {
        continue;
      }
      if (
        !Array.isArray(translations) ||
        translations.length !== chunk.length ||
        translations.some((text) => typeof text !== "string")
      ) {
        translations = null;
        continue;
      }
      if (
        translations.some(
          (text, i) =>
            JSON.stringify([...(chunk[i].match(/\{\d+\}/g) ?? [])].sort()) !==
            JSON.stringify([...(text.match(/\{\d+\}/g) ?? [])].sort()),
        )
      ) {
        translations = null;
        continue;
      }
      break;
    }
    if (!translations)
      throw new Error("Could not generate a complete catalog batch.");
    chunk.forEach((text, i) => {
      result[text] = translations[i];
    });
    completed++;
    await writeFile(
      "src/lib/locales/en.json",
      JSON.stringify(
        Object.fromEntries(
          Object.entries(result).sort(([a], [b]) => a.localeCompare(b)),
        ),
        null,
        2,
      ) + "\n",
    );
    console.log(
      `Translated ${completed}/${chunks.length} batches (${Object.keys(result).length}/${source.length} strings).`,
    );
  }
}
await worker();
