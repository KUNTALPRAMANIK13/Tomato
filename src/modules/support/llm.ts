import { env } from "../../config/env.js";
import { AppError } from "../../utils/app-error.js";
import {
  supportToolNames,
  type SupportToolName,
  type SupportToolResults,
} from "./service.js";

const systemPrompt =
  "You are Tomato Live order support. Never invent or guess an order status, ETA, timestamp, or event. Use only function tool results and supplied verified data. If a requested detail is absent, say it is unavailable. Answer the customer's question concisely and do not claim that an action was taken.";

const toolDefinitions = supportToolNames.map((name) => ({
  name,
  description: `Return real database or Redis data for this order using ${name}.`,
  parameters: {
    type: "OBJECT",
    properties: {
      order_id: {
        type: "STRING",
        description: "The authorized order UUID",
      },
    },
    required: ["order_id"],
    additionalProperties: false,
  },
}));

async function executeRequestedTool(
  name: string,
  args: unknown,
  authorizedOrderId: string,
  toolResults: SupportToolResults,
): Promise<unknown> {
  if (!supportToolNames.includes(name as SupportToolName)) {
    throw new AppError(502, "LLM_INVALID_TOOL", "Gemini requested an unsupported tool");
  }
  if (typeof args !== "object" || args === null || !("order_id" in args)) {
    throw new AppError(502, "LLM_INVALID_TOOL", "Gemini requested a tool without an order id");
  }
  const toolArgs = args as { order_id: unknown };
  if (toolArgs.order_id !== authorizedOrderId) {
    throw new AppError(
      502,
      "LLM_INVALID_TOOL",
      "Gemini requested data for an unauthorized order",
    );
  }
  return toolResults[name as SupportToolName];
}

interface GeminiPart {
  text?: string;
  functionCall?: { name: string; args: unknown };
  functionResponse?: { name: string; response: { result: unknown } };
}

interface GeminiResponse {
  candidates?: Array<{ content?: { role?: string; parts?: GeminiPart[] } }>;
}

type GeminiContent = {
  role: "user" | "model";
  parts: GeminiPart[];
};

async function requestGemini(
  contents: GeminiContent[],
  mode: "ANY" | "AUTO",
): Promise<GeminiResponse> {
  let response: globalThis.Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY!,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          tools: [{ functionDeclarations: toolDefinitions }],
          toolConfig: {
            functionCallingConfig: {
              mode,
              allowedFunctionNames: supportToolNames,
            },
          },
        }),
      },
    );
  } catch {
    throw new AppError(
      502,
      "LLM_UNAVAILABLE",
      "The Gemini support model could not be reached",
    );
  }

  if (!response.ok) {
    throw new AppError(
      502,
      "LLM_REQUEST_FAILED",
      "The Gemini support model request failed",
      { status: response.status },
    );
  }
  return (await response.json()) as GeminiResponse;
}

export async function generateGroundedAnswer(
  question: string,
  orderId: string,
  delayReason: string,
  toolResults: SupportToolResults,
): Promise<string> {
  const contents: GeminiContent[] = [
    {
      role: "user",
      parts: [
        {
          text: `Verified order ID: ${orderId}\nCustomer question: ${question}\nVerified delay classification: ${delayReason}`,
        },
      ],
    },
  ];

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const payload = await requestGemini(contents, attempt === 0 ? "ANY" : "AUTO");
    const content = payload.candidates?.[0]?.content;
    const parts = content?.parts;
    if (!content || !parts?.length) {
      throw new AppError(
        502,
        "LLM_INVALID_RESPONSE",
        "Gemini returned no support response",
      );
    }

    const calls = parts.filter(
      (
        part,
      ): part is GeminiPart & {
        functionCall: { name: string; args: unknown };
      } => part.functionCall !== undefined,
    );
    if (calls.length > 0) {
      contents.push({ role: "model", parts });
      const responses: GeminiPart[] = [];
      for (const part of calls) {
        const result = await executeRequestedTool(
          part.functionCall.name,
          part.functionCall.args,
          orderId,
          toolResults,
        );
        responses.push({
          functionResponse: {
            name: part.functionCall.name,
            response: { result },
          },
        });
      }
      contents.push({ role: "user", parts: responses });
      continue;
    }

    const answer = parts
      .map((part) => part.text)
      .filter((text): text is string => typeof text === "string")
      .join("\n")
      .trim();
    if (answer) {
      return answer;
    }
    throw new AppError(
      502,
      "LLM_INVALID_RESPONSE",
      "Gemini returned no grounded answer",
    );
  }
  throw new AppError(
    502,
    "LLM_TOOL_LIMIT",
    "Gemini exceeded the tool-call limit",
  );
}
