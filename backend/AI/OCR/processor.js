// processor.js
// Import NPM and native modules.
import get from "get-value";
import validator from "validator";

// Import local modules
import { Document, Page } from "../../documents/document.js";
import { PDF_Document, PDFlib_Document } from "../../documents/PDF document.js";
import OCRbot from "../chatbot/scannerbot.js";
import DataURIs from "../../utils/DataURIs.js";
import ChatBotFiles from "../chatbot/files.js";

/**
 * Shared utility function to process content.
 * @param {string|Array<string>|PDF_Document|Document|Page} content - The document contents
 * @param {object} options - The options
 * @param {object} callbacks - A dictionary of callbacks for processing different content types
 * @returns {Promise<any>} The result of processing the content
 */
async function processContent(content, options, callbacks) {
    options = Object.assign({}, options); // Force convert to object

    // If the content is a valid data URI:
    if (typeof content === "string" && validator.isDataURI(content)) {
        return await callbacks.dataUri(content, options);
    }

    // 2. If the content is a PDF_Document instance:
    else if (content instanceof PDF_Document) {
        return await callbacks.pdfDocument(content, options);
    }

    // 3. If the content is an array:
    else if (Array.isArray(content)) {
        return await callbacks.array(content, options);
    }

    // 4. If the content is an instance of Document:
    else if (content instanceof Document) {
        return await callbacks.document(content, options);
    }

    // 5. If the content is an instance of Page:
    else if (content instanceof Page) {
        return await callbacks.page(content, options);
    }

    // Default case: return null
    return null;
}

/**
 * Normalizes the extraction result from the OCR bot.
 * @param {any} res - The raw result from the bot
 * @returns {object} - { raw, parsed }
 */
function normalizeExtraction(res) {
    if (res == null) return { raw: null, parsed: null };

    // If array of page results
    if (Array.isArray(res)) {
        if (res.length === 0) return { raw: null, parsed: null };
        if (res.length === 1) {
            // single-item array -> normalize that single value
            return normalizeExtraction(res[0]);
        }
        // multiple pages -> aggregate
        const raws = res.map(r => {
            if (!r) return "";
            if (typeof r === 'string') return r;
            return (typeof r.raw === 'string' && r.raw.length) ? r.raw : "";
        });
        const parseds = res.map(r => (r && typeof r.parsed !== 'undefined') ? r.parsed : null);
        return {
            raw: raws.join("\n\n<!-- PAGE BREAK -->\n\n"),
            parsed: parseds
        };
    }

    // If it's a plain string (LLM response)
    if (typeof res === 'string') {
        let str = res.trim();
        console.log('Attempting to parse string response:', str.slice(0, 200) + '...');

        // 1. Try to find JSON in markdown code blocks
        const jsonFence = str.match(/```(?:json)?\s*([\s\S]*?)```/i);
        if (jsonFence) {
            str = jsonFence[1].trim();
        }

        // 2. Attempt to repair common JSON errors before parsing
        try {
            const parsedJson = JSON.parse(str);
            return { raw: res, parsed: parsedJson };
        } catch (err) {
            console.warn("Standard JSON parse failed, attempting repair...", err.message);

            // Simple repair attempts
            let repaired = str;
            // Fix trailing commas
            repaired = repaired.replace(/,\s*}/g, '}').replace(/,\s*]/g, ']');
            // Fix single quotes to double quotes (basic)
            repaired = repaired.replace(/'/g, '"');

            try {
                const parsedJson = JSON.parse(repaired);
                return { raw: res, parsed: parsedJson };
            } catch (repairErr) {
                // If it looks like a JSON object but failed, return error details
                if (str.startsWith('{') || str.startsWith('[')) {
                    return { raw: res, parsed: { parseError: repairErr.message, rawSample: str.slice(0, 1000) } };
                }
            }
        }

        // Nothing parseable: treat as HTML/plain text
        return { raw: res, parsed: null };
    }

    // If it's an object
    if (typeof res === 'object') {
        // If it already uses the { raw, parsed } shape
        if ('raw' in res || 'parsed' in res) {
            return {
                raw: res.raw ?? null,
                parsed: (typeof res.parsed !== 'undefined') ? res.parsed : (res.json ?? null)
            };
        }

        // If the object looks like { json: ... } or similar
        if ('json' in res) {
            return { raw: null, parsed: res.json };
        }

        // Fallback: put the object into parsed, no raw string
        return { raw: null, parsed: res };
    }

    // Last resort: convert to string
    return { raw: String(res), parsed: null };
}

/**
 * OCRProcessor is responsible for managing OCR requests.
 * @class OCRProcessor
 *
 * @requires OCRbot
 *
 * @property {object} #tools - The instantiated modules needed for the Class
 * @property {OCRbot} #tools.chatbot - The chatbot for OCR
 */
class OCRProcessor {
    /**
     * Creates a new OCR processor.
     * @constructor
     * @param {object} options - The options
     * @param {object} options.chatbot - The options for the chat bot
     */
    constructor(options) {
        options = Object.assign({}, options);
        this.#tools.chatbot = new OCRbot(options.chatbot);
        this.options = options;
    }

    #tools = {
        chatbot: null,
    };

    /**
     * Extracts all texts provided in a document.
     *
     * @async
     * @param {string|Array<string>|PDF_Document|Document|Page} content - The document contents
     * @param {object} options - The options
     * @returns {Object} normalized { raw, parsed } (always this shape)
     */
    async extract(content, options) {
        // Force options to be a dictionary.
        options = Object.assign({}, options);

        const callbacks = {
            dataUri: async (dataUri, options) => {
                const fileType = await DataURIs.get_fileType(dataUri);

                // Console log the file type.
                console.log(`File type detected: ${fileType?.mime || "unknown"}`);

                if (fileType?.mime?.includes("application/pdf")) {
                    // If the file is a PDF, load it and extract text.
                    const pdfDoc = new PDF_Document(await PDFlib_Document.load(dataUri));
                    return await this.extract(pdfDoc, options);
                } else {
                    // Extract the details from options, and then delete it.
                    let document_details = options[`details`];

                    // Otherwise, extract text from the data URI using the chatbot.
                    return await this.#tools.chatbot.extract(dataUri, document_details, options);
                }
            },
            pdfDocument: async (pdfDoc, options) => {
                // Extract the details from options, and then delete it.
                let document_details = options[`details`];

                const results = [];
                for (
                    let page_number = 0;
                    page_number < pdfDoc.document.getPages().length;
                    page_number++
                ) {
                    // Display progress in the console.
                    console.log(
                        `\x1b[38;2;0;255;0mProcessing page ${page_number + 1} of ${pdfDoc.document.getPages().length}...\x1b[0m`,
                    );

                    const singlePdfDoc = await PDFlib_Document.create();
                    const [copiedPage] = await singlePdfDoc.copyPages(pdfDoc.document, [
                        page_number,
                    ]);
                    singlePdfDoc.addPage(copiedPage);
                    const dataUri = await singlePdfDoc.saveAsBase64({ dataUri: true });

                    results.push(await this.#tools.chatbot.extract(dataUri, document_details, options));
                }
                return results.length == 1 ? results[0] : results;
            },
            // ←←← REVISED FOR TRUE BATCHING ←←←
            array: async (array, options) => {
                DataURIs.test(array);
                let document_details = options.details || {};

                console.log(`\x1b[1m\x1b[34mBATCH PROCESSING ${array.length} IMAGES IN ONE GEMINI REQUEST\x1b[0m`);

                // Simple logging for debugging
                array.forEach((uri, idx) => {
                    console.log(`Scan ${idx + 1}/${array.length} URI length: ${uri.length} chars`);
                });

                // Send ALL images at once — one API call, full context, lower cost, better accuracy
                const batchResult = await this.#tools.chatbot.extract(array, document_details, options);

                // normalizeExtraction handles the single result correctly
                return normalizeExtraction(batchResult);
            },
            // ←←← END OF CHANGE ←←←
            document: async (doc, options) => {
                if (!doc?.pages?.length) {
                    return null;
                }
                return await Promise.all(
                    doc.pages.map((page) => this.extract(page, options)),
                );
            },
            page: async (page, options) => {
                if (!page.image) {
                    return null;
                }
                return await this.extract(page.image, options);
            },
        };

        // Run the processing (this may return a string, object, or array)
        const rawResult = await processContent(content, options, callbacks);

        console.log('Raw result from chatbot.extract:', rawResult);

        const normalized = normalizeExtraction(rawResult);
        return normalized;
    }

    /**
     * Describes the document, or at least a certain page of it.
     * @async
     * @param {string|Array<string>|PDF_Document|Document|Page} content - The document contents
     * @param {object} options - The options
     * @returns {Array|object|null} depends on whatever is passed. Returns null, however, if no content is found for a Document or a Page.
     */
    async describe(content, options) {
        // Force options to be a dictionary.
        options = Object.assign({}, options);

        const callbacks = {
            dataUri: async (dataUri, options) => {
                const fileType = await DataURIs.get_fileType(dataUri);

                // Console log the file type.
                console.log(`File type detected: ${fileType?.mime || "unknown"}`);

                // If the file is a PDF, load it and describe it.
                if (fileType?.mime?.includes("application/pdf")) {
                    const pdfDoc = new PDF_Document(await PDFlib_Document.load(dataUri));
                    return await this.describe(pdfDoc, options);
                } else {
                    // Extract the details from options, and then delete it.
                    let document_details = options[`details`];

                    // Otherwise, describe the data URI using the chatbot.
                    return await this.#tools.chatbot.get_description(dataUri, document_details, options);
                }
            },
            pdfDocument: async (pdfDoc, options) => {
                // Extract the details from options, and then delete it.
                let document_details = options[`details`];

                const results = [];
                for (
                    let page_number = 0;
                    page_number < pdfDoc.document.getPages().length;
                    page_number++
                ) {
                    // Display progress in the console.
                    console.log(
                        `\x1b[38;2;0;255;0mProcessing page ${page_number + 1} of ${pdfDoc.document.getPages().length}...\x1b[0m`,
                    );

                    const singlePdfDoc = await PDFlib_Document.create();
                    const [copiedPage] = await singlePdfDoc.copyPages(pdfDoc.document, [
                        page_number,
                    ]);
                    singlePdfDoc.addPage(copiedPage);
                    const dataUri = await singlePdfDoc.saveAsBase64({ dataUri: true });

                    results.push(await this.#tools.chatbot.get_description(dataUri, document_details, options));
                }
                if (results.length > 1) {
                    // If there are multiple pages, return a dictionary with page numbers as keys.
                    const resultDict = {};
                    for (let i = 0; i < results.length; i++) {
                        resultDict[`${i + 1}`] = results[i];
                    }

                    // Update the console log to indicate that an overview is being generated.
                    console.log(
                        `\x1b[38;2;0;255;0mGenerating overview for the PDF document...\x1b[0m`,
                    );

                    // Generate an overview of the PDF document.
                    const dataUri = await pdfDoc.export(String, { dataUri: true });

                    resultDict["overview"] = await this.#tools.chatbot.get_description([dataUri], document_details, options);
                    return resultDict;
                }
                return results;
            },
            array: async (array, options) => {
                DataURIs.test(array);
                let document_details = options[`details`];

                // Detailed URI logging
                array.forEach((uri, idx) => {
                    console.log(`Scan ${idx} full URI (sample): ${uri.slice(0, 100)}...${uri.slice(-50)} (total length: ${uri.length})`);
                });

                return await Promise.all(array.map((item) => this.describe(item, options)));
            },
            document: async (doc, options) => {
                if (!doc?.pages.length) {
                    return null;
                }
                return await Promise.all(
                    doc.pages.map((page) => this.describe(page, options)),
                );
            },
            page: async (page, options) => {
                if (!page.image) {
                    return null;
                }
                return await this.describe(page.image, options);
            },
        };

        return await processContent(content, options, callbacks);
    }
}

export { OCRProcessor as default, OCRProcessor };