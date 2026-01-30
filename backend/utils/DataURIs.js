// utils/DataURIs.js — FULLY FIXED & OPTIMIZED (Nov 2025)
import validator from "validator";
import { fileTypeFromBuffer } from "file-type";

/**
 * Data URI tools — now with .extract() for Google GenAI
 */
class DataURIs {
    /**
     * Validate data URI(s)
     */
    static test(contents, options = {}) {
        options = Object.assign({}, options);
        let valid = true;

        const checkOne = (item) => validator.isDataURI(item);

        if (typeof contents === "string") {
            valid = checkOne(contents);
        } else if (Array.isArray(contents)) {
            if (contents.length === 0) {
                valid = false;
            } else {
                valid = contents.every(checkOne);
            }
        } else {
            valid = false;
        }

        if (!valid && (options.error ?? true)) {
            throw new TypeError("Invalid or missing data URI(s)");
        }

        return valid;
    }

    /**
     * Extract mime type and raw base64 data from data URI(s)
     * This is the method used by scannerbot.js → REQUIRED
     */
    static async extract(dataURI) {
        this.test(dataURI, { error: true });

        // Match: data:image/png;base64,ABC123...
        const match = dataURI.match(/^data:([^;]+);base64,(.+)$/);
        if (!match) {
            throw new Error("Invalid data URI format");
        }

        const mime = match[1];        // e.g., image/jpeg
        const base64 = match[2];      // pure base64 string

        return { mime, data: base64 };
    }

    /**
     * Detect file type from buffer (fallback if needed)
     */
    static async get_fileType(content) {
        this.test(content);

        const extractOne = async (uri) => {
            const { data } = await this.extract(uri);
            const buffer = Buffer.from(data, "base64");
            const detected = await fileTypeFromBuffer(buffer);
            return detected || { mime: "application/octet-stream", ext: "bin" };
        };

        return Array.isArray(content)
            ? Promise.all(content.map(extractOne))
            : extractOne(content);
    }
}

export { DataURIs as default, DataURIs, DataURIs as DataURI_Tools };
