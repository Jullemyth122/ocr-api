// chat.js — FULLY FIXED for @google/genai v1.30.0 (Nov 2025) — Native contents array (no roles)
import { GoogleGenAI, HarmCategory, HarmBlockThreshold } from "@google/genai";

import AIError from "../errors.js";

class ChatBot {
    #genAI;
    history = [];  // For compatibility (not used in generateContent—Gemini is stateless for one-shots)

    constructor(options) {
        const mergedOptions = Object.assign(
            {
                apiKey: process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY || process.env.LLM_API_KEY,
                model: "gemini-2.5-flash",  
                // model: "gemini-3-flash-previw",  
                // model: "gemini-3-pro-preview",  
                // model: "gemini-3-pro",
                systemInstruction: options?.system || options?.["system prompt"] || undefined,
                generationConfig: {
                    temperature: 0.9,
                    topP: 0.95,
                    topK: 40,
                    maxOutputTokens: 50000,
                    responseMimeType: "application/json",  // Enforces JSON for parsing
                },
                // safetySettings: [
                //     { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
                //     { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                //     { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
                //     { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                // ],
            },
            options
        );

        // Debug: Log key (remove in prod)
        console.log("GenAI API Key loaded:", mergedOptions.apiKey ? "YES" : "MISSING!");

        this.options = mergedOptions;
        this.#genAI = new GoogleGenAI({ apiKey: this.options.apiKey });

        this.ResetConversation();
    }

    async countTokens(contents) {
        try {
            const result = await this.#genAI.models.countTokens({
                model: this.options.model,
                contents: contents,
            });
            return result;
        } catch (error) {
            console.error("Token counting failed:", error);
            throw error;
        }
    }

    async ConverseWithFile(contents, files = [], requestOptions = {}) {
        const mergedConfig = { ...this.options.generationConfig, ...requestOptions };

        // Build NATIVE Gemini contents: flat array of {text} + {inlineData}
        let genContents;
        if (typeof contents === "string" && files.length === 0) {
            // Simple text-only (string for speed)
            genContents = contents.trim();
        } else {
            // Multimodal: array [ {text: prompt}, {inlineData: ...}, ... ]
            genContents = [{ text: contents?.trim() || "" }];
            files.forEach(file => {
                if (file.inlineData) {
                    genContents.push({ inlineData: file.inlineData });
                }
            });
            if (genContents[0].text === "") genContents.shift();  // Drop empty prompt
        }

        if (!genContents || (typeof genContents === "string" && !genContents.trim()) || (Array.isArray(genContents) && genContents.length === 0)) {
            throw new AIError("No content or files provided");
        }

        const inputTokenCount = await this.countTokens(contents);
        console.log(`Input tokens: ${inputTokenCount.totalTokens ?? "unknown"}`);

        // No history prepending—Gemini generateContent is stateless (use startChat for multi-turn if needed)

        try {
            const result = await this.#genAI.models.generateContent({
                model: this.options.model,
                contents: genContents,  // ← FIXED: Native flat array/string
                generationConfig: mergedConfig,
                safetySettings: this.options.safetySettings,
                systemInstruction: this.options.systemInstruction,  // Applies globally
            });

            // Debug: Log full result structure (remove in prod)
            console.log("GenAI raw result:", JSON.stringify(result, null, 2));

            if (!result || !result.candidates || result.candidates.length === 0 || !result.candidates[0].content) {
                throw new AIError.Response(null, `Empty/invalid response from GenAI: ${JSON.stringify(result)}`);
            }

            // Extract text (Gemini v1.30.0 path: candidates[0].content.parts[0].text)
            const responseText = result.candidates[0].content.parts[0]?.text || "";

            if (!responseText) {
                throw new AIError.Response(null, "No text in response parts");
            }

            const usage = result.usageMetadata || {
                promptTokenCount: inputTokenCount || 0,
                candidatesTokenCount: 0,
                totalTokenCount: inputTokenCount || 0,
            };

            const tokens = {
                input: usage.promptTokenCount || inputTokenCount || 0,
                output: usage.candidatesTokenCount || 0,
                total: usage.totalTokenCount || (usage.promptTokenCount + usage.candidatesTokenCount) || 0,
            };

            // Log for monitoring
            console.log(`Output tokens: ${tokens.output} | Total: ${tokens.total}`);
            console.log("\x1b[1m\x1b[32mGemini response received\x1b[0m");


            // Append to history for compatibility (as simple text)
            this.history.push({ role: "model", content: responseText });

            console.log("\x1b[1m\x1b[32mReceived message (Google GenAI).\x1b[0m");
            return responseText;
        } catch (error) {
            console.error("GenAI request failed:", error);
            const status = error.status || error.code || 0;
            if (status === 429) {
                throw new AIError.Limit("Rate limit exceeded", error);
            } else if (status >= 500) {
                throw new AIError.Connection(null, error);
            } else if (error.message?.includes("blocked") || error.message?.includes("HARM")) {
                throw new AIError.Refusal(error.message);
            }
            throw new AIError(null, error);
        }
    }

    async Converse(contents, options) {
        return this.ConverseWithFile(contents, [], options);
    }

    ResetConversation() {
        this.history = [];
        return true;
    }
}

export default ChatBot;