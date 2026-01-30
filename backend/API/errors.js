/**
 * Error classes for requests
 * 
 * @class RequestError
 * @extends Error
 * @description This class is used to handle errors that occur during API requests.
 */
class RequestError extends Error {
    /**
     * @constructor
     * @param {string} message - The error message.
     * @param {number} [statusCode=500] - The HTTP status code for the error, which is 500 by default.
     */
    constructor(message, statusCode = 500) {
        super(message);
        this.name = `RequestError`;
        this[`code`] = statusCode;
    }
}

/**
 * @description MissingParameter is a class that extends RequestError to handle errors related to missing parameters in API requests.
 * 
 * @extends RequestError
 * @class MissingParameter
 * 
 * @property {Array<string>} parameters - An array of parameter names that are missing. 
 */
RequestError[`Missing Parameter`] = class MissingParameter extends RequestError {
    name = `RequestError_MissingParameter`;
    parameters = [];

    /**
     * @constructor
     * @param {Array<string>} parameters - The names of the missing parameters.
     */
    constructor(parameters) {
        super(parameters, 400);
        this["parameters"] = parameters;
        this.message = `Missing required parameters: ${parameters.join(`, `)}`;
    }
}

/**
 * @description MissingParameter is a class that extends RequestError to handle errors related to invalid parameters in API requests.
 * 
 * @extends RequestError
 * @class InvalidParameter
 * @property {Array<string>} parameters - An array of parameter names that are invalid. 
 */
RequestError[`Invalid Parameter`] = class InvalidParameter extends RequestError[`Missing Parameter`] {
    name = `RequestError_InvalidParameter`;
    /**
     * @constructor
     * @param {Array<string>} parameters - The names of the invalid parameters.
     */
    constructor(parameters) {
        super(parameters, 400);
        this.message = `Invalid parameters: ${parameters.join(`, `)}`;
    }
};

/**
 * @description TooLarge is a class that extends RequestError to handle errors related to unusually large payloads in API requests.
 * 
 * @extends RequestError
 * @class TooLarge
 */
RequestError[`File Too Large`] = class TooLarge extends RequestError {
    name = `RequestError_TooLarge`;
    /**
     * @constructor
     * @param {string} message - The error message.
    */
    constructor(message) {
        super(message, 413);
        (!message) ? this.message = "The uploaded content exceeds the allowed size limit. Please reduce the file size and try again." : false;
    }
}

export { RequestError, RequestError as default };