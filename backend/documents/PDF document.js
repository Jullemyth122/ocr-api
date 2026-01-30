// Import NPM modules
import { PDFDocument, PDFName, PDFString, PDFNumber, PDFBool } from "pdf-lib";

// Import our custom modules
import { Document } from "./document.js";

/**
 * A PDF document powered by PDF-lib
 * @class PDF_Document
 * @extends Document
 *
 * @property {PDFDocument} document - The main pdf-lib document
 * @property {Array} pages - The pages
 */
class PDF_Document extends Document {
    /**
     * Creates a PDF document instance.
     * @constructor
     * @param {object} document - The PDF document object from pdf-lib. Load it before you use it here.
     */
    constructor(document) {
        super(); // Call the constructor of the parent

        if (!PDF_Document.is(document)) {
            throw TypeError("The 'document' must be a pdf-lib PDFDocument.");
        }
        this.document = document;
    }

    /**
     * Set a custom metadata field in the PDF Info dictionary, using the most relevant PDF object type.
     * Supports string, number, boolean, and Date.
     * @param {string} key - The metadata key.
     * @param {string|number|boolean|Date} value - The metadata value.
     */
    setMetadata(key, value) {
        if (!key) {
            throw ReferenceError("What key should I put it into?");
        } else if (value == null || typeof value == `undefined`) {
            throw TypeError("The data should not be undefined or null.");
        }

        let pdfValue;
        switch (typeof value) {
            case `number`:
                pdfValue = PDFNumber.of(value);
                break;
            case `boolean`:
                pdfValue = value ? PDFBool.True : PDFBool.False;
                break;
            case `object`:
                if (value instanceof Date) {
                    // Format as PDF date string: D:YYYYMMDDHHmmSSOHH'mm'
                    const pad = (n, len = 2) => n.toString().padStart(len, "0");
                    const offset = -value.getTimezoneOffset();
                    const sign = offset >= 0 ? "+" : "-";
                    const absOffset = Math.abs(offset);
                    const hours = pad(Math.floor(absOffset / 60));
                    const mins = pad(absOffset % 60);
                    const pdfDate =
                        "D:" +
                        pad(value.getFullYear(), 4) +
                        pad(value.getMonth() + 1) +
                        pad(value.getDate()) +
                        pad(value.getHours()) +
                        pad(value.getMinutes()) +
                        pad(value.getSeconds()) +
                        (offset === 0 ? "Z" : `${sign}${hours}'${mins}'`);
                    pdfValue = PDFString.of(pdfDate);
                    break;
                }
            default:
                pdfValue = PDFString.of(String(value));
                break;
        }
        this.document.context.trailerInfo.set(PDFName.of(key), pdfValue);
    }

    /**
     * Get a custom metadata field from the PDF Info dictionary.
     * Returns the value in its original type (number, boolean, date, or string) if possible.
     * @param {string} key - The metadata key.
     * @returns {string|number|boolean|Date|null} The metadata value, or null if not found.
     */
    getMetadata(key) {
        if (!key) {
            throw ReferenceError("What key should I read from?");
        }

        const entry = this.document.context.trailerInfo.get(PDFName.of(key));
        if (!entry) return null;

        // Detect type and decode accordingly
        if (typeof entry.asNumber === "function") {
            try {
                return entry.asNumber();
            } catch { }
        }
        if (typeof entry.asBoolean === "function") {
            try {
                return entry.asBoolean();
            } catch { }
        }
        if (typeof entry.decodeText === "function") {
            const text = entry.decodeText();
            // Check for PDF date format: D:YYYYMMDDHHmmSSOHH'mm'
            if (/^D:\d{4}/.test(text)) {
                // Parse PDF date string
                const match =
                    /^D:(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(Z|[+\-]\d{2}'\d{2}')?/.exec(
                        text,
                    );
                if (match) {
                    const [, year, month, day, hour, min, sec, tz] = match;
                    let date = new Date(
                        Date.UTC(
                            parseInt(year),
                            parseInt(month) - 1,
                            parseInt(day),
                            parseInt(hour),
                            parseInt(min),
                            parseInt(sec),
                        ),
                    );
                    if (tz && tz !== "Z") {
                        // Adjust for timezone offset
                        const sign = tz[0] === "+" ? 1 : -1;
                        const [tzHour, tzMin] = tz.slice(1).split("'").map(Number);
                        const offset = sign * (tzHour * 60 + tzMin);
                        date = new Date(date.getTime() - offset * 60000);
                    }
                    return date;
                }
            }
            return text;
        }
        return null;
    }

    /**
     * Get the pages directly from the pdf-lib PDF
     * @readonly
     * @see https://ishort.ink/ERjF
     */
    get pages() {
        return this.document?.getPages() ?? [];
    }

    /**
     * Add a page to the PDF document.
     * @readonly
     * @see https://ishort.ink/LS54
     */
    get addPage() {
        return this.document.addPage;
    }

    /**
     * Inserts a page to the PDF document.
     * @readonly
     * @see https://ishort.ink/dyrX
     */
    get insertPage() {
        return this.document.insertPage;
    }

    /**
     * Rips off or removes a page from the document.
     * @readonly
     * @see https://ishort.ink/Vsv3
     */
    get removePage() {
        return this.document.removePage;
    }

    /**
     * Copies a page from another document.
     * @readonly
     * @see https://ishort.ink/6N2o
     */
    get copyPages() {
        return this.document.copyPages;
    }

    /**
     * Get the document's title.
     * @see https://ishort.ink/5EXQ
     * @returns {string} the document title
     */
    get title() {
        return this.document.getTitle();
    }

    /**
     * Set the document's title.
     * @param {string} name - The PDF's name
     */
    set title(name) {
        name?.trim() ? this.document.setTitle(name.trim()) : false;
    }

    /**
     * Get the document's authors.
     * @see https://ishort.ink/WMxA
     * @returns {Array<string>} The PDF's authors
     */
    get authors() {
        const authorStr = this.document.getAuthor();
        if (!authorStr) return [];
        // Split on semicolons not preceded by a backslash
        const authors = authorStr.split(/(?<!\\);/).map((entry) =>
            // Un-escape any escaped semicolons
            entry.replace(/\\;/g, ";"),
        );
        return authors;
    }

    /**
     * Set the document's authors.
     * @see https://ishort.ink/wF6D
     */
    set authors(value) {
        switch (typeof value) {
            case `object`:
                if (Array.isArray(value)) {
                    // Escape semicolons in each entry
                    value = value
                        .map((entry) => String(entry).replace(/;/g, "\\;"))
                        .join(";");
                    break;
                } else {
                    throw TypeError(
                        "The new value was an object but it wasn't an array. ",
                    );
                }
            case `number`:
                value = String(value);
                break;
            case `string`:
                break;
            default:
                throw TypeError(
                    "Supported author values only include arrays, numbers, or strings. ",
                );
        }

        this.document.setAuthor(value);
    }

    /**
     * Get the document's subject.
     * @returns {string} the PDF's subject
     */
    get subject() {
        return this.document.getSubject();
    }

    /**
     * Set the document's subject.
     * @param {string} subject - The PDF's subject
     */
    set subject(name) {
        name?.trim() ? this.document.setSubject(name.trim()) : false;
    }

    /**
     * Get the document's keywords.
     * @returns {string[]} the PDF's keywords as an array
     */
    get keywords() {
        const keywordsStr = this.document.getKeywords();
        if (!keywordsStr) return [];
        // Split on commas, trim whitespace
        return keywordsStr.split(",").map((k) => k.trim());
    }

    /**
     * Set the document's keywords.
     * @param {string[]|string} value - The PDF's keywords
     */
    set keywords(value) {
        if (Array.isArray(value)) {
            value = value.map((k) => String(k).replace(/,/g, "\\,")).join(",");
        }
        this.document.setKeywords(String(value));
    }

    /**
     * Get the document's producer.
     * @returns {string} the PDF's producer
     */
    get producer() {
        return this.document.getProducer();
    }

    /**
     * Set the document's producer.
     * @param {string} value - The PDF's producer
     */
    set producer(value) {
        value?.trim() ? this.document.setProducer(value.trim()) : false;
    }

    /**
     * Get the document's creator.
     * @returns {string} the PDF's creator
     */
    get creator() {
        return this.document.getCreator();
    }

    /**
     * Set the document's creator.
     * @param {string} value - The PDF's creator
     */
    set creator(value) {
        value?.trim() ? this.document.setCreator(value.trim()) : false;
    }

    /**
     * Get the document's creation date.
     * @returns {Date|null} the PDF's creation date
     */
    get creationDate() {
        const date = this.document.getCreationDate();
        return date instanceof Date ? date : null;
    }

    /**
     * Set the document's creation date.
     * @param {Date|string} value - The PDF's creation date
     */
    set creationDate(value) {
        if (value instanceof Date) {
            this.document.setCreationDate(value);
        } else if ([`string`, `number`].includes(typeof value)) {
            const d = new Date(value);
            if (!isNaN(d)) this.document.setCreationDate(d);
        }
    }

    /**
     * Get the document's modification date.
     * @returns {Date|undefined} the PDF's modification date
     */
    get modificationDate() {
        const date = this.document.getModificationDate();
        return date instanceof Date ? date : undefined;
    }

    /**
     * Set the document's modification date.
     * @param {Date|string} value - The PDF's modification date
     */
    set modificationDate(value) {
        if (value instanceof Date) {
            this.document.setModificationDate(value);
        } else if ([`string`, `number`].includes(typeof value)) {
            const d = new Date(value);
            if (!isNaN(d)) this.document.setModificationDate(d);
        }
    }

    /**
     * Export the document into bytes.
     * @async
     * @see https://ishort.ink/jgfq
     * @param {*} type - The type to export the document to
     * @param {object} options - The options, to be passed to the pdf-lib save. For exporting as a data URI, use `{dataUri: true}`.
     * @returns {ArrayBuffer|Buffer|string} Depends on what you've set
     */
    async export(type, options) {
        let export_data;
        switch (type) {
            case String:
                // Convert first to a buffer.
                export_data = pdfDoc.saveAsBase64(options);
                break;
            case ArrayBuffer:
            case Uint8Array:
            default:
                export_data = pdfDoc.save(options);
                break;
        }

        return await export_data;
    }

    /**
     * Test if a document is a valid PDFDocument.
     *
     * @static
     * @param {PDFDocument|*} content - The content to check.
     * @returns {boolean} on whether the passed content is a PDFDocument
     */
    static is(content) {
        return content instanceof PDFDocument;
    }
}

export {
    PDF_Document as default,
    PDF_Document,
    PDFDocument as PDFlib_Document,
};