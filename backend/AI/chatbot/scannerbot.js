// chatbot/scannerbot.js — FIXED FOR @google/genai (v1.30.0+, Nov 2025)

import { minify } from "html-minifier-terser";
import get from "get-value";
import ISO6391 from "iso-639-1";

import ChatBot from "./chat.js";  // Now fully fixed Google GenAI
import AIError from "../errors.js";
import Prompts from "./prompts.js";
import DataURIs from "../../utils/DataURIs.js";
import * as cheerio from "cheerio";
import sharp from "sharp";

async function LLM_chatAndCheck(callbacks, options = {}) {
    options = Object.assign({}, { retry: 5, delay: 15000, multiplier: 2 }, options);

    if (!callbacks.exec) {
        const names = [`main`, `function`, `request`];
        for (const name of names) {
            if (!callbacks.exec && get(callbacks, name, { default: false })) {
                callbacks.exec = callbacks[name];
                delete callbacks[name];
            }
        }
    }
    if (!callbacks.exec) throw new ReferenceError("Missing exec callback");

    let attempts = 0;
    while (true) {
        try {
            return await callbacks.exec();
        } catch (error) {
            const status = error.status ?? error.code ?? 0;
            const isRetryable = [429, 500, 502, 503].includes(status);
            if (isRetryable && attempts < options.retry) {
                attempts++;
                const delay = options.delay * Math.pow(options.multiplier, attempts - 1);  // Fixed exponential backoff
                console.warn(`GenAI error (${status}). Retry #${attempts} in ${delay}ms`);
                if (callbacks.errors?.ratelimit) await callbacks.errors.ratelimit(error);
                await new Promise(r => setTimeout(r, delay));
            } else {
                if (callbacks.errors?.others) return await callbacks.errors.others(error);
                throw error;
            }
        }
    }
}

function checkLanguage(language) {
    if (!language || typeof language !== "string") return false;
    const valid = ISO6391.validate(language) ||
        ISO6391.getAllNames().includes(language) ||
        ISO6391.getAllNativeNames().includes(language);
    if (!valid) return false;
    return ISO6391.getAllNativeNames().includes(language) || ISO6391.getAllNames().includes(language)
        ? language
        : ISO6391.getName(language);
}

// Helper: convert dataURI(s) → Google inlineData format
// async function prepareFiles(contents) {
//     const uris = Array.isArray(contents) ? contents : [contents];
//     return Promise.all(
//         uris.map(async uri => {
//             const { mime, data } = await DataURIs.extract(uri);
//             return {
//                 inlineData: {
//                     mimeType: mime || "image/jpeg",
//                     data
//                 }
//             };
//         })
//     );
// }
async function prepareFiles(contents) {
    const uris = Array.isArray(contents) ? contents : [contents];
    return Promise.all(
        uris.map(async uri => {
            let { mime, data } = await DataURIs.extract(uri);
            let buffer = Buffer.from(data, 'base64');

            // ↓↓↓ IMPROVED: Optimal preprocessing for Gemini OCR accuracy
            if (mime.startsWith('image/')) {
                buffer = await sharp(buffer)
                    .rotate() // Auto-orient based on EXIF (fixes rotated phone scans)
                    .resize(3072, 3072, { 
                        fit: 'inside', 
                        withoutEnlargement: true // Don't upscale small images
                    })
                    .sharpen({ sigma: 1.5 }) // Light sharpen – greatly improves text readability
                    .png({ compressionLevel: 9, effort: 10 }) // Lossless PNG – zero quality loss, full color preservation
                    .toBuffer();
                mime = 'image/png';
                data = buffer.toString('base64');
            }

            return { inlineData: { mimeType: mime, data } };
        })
    );
}

// async function prepareFiles(contents) {
//     const uris = Array.isArray(contents) ? contents : [contents];
//     return Promise.all(
//         uris.map(async uri => {
//             let { mime, data } = await DataURIs.extract(uri);
//             let buffer = Buffer.from(data, 'base64');

//             // ENABLE THIS BLOCK
//             if (mime.startsWith('image/')) {
//                 buffer = await sharp(buffer)
//                     .rotate() // Auto-orient based on EXIF
//                     .linear(1.2, 0) // Increase contrast (Simple normalization)
//                     .resize(2048, 2048, { // 2048 is the sweet spot for Gemini Vision
//                         fit: 'inside',
//                         withoutEnlargement: true
//                     })
//                     .toBuffer();
//                     // .grayscale() // Remove color noise (helps with red lines vs black ink)
                
//                 mime = 'image/jpeg';
//                 data = buffer.toString('base64');
//             }

//             return {
//                 inlineData: {
//                     mimeType: mime,
//                     data
//                 }
//             };
//         })
//     );
// }

class OCRbot extends ChatBot {
    constructor(options) {
        // Safely merge generationConfig to avoid undefined
        const safeOptions = { ...options };
        if (safeOptions.generationConfig) {
            safeOptions.generationConfig = {
                ...safeOptions.generationConfig,
                responseMimeType: "application/json"  // Enforce JSON
            };
        } else {
            safeOptions.generationConfig = { responseMimeType: "application/json" };
        }

        super(safeOptions);
    }

    // async get_description(contents, details = {}, options = {}) {
    //     const files = await prepareFiles(contents);
    //     const language = checkLanguage(options.language);
    //     let result = {};

    //     // === Description + Keywords ===
    //     const needsDescription = !options.contents || options.contents.keywords !== false || options.contents.description !== false;
    //     if (needsDescription) {
    //         let prompt = "";
    //         if (details.context) prompt += details.context.trim() + "\n\n";
    //         prompt += await Prompts.read("description.description");
    //         prompt += "\n\nThe provided image(s) represent a book spread or consecutive pages. Treat them as a single continuous document. For a single image, consider the left and right halves as separate pages in the spread.";
    //         if (language) prompt += "\n\n" + await Prompts.read("responses.language", { language });

    //         const response = await LLM_chatAndCheck({
    //             exec: () => this.ConverseWithFile(prompt, files),
    //             errors: { ratelimit: () => this.history.pop() }
    //         });

    //         try {
    //             const parsed = JSON.parse(response);
    //             result = { ...result, ...parsed };
    //             console.log("\x1b[1m\x1b[32mDescription received:\x1b[0m", JSON.stringify(parsed, null, 2));
    //         } catch (e) {
    //             throw new AIError.Response.Incorrect("Expected JSON (description), got malformed response");
    //         }
    //     }

    //     // === Optional Summary ===
    //     if (options.contents?.summary) {
    //         let prompt = await Prompts.read("description.summary");
    //         if (details.context) prompt = details.context.trim() + "\n\n" + prompt;
    //         prompt += "\n\nThe provided image(s) represent a book spread or consecutive pages. Treat them as a single continuous document.";
    //         if (language) prompt += "\n\n" + await Prompts.read("responses.language", { language });

    //         const response = await LLM_chatAndCheck({
    //             exec: () => this.ConverseWithFile(prompt, files),
    //             errors: { ratelimit: () => this.history.pop() }
    //         });

    //         try {
    //             const parsed = JSON.parse(response);
    //             result.summary = parsed.summary || parsed;
    //             console.log("\x1b[1m\x1b[32mSummary received:\x1b[0m", result.summary);
    //         } catch (e) {
    //             console.warn("Summary JSON malformed, skipping");
    //         }
    //     }

    //     this.result = result;
    //     if (get(options, "reset", { default: true })) this.ResetConversation();
    //     return result;
    // }

    async extract(contents, details = {}, options = {}) {
        const files = await prepareFiles(contents);
        const language = checkLanguage(options.language);

        let prompt = "";
        if (details.context) prompt += details.context.trim() + "\n\n";
        prompt += await Prompts.read("extraction");  // your full_extraction.md
        if (details.style?.trim()) prompt += "\n\n" + details.style.trim();

        prompt += "\n\nAnalyze all images as one continuous document (book spreads or pages). Merge tables across images. Resolve ditto marks. Detect red/black/green ink for ownership. Output ONLY valid JSON with metadata, summary, and data array.";

        if (language && language.toLowerCase() !== "english") {
            prompt += `\n\nTranslate all text to English except names and codes.`;
        }

        const response = await LLM_chatAndCheck({
            exec: () => this.ConverseWithFile(prompt, files),
            errors: { ratelimit: () => this.history.pop() }
        });

        let parsed;
        try {
            parsed = JSON.parse(response);
        } catch (e) {
            console.warn("JSON failed, trying HTML fallback...");
            const html = response.match(/<html[\s\S]*<\/html>/i)?.[0];
            parsed = html ? this.parseHTML(await minify(html, { collapseWhitespace: true })) : { rawText: response };
        }

        const result = { raw: response, parsed };
        this.result = result;
        if (get(options, "reset", { default: true })) this.ResetConversation();
        return result;

    }

    parseHTML(html) {
        if (typeof html !== "string") return { texts: [], elements: [], styles: [], tables: [] };

        const $ = cheerio.load(html);
        const out = { texts: [], elements: [], styles: [], tables: [] };

        // Texts
        $('*').contents().filter((_, el) => el.type === 'text').each((_, el) => {
            const txt = $(el).text().trim();
            if (txt) out.texts.push(txt);
        });

        // Elements
        $('*').each((_, el) => {
            out.elements.push({
                tag: el.tagName.toLowerCase(),
                attributes: $(el).attr() || {},
                content: $(el).text().trim()
            });
        });

        // Styles
        $('style').each((_, el) => {
            const s = $(el).html()?.trim();
            if (s) out.styles.push(s);
        });
        $('[style]').each((_, el) => {
            const style = $(el).attr('style');
            if (style) out.styles.push({ selector: el.tagName.toLowerCase(), inline: style });
        });

        // Tables (improved selector robustness)
        $('table').each((_, table) => {
            const t = { headers: [], rows: [] };
            // Headers: prefer thead, fallback to first tr with th
            $(table).find('thead th').each((_, th) => t.headers.push($(th).text().trim()));
            if (t.headers.length === 0) {
                $(table).find('tr:first-child th').each((_, th) => t.headers.push($(th).text().trim()));
            }
            // Rows: tbody tr or any tr without th
            $(table).find('tbody tr').each((_, tr) => {
                const row = [];
                $(tr).find('td').each((_, td) => row.push($(td).text().trim()));
                if (row.length > 0) t.rows.push(row);
            });
            if (t.rows.length > 0 || t.headers.length > 0) out.tables.push(t);
        });

        out.texts = out.texts.map(t => t.replace(/\[censored\]/gi, '(censored)'));
        return out;
    }
}

export { OCRbot as default, OCRbot };