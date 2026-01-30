/**
 * @class
 * @description The messaging class sends messages to the client.
 * 
 * @property {object} #response - The response instance used to send messages.
 */
class Messaging {
    /**
     * @type {object}
     * @description The response instance used to send messages. Typically, this would be the Express response object.
     */
    instance;

    /**
     * @constructor
     * @description Create a new messaging channel. 
     * @param {object} app - The response instance.
     */
    constructor(app) {
        this.instance = app;
    };

    /**
     * Set headers for the response.
     * @param {object} HEADERS - The headers to set.
     * @description This method sets the headers for the response instance.
     * @returns {boolean} - Returns true if the headers were set successfully, otherwise false.
     */
    set headers(HEADERS) {
        return (this.instance && this.instance.setHeaders) ? this.instance.setHeaders(HEADERS) : false;
    };

    /**
     * Get the headers of the response.
     * @returns {object} - The headers of the response instance.
     * @description This method retrieves the headers from the response instance.
     */
    get headers() {
        return (this.instance && this.instance.getHeaders) ? this.instance.getHeaders() : {};
    }

    /**
     * Send a message to the client. Alias of this.instance.send(). 
     * 
     * @param {string|object} MESSAGE - The message to send. 
     * @param {...any} options - Additional options to pass to the send method.
     * @example
     * // Example usage:
     * const messaging = new Messaging(response);
     * messaging.send({ text: "Hello, world!" });
     */
    send(message, ...options) {
        return (this.instance.send(message, ...options));
    }
    /**
     * Send a message via streaming. 
     * @param {string} MESSAGE - The message to send. If the message is an object, it will be converted to a JSON string.
     * @description This method sends a message to the client via streaming. 
     * @returns {boolean} - Returns true if the message was sent successfully, otherwise false.
     * @example
     * // Example usage:
     * const messaging = new Messaging(response);
     * messaging.stream({ text: "Hello, world!" });
     */
    stream(MESSAGE) {
        let body = (Array.isArray(MESSAGE) || typeof MESSAGE == `object`) ? JSON.stringify(MESSAGE) : MESSAGE;

        return (body ? (this.instance ? this.instance.write : false) : false)
            ? (() => {
                // Indicate that the response is being sent in chunks. 
                this.instance.setHeader(`Transfer-Encoding`, `chunked`);
                let state = this.instance.write(body + `\n`);

                // Flush the response to ensure the message is sent immediately
                (this.instance.flush) ? this.instance.flush() : null;

                return (state);
            })()
            : false;
    };

    /**
     * Return an error message and immediately terminate the messaging channel.
     * @param {object} ERROR - The error object
     * @returns {object} - The error message object
     */
    sendException(ERROR) {
        let MESSAGE = { "error": {} };
        let ERR_CODE = 400;

        // Extract the error properties and assign them to the message object
        [`name`, `message`, `stack`, `code`, `parameters`, `response`].forEach((key) => {
            (ERROR[key]) ? MESSAGE[`error`][key] = ERROR[key] : null;
        })

        console.error(`\x1b[1m${ERROR.name}:\x1b[0m ${ERROR.message}${(ERROR) ? `\n\t\x1b[3m>\t${(JSON.stringify(Object.assign({}, ERROR, { "stack": ERROR.stack }), null, 2)).split("\n").join("\n\t>\t")}\x1b[0m` : ``}`);

        if (ERROR[`status code`]) {
            ERR_CODE = ERROR[`status code`];
        };

        // If already on streaming mode as defined within the headers, send the error message as a stream.
        if ((this.instance ? this.instance.getHeaders : false) ? this.instance.getHeaders()[`Transfer-Encoding`] == `chunked` : false) {
            this.stream(MESSAGE);
            this.bye();
        } else {
            try {
                this.instance.status(ERR_CODE).send(MESSAGE);
            } catch (err) {
                if (err.message.includes(`Invalid status code`)) {
                    console.warn(`\x1b[1mInvalid status code:\x1b[0m ${ERR_CODE}. Defaulting to 400.`);
                    this.instance.status(400).send(MESSAGE);
                }
            }
        }

        return MESSAGE;
    }

    /**
     * Terminate the messaging channel. (You should use this before you try to delete the instance.)
     * @returns {boolean} - Returns true if the instance was terminated successfully, otherwise false.
     */
    bye() {
        if (this.instance && this.instance.end) {
            this.instance.end();

            // Since the instance is terminated, we can clear it. 
            delete this.instance;

            return true;
        } else {
            console.warn(`Messaging instance does not have an end method. Did you destroy the instance?`);
            return false;
        }
    }
}

export default Messaging;