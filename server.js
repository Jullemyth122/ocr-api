/* ocr/server.js */
import WebServer from './scripts/backend/server/WebServer.js';
import StartAPI from './scripts/backend/API/start.js';

const server = new WebServer({
    callback: (app) => new StartAPI(app),
    port: process.env.PORT || 3000,

    // === ADD THIS ===
    bodyParser: {
        limit: '50mb'
    },
    // ================

    JSON: {
        origin: 'http://172.16.8.64:3005',
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
        optionsSuccessStatus: 200,
    }
});

export default server;