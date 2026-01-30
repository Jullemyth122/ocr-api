import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import bodyParser from "body-parser";
import get from 'get-value';

dotenv.config();
const app = express();

/**
 * WebServer is a class that initializes a web server using Express.js. It sets up basic configurations such as port, CORS, and body parsing. It also allows for a callback function to be executed before the server starts listening.
 * 
 * @class WebServer
 * @property {number} port - The port on which the server will listen. Defaults to 80 or the value from the environment variable PORT.
 * @property {express.Application} app - The Express application instance.
 * @property {function} activity - A callback function that can be executed before the server starts listening.
 * 
 * @example
 * const server = new WebServer((app) => {
 *     app.get('/', (req, res) => res.send('Hello World!'));
 * });
 * server.app; // Access the Express application instance
 * server.port; // Access the port number
 * 
 * @see https://expressjs.com/ for more information on Express.js
 * @see https://www.npmjs.com/package/cors for more information on CORS middleware
 * @see https://www.npmjs.com/package/body-parser for more information on body parsing middleware
 */
class WebServer {
    /**
     * @typedef {number} port
     * @description The port on which the server will listen. Defaults to 80 or the value from the environment variable PORT.
     * @default 80
     */
    port = process.env.PORT || 80;

    /**
     * @typedef {object} paths
     * @description Paths that may be used by the server to, for example, receive uploaded files. 
     */
    paths = {};

    /**
     * Initiate the web server. 
     * @constructor
     * @param {object} options - The options for the web server.
     * @param {function} options.callback - The callback run before activating the server
     * @param {port} options.port - The port on which the server will listen. Defaults to 80 or the value from the environment variable PORT.
    */
    constructor(options) {
        options = Object.assign({}, options); // Provide default options

        ([`name`, `callback`, `port`, `paths`]).forEach((key) => {
            if (options[key] != null && options[key] !== undefined) {
                this[key] = options[key];
                delete options[key];
            };
        });
        this.options = options; // Set it to the options.

        this.app = express();
        this.app.use(cors(Object.assign({}, { optionsSuccessStatus: 200 }, get(options, `JSON`, null)))); // some legacy browsers choke on 204
        this.app.use(bodyParser.json(Object.assign({}, get(options, `bodyParser`, null))));
        this.app.use(bodyParser.urlencoded(Object.assign({}, { "extended": true }, get(options, `bodyParser`, null))));

        (this.callback) ? this[`activity`] = this.callback(this.app) : null;

        this.listener = this.app.listen(this.port, () => {
            console.log(`\x1b[32m${(this.name) ? `\x1b[3m${this.name.slice(0, 1).toUpperCase()}${(this.name.length > 1 ? this.name.slice(1).toLowerCase() : '')}\x1b[23m is active` : `Active`} on port \x1b[1m${this.listener.address().port}.\x1b[0m`);
        });
    };
}

export default WebServer;
