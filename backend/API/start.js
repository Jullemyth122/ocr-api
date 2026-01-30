/**
 * @file Starts the API server.
 * @description This script initializes the API server using the WebServer class and sets up the necessary routes for handling API requests.
 */

// Import NPM and native modules
import fs from "fs";
import path from "path";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import get from "get-value";

// Import local modules
import Messaging from "./messaging.js";
import RequestError from "./errors.js";
import API_Routes from "./routes.js";

const __dirname = join(
    dirname(fileURLToPath(import.meta.url)),
    `..`,
    `..`,
    `..`,
); // ES6 module syntax to replace __dirname. The `..` is to go back two directories to get to the root of the project.

/**
 * @function Response_DataCheck
 * @description Check if the request contains the necessary data.
 * @param {object} request - The request object containing the data to check.
 * @param {array} data_required - An array of required data keys to check in the response.
 * @returns {object} Returns the required data if all checks pass.
 * @throws {RequestError} Throws an error if the required data is missing.
 * @example
 * // Example usage
 * try {
 *     Response_DataCheck(request, ['ID', 'name']);
 * } catch (error) {
 *     console.error(error.message);
 * }
 */
function Response_DataCheck(request, data_required) {
    // Convert the data_required to an array if it is not already one.
    switch (typeof data_required) {
        case `undefined`:
            data_required = [];
            break;
        case `object`:
            // If the data is null, convert it to an empty array.
            if (data_required == null) {
                data_required = [];
            } else if (
                !Array.isArray(data_required)
                    ? Object.keys(data_required).length
                    : false
            ) {
                // If the data is an object, convert it to an array of keys.
                data_required = Object.keys(data_required);
            }
            break;
        case `number`:
            // Convert the number to a string and split it into an array.
            data_required = String(data_required);
        case `string`:
            data_required = data_required.trim().split(`,`).trim();
            break;
    }

    // If there are no required data keys, return the request body or query, whichever has data.
    if (data_required ? data_required.length <= 0 : false) {
        return request.body || request.query || {};
    }

    // Check if the request body or query contains the required data.
    let missing = [];
    let required = {};
    data_required.forEach((key) => {
        if (
            (request.body
                ? Object.keys(request.body).length && request.body.hasOwnProperty(key)
                : false) ||
            (request.query
                ? Object.keys(request.query).length && request.query.hasOwnProperty(key)
                : false)
        ) {
            required[key] =
                ((
                    request.body
                        ? Object.keys(request.body).length &&
                        request.body.hasOwnProperty(key)
                        : false
                )
                    ? request.body[key]
                    : null) ||
                ((
                    request.query
                        ? Object.keys(request.query).length &&
                        request.query.hasOwnProperty(key)
                        : false
                )
                    ? request.query[key]
                    : null);
        } else {
            missing.push(key);
        }
    });

    // If any required data is missing, throw an error.
    if (missing.length > 0) {
        throw new RequestError[`Missing Parameter`](missing);
    }

    return required;
}

/**
 * StartAPI is a class that handles the conversational feature API of the website.
 *
 * @class StartAPI
 * @property {object} paths - An object containing the API paths for connecting and disconnecting from the chatbot.
 */
class StartAPI {
    /**
     * @typedef {object} Paths
     * @property {string} assets - The path to the static assets directory.
     */
    paths = JSON.parse(
        fs.readFileSync(
            path.join(path.dirname(fileURLToPath(import.meta.url)), `routes.JSON`),
            "utf8",
        ),
    );

    /**
     * @constructor
     * @description Initializes the API server and sets up the routes.
     * @param {object} app - The web server instance.
     */
    constructor(app) {
        this.app = app;

        Object.entries(API_Routes).forEach(([route_name, methods]) => {
            let routes = get(this.paths.paths, route_name, null);
            routes && Array.isArray(routes)
                ? routes.forEach((route) => {
                    route
                        ? Object.entries(methods).forEach(
                            ([method, response_procedure]) => {
                                this.app[method](
                                    [this.paths[`root`], route, `.PHP`].join(``),
                                    (req, res) => {
                                        // Initiate the messaging session.
                                        let instance = new Messaging(res);
                                        console.log(
                                            `\x1b[38;2;0;255;0m${req.ip}\x1b[0m requested \x1b[1m${req.originalUrl}\x1b[0m at ${new Date().toISOString()} via ${method}.`,
                                        );

                                        // Check if the data passed is valid.
                                        try {
                                            // If so, add it to the request object.
                                            req[`requiredDetails`] = Response_DataCheck(
                                                req,
                                                response_procedure[`data`],
                                            );
                                        } catch (error) {
                                            instance.sendException(error);
                                        }

                                        response_procedure["callback"](req, res)
                                            .then((result) => {
                                                return result;
                                            })
                                            .catch((error) => {
                                                instance.sendException(error);
                                            });
                                    },
                                );
                                console.log(
                                    `\x1b[32mRegistered the \x1b[1m${method} method\x1b[0m\x1b[1m\x1b[32m of \x1b[0m\x1b[1m${route_name}\x1b[0m\x1b[32m at \x1b[3m${[this.paths[`root`], route, `.PHP`].join(``)}\x1b[0m.`,
                                );
                            },
                        )
                        : false;
                })
                : false;
        });

        app.use((err, req, res, next) => {
            let messaging_instance = new Messaging(res);
            switch (err.status) {
                case 413:
                    messaging_instance.sendException(
                        new RequestError[`File Too Large`](),
                    );
                    return true;
            }

            // Other errors can be handled here
            next(err);
        });
    }
}

export { StartAPI as default, StartAPI };