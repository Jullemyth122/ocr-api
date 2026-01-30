/**
 * The page class is a representation of a page of a document and its details. 	
 * 
 * @class Page
 * 
 * @property {string} text - The extracted text, with HTML formatting, of the page
 * @property {string} description - The description of the page
 * @property {Array<string>} keywords - The keywords of the page
 * @property {string} image - A preview of the page, with the image being stored as base64
 */
class Page {
    text;
    keywords = [];
    description;
    image;

    /**
     * @constructor
     * @param {object} details - Initial details about the page. 
     */
    constructor(details) {
        details = Object.assign({}, details); // Force convert to an object

        // Add only the relevant details to the object
        (Object.keys(details).length)
            ? (Object.entries(details).forEach(([key, value]) => {
                if (this.hasOwnProperty(key)) {
                    this[key] = value;
                }
            }))
            : false;
    }
}

export { Page as default, Page };