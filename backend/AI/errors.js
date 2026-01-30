/**
 * Define custom error classes in relation to various AI responses. 
 * 
 * @class AIError
 * @extends ReferenceError
 * @description This kind of error could be generally used to describe a failed AI response. 
 * @property {Array<object>|Error} context The conversation context or the error object itself
 * 
 * */
class AIError extends ReferenceError {
    conversation = [];

    constructor(message, context) {
        super(message);
        this.name = "AIError";

        if (Array.isArray(context)) {
            this.conversation = context;
        } else if (context instanceof Error) {
            this.message = `${(message && typeof message == `string`) ? message.trim() : ''} ${context.message}`;
            ([`stack`, `code`, `conversation`]).forEach((key) => {
                if (context.hasOwnProperty(key))
                    this[key] = context[key];
            });
        }
    }
}

/**
 * Response error 
 * Typically thrown when the AI returns an unexpected or invalid response.
 * 
 * @class AIResponseError
 * @extends AIError
 * @description This error can be thrown when the AI returns an unexpected or invalid response.
 */
AIError.Response = class AIResponseError extends AIError {
    /**
     * @constructor
     * @param {*} message - The error message.
     * @param {*} context - The conversation context or the error received. 
     */
    constructor(message, context) {
        super(message, context);
        this.name = "AIResponseError";
        this.message = (this.message) ? this.message : `The AI response was missing message or context. `; // The fallback message
    }
}

/**
 * Response failed error
 * This kind of error can be thrown when the server generates a non-error response that is still deemed to be unexpected and "unrepairable" by the caller's standards.
 *
 * @class AIError.Response.Invalid
 * @extends AIError.Response
 * @property {string} message - The error message
 */
AIError.Response.Invalid = class AI_Response_InvalidError extends AIError.Response {
    name = "AI_Response_InvalidError";

    /**
     * @constructor
     * @param {string} message - The custom error message
     * @param {Error|object} context - The context of the error
     */
    constructor(message, context) {
        super(message, context);
        this.message = (message)
            ? message
            : "The model has not failed, but it seems to have generated a critically invalid response.";
    };
};

/**
 * Safety error
 * This error is thrown when the AI detects a safety issue, such as harmful content or unsafe requests.
 * 
 * @class AISafetyError
 * @extends AIError
 * @param {object} response - the response object received
 * @description This error is thrown when the AI detects a safety issue, such as harmful content or unsafe requests.
 * It extends the base AIError class and provides additional context.
 */
AIError.Safety = class AISafetyError extends AIError {
    /**
     * @constructor
     * @param {*} message - The error message.
     * @param {*} context - The context, if applicable.
     */
    constructor(message, context) {
        super(message, context);
        this.name = "AISafetyError";
        this.message = (this.message) ? this.message : `The response was blocked by a safety filter.`;

        if (typeof context == `object` && !(context instanceof Error)) {
            this.response = response;
        }
    }
}

/**
 * Rate limit error 
 * One may throw this error when the AI service has reached its rate limit for requests.
 * 
 * @class AIRateLimitError
 * @extends AIError
 * @description This error can thrown when the AI service has reached its rate limit for requests. It extends the base AIError class and provides additional context.
 */
AIError.Limit = class AIRateLimitError extends AIError {
    /**
     * @constructor
     * @param {string} message - The error message.
     * @param {Array<object>|Error} context - The context, if applicable.
     */
    constructor(message, context) {
        super(message);
        this.name = "AIRateLimitError";
        this.message = (this.message) ? this.message : `The AI service has reached its rate limit for requests.`;
    }
}

/**
 * Refusal error
 * This error is thrown when the AI refuses to answer a question or perform an action.
 * 
 * @class AIRefusalError
 * @extends AIError
 * @description This error can be thrown when the AI refuses to answer a question or perform an action. It extends the base AIError class and provides additional context.
 */
AIError.Refusal = class AIRefusalError extends AIError {
    /** 
     * @constructor
     * @param {string} message - The error message, which can be set to the refusal reason.
     * @param {Array<object>|Error|object} conversation - The conversation context, if applicable.
     * @description This error is thrown when the AI refuses to answer a question or perform an action.
     * It extends the base AIError class.
     */
    constructor(message, conversation) {
        super(message, conversation);
        this.name = "AIRefusalError";
    }
}

/**
 * "Connection" error
 * This error is thrown when the AI has a server-side problem that prevents it from completing the request. 
 * 
 * @class AIError.Connection
 * @extends AIError
 * @description This error can be thrown when the AI refuses to answer a question or perform an action. It extends the base AIError class and provides additional context.
 */
AIError.Connection = class AI_Connection_Error extends AIError {
    /** 
     * @constructor
     * @param {string} message - The error message, which can be set to the refusal reason.
     * @param {Array<object>|Error|object} context - The error's context, if applicable.
     * @description This error is thrown when the AI refuses to answer a question or perform an action.
     * It extends the base AIError class.
     */
    constructor(message, context) {
        super(message, context);
        this.name = "AI_Server-side_Error";
    }
}

/** Reset error
 * This error can be thrown when the chat handler fails to reset the conversation or context. You wouldn't associate this to a model's response. 
 * 
 * @class AIResetError
 * @extends AIError
 * @description This error can be thrown when the chat handler fails to reset the conversation or context. It extends the base AIError class and provides additional context.
 */
AIError.Reset = class AIResetError extends AIError {
    /**
     * @constructor
     * @param {string} message - The error message.
     * @param {string} conversation - The conversation context, if applicable.
     */
    constructor(message, conversation) {
        super(message, conversation);
        this.name = "AIResetError";
    }
}

export default AIError;
