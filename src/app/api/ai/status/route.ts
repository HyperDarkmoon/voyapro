import { isGeminiEnabled, geminiModel } from "@/lib/server/ai/gemini";
import { jsonResponse } from "@/lib/server/http";
export function GET() {
  return jsonResponse({
    provider: "gemini",
    configured: isGeminiEnabled(),
    model: geminiModel(),
  });
}
