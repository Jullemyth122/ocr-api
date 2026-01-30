// manager.js
// Import external modules
import get from "get-value";

// Import local modules
import OCRProcessor from "./processor.js";
import Messaging from "../../API/messaging.js";

/**
 * The OCR manager class is responsible for managing OCR requests taken directly from Express.js routes.
 * @class OCRManager
 * @requires OCRProcessor
 */
class OCRManager {
    /**
     * Creates a new OCR manager.
     * @constructor
     */
    constructor() {
        this.processor = new OCRProcessor();
    }

    /**
     * Process a request.
     * @async
     * @param {object} request - The request object containing the data to process.
     * @param {object} response - The response object to send the result.
     * @param {string} type - The request type.
     * @returns {Promise<boolean>} Returns true if the task was handled successfully.
     */
    async process(request, response, type) {
        response =
            response instanceof Messaging ? response : new Messaging(response);

        // Log the request.
        console.log(
            `\x1b[38;2;0;255;0mThe user at \x1b[0m${request.ip}\x1b[38;2;0;255;0m wants to \x1b[1mextract text\x1b[0m\x1b[38;2;0;255;0m from images with the following data: \x1b[0m\x1b[3m\n${JSON.stringify(request.body, null, 2)}\x1b[0m`,
        );

        // Only accept strings as type
        type = typeof type != `string` ? undefined : type;

        // Set the options.
        let options = {};
        Object.entries({ "options": "model", "details": "details", "language": "language", "contents": "contents", "todo": "contents" }).forEach(([key, value]) => {
            if (get(request, `query.${key}`) || get(request, `body.${key}`)) {
                try {
                    options[value] = JSON.parse(
                        get(request, `query.${key}`) || get(request, `body.${key}`),
                    );
                } catch (error) {
                    if (error instanceof SyntaxError) {
                        // This is needed for values that we will just pass directly - not in an object. 
                        options[value] = get(request, `query.${key}`) || get(request, `body.${key}`);
                    } else {
                        throw error;
                    }
                }
            }
        });

        // Get the actual request content (the scans).
        let scans =
            get(request, "requiredDetails.scan", { default: null }) ||
            get(request, "body.scan", { default: null });

        // Process the request using the OCR processor.
        // In process():
        let results = {};

        if (typeof type == `undefined` || type.includes("desc")) {
            results[`description`] = await this.processor.describe(scans, options);
        }

        if (typeof type == `undefined` || type.includes("extract")) {
            const extraction = await this.processor.extract(scans, options);

            // Normalize extraction (same logic as routes)
            let normalized;
            if (Array.isArray(extraction)) {
                if (extraction.length === 0) {
                    normalized = { raw: null, parsed: null };
                } else if (extraction.length === 1) {
                    normalized = extraction[0];
                } else {
                    normalized = {
                        raw: extraction.map(e => e?.raw || "").join("\n\n<!-- PAGE BREAK -->\n\n"),
                        parsed: extraction.map(e => e?.parsed ?? {})
                    };
                }
            } else {
                normalized = extraction || { raw: null, parsed: null };
            }

            console.log('Normalized extraction:', normalized);  // Debug: See post-normalization
            results[`text`] = normalized.raw;  // Store raw HTML as before
            results[`structured_data`] = normalized.parsed;  // New
        }



        [`text`, `description`].forEach((key) => {
            // Remove falsey results
            if (results.hasOwnProperty(key) && !results[key]) {
                delete results[key];
            }
        });

        // Send the result back to the client.
        response.send(results);
        return true;
    }
}

export { OCRManager as default, OCRManager };