// Import custom modules
import { Page } from "./page.js";

/**
 * The document class is a representation of a document and its details.
 * @class Doc
 *
 * @property {Array<Page>} pages - the pages of the document
 * @property {string} title - the title of the document
 * @property {Array<string>} authors - The names of the authors
 * @property {string} subject - The subject
 * @property {string} description - A description of the document
 * @property {string} publisher - The publisher information
 * @property {object} series - The series, if applicable
 * @property {string} series.name - The name of the series
 * @property {number} series.index - The position in the series
 * @property {number|null} series_index - The position in the series
 * @property {string} ISBN - ISBN number
 * @property {Array<string>} tags - Tags or keywords
 * @property {number|null} rating - A rating (e.g., 0-5)
 */

class Doc {
    title;
    authors = [];
    subject;
    description;
    publisher;
    series;
    ISBN;
    tags = [];
    rating;
    pages = [];

    /**
     * Creates a new document instance.
     * @constructor
     * @param {Object} details - The initialization parameters.
     * @see All the properties of the said class.
     */
    constructor(details) {
        // For details to be an object if it isn't already.
        details = Object.assign({}, details);

        // Import only the elements whose keys are preperties of this class.
        Object.keys(details).length
            ? Object.entries(details).forEach(([key, value]) => {
                if (this.hasOwnProperty(key)) {
                    this[key] = value;
                }
            })
            : false;
    }

    /**
     * Add a page to the document.
     *
     * @param {Page|Array<Page>} page - The page or pages to add
     * @param {number} index - Start index of the pages to add
     * @returns {number} The number of pages added if multiple pages were added, or the page number at which the page was added if a single page was added.
     */
    addPage(page, index) {
        // If multiple pages are added, recursively perform for each page.
        if (Array.isArray(page)) {
            let pages_added = 0;
            if (pages.length) {
                page.forEach((page) => {
                    this.addPage(page);
                    pages_added++;
                });
            }
            return pages_added;
        } else if (page instanceof Page) {
        } else if (typeof page == `object`) {
            // Convert the object to a page.
            page = new Page(page);
        } else {
            // Throw a type error because of not being a supported object.
            throw new TypeError(`Unsupported object type: ${typeof page}`);
        }

        let page_addedTo = 0;

        // Check if index is provided
        if (!isNaN(index) && index != null) {
            switch (typeof index) {
                case `string`:
                    // Convert to a number.
                    index = Number(index);
                case `number`:
                    // Only use integers.
                    index = parseInt(index);

                    // If number is less than 0, treat it has going from the end of the list.
                    if (index < 0) {
                        index = this.pages.length + index;
                    }

                    // If the index is than the length, then assume that the user's just adding a page at the end.
                    if (index >= this.pages.length + 1) {
                        index = null;
                    } else if (index < 0) {
                        // If the index is still less than 0 or is higher than 0, throw an error.
                        throw new RangeError(`Index out of range: ${index}`);
                    }
                default:
                    throw new TypeError(`Unsupported index type: ${typeof index}`);
            }
        }

        if (!isNaN(index) && index != null) {
            // Insert the page at the specified index
            this.pages.splice(index, 0, page);
            page_addedTo = index;
        } else {
            // Add the page to the end of the array
            this.pages.push(page);
            page_addedTo = this.pages.length;
        }

        return page_addedTo;
    }

    /**
     * Rips off or removes a page from the document.
     *
     * @param {number} page - The page number to remove
     * @returns {Page} The removed page
     */
    removePage(page) {
        return this.pages.splice(page - 1, 1)[0];
    }
}

export { Doc as default, Doc, Doc as Document, Page, Page as DocumentPage };