/**
 * @file API routes for activity-related operations
 */

// Import external modules
import get from "get-value";
import fs from 'fs/promises';
import path from 'path';

// Import local modules
import Messaging from "./messaging.js";
import OCRManager from "../AI/OCR/manager.js";

import Document from '../../../models/Document.js';
// Instantiate the OCR manager
var instance = new OCRManager();

/**
 * Saves a single scan (data URL) to the frontend's public/img folder and returns the path.
 * @param {string} scan - The data URL of the scan.
 * @returns {Promise<string[]>} - Array with the saved image path or empty if invalid.
 */
async function saveScanToFile(scan) {
    if (!scan || typeof scan !== 'string') return [];
    const match = scan.match(/^data:(.+);base64,(.+)$/);
    if (!match) return [];
    const [, mime, base64] = match;
    let ext = mime.split('/')[1] || 'bin';
    if (mime === 'application/pdf') ext = 'pdf';
    const filename = `ocr_${Date.now()}_${Math.floor(Math.random() * 1000)}.${ext}`;

    // Use environment variable or default path
    //const publicDir = process.env.PUBLIC_IMG_DIR || path.join(__dirname, '../../../../../LalomaFinal/LalomaOCRAI/public/img');  // Go up enough levels from routes.js location    // For this standalone server, let's also save locally to public/img if the env var isn't set to absolute
    const publicDir = process.env.PUBLIC_IMG_DIR;

    // I will use a local path relative to this server root for now to ensure it works in this workspace.
    
    // const dir = path.resolve('public/img');

    try {
        // Ensure directory exists
        await fs.mkdir(publicDir, { recursive: true });
        const filePath = path.join(publicDir, filename);
        await fs.writeFile(filePath, Buffer.from(base64, 'base64'));
        return [`/img/${filename}`];
    } catch (error) {
        console.error("Failed to save scan file:", error);
        return [];
    }
}

function fixMalformed(str) {
    str = str.trim();
    str = str.replace(/'/g, '"');
    if (str.includes('data')) {
        str = str.replace(/\[\"/g, '{ "');  // Fix ['key' to { "key"
        str = str.replace(/\"\]/g, '" }');  // Fix 'val'] to 'val" }
    }
    return str;
}

/**
 * API_Routes is an object that defines the API endpoints for managing sessions.
 * It contains methods for handling GET requests to retrieve session information.
 *
 * @typedef {object} API_Routes
 */
const API_Routes = {
    "generate.all": {
        put: {
            data: ["scan"],
            /**
             * Creates a page.
             * @async
             * @param {object} request the request body
             * @param {object} response the response body
             * @returns {boolean} true if and only if the task was handled successfully
             */
            callback: async (request, response) => {
                response =
                    response instanceof Messaging ? response : new Messaging(response);

                return await instance.process(request, response);
            },
        },
    },
    "generate.texts": {
        put: {
            data: ["scan"],
            /**
             * Creates a page.
             * @async
             * @param {object} request the request body
             * @param {object} response the response body
             * @returns {boolean} true if and only if the task was handled successfully
             */
            callback: async (request, response) => {
                response =
                    response instanceof Messaging ? response : new Messaging(response);

                return await instance.process(request, response, "extraction");
            },
        },
    },
};

// --- updated documents routes ---
API_Routes["documents"] = {
    get: { // List all or one
        callback: async (req, res) => {
            res = res instanceof Messaging ? res : new Messaging(res);
            try {
                if (req.params.id) {
                    const doc = await Document.findById(req.params.id);
                    res.send(doc || { error: 'Document not found' });
                } else {
                    // use findAll() (your model uses findAll, not find)
                    const docs = await Document.findAll();
                    res.send(docs);
                }
            } catch (error) {
                res.sendException(error);
            }
        },
    },

    post: {
        data: ["scan"],
        callback: async (req, res) => {

            //console.log('post scan received');

            res = res instanceof Messaging ? res : new Messaging(res);

            let scans = req.body.scan || [];
            if (!Array.isArray(scans)) scans = [scans];

            const book_type = req.body.book_type || 'unknown';
            const book_version = req.body.book_version || 'unknown';
            const options = req.body.options || {};

            try {
                // Step 1: Save all images and create one DB document per scan IMMEDIATELY
                const createPromises = scans.map(async (scan, index) => {
                    const imagePaths = await saveScanToFile(scan); // one path per file
                    if (imagePaths.length === 0) {
                        throw new Error(`Failed to save scan ${index + 1}`);
                    }

                    return await Document.create({
                        title: 'Processing...',
                        structured_data: { raw: 'Processing...' },
                        book_type,
                        book_version,
                        image_paths: imagePaths,  // single path or array with 1 item
                        status: 'processing'
                    });
                });

                const createdDocs = await Promise.all(createPromises);

                // Step 2: Respond immediately with all created documents
                res.send({ success: true, documents: createdDocs });

                // Step 3: Run OCR in background for EACH document independently
                createdDocs.forEach((doc, index) => {
                    (async () => {
                        try {
                            console.log(`Starting background OCR for document ${doc.id} (scan ${index + 1})`);

                            const extraction = await instance.processor.extract(scans[index], options);

                            let processed = typeof extraction === 'string' ? fixMalformed(extraction) : extraction;

                            // Extract page number for title
                            let title = 'Untitled';
                            if (processed?.raw) {
                                const match = processed.raw.match(/"PAGE":\s*(\d+)/);
                                if (match) {
                                    title = `Page ${String(parseInt(match[1], 10)).padStart(3, '0')}`;
                                }
                            }

                            await Document.updateById(doc.id, {
                                structured_data: processed || {},
                                title,
                                status: 'completed'
                            });

                            console.log(`OCR completed for document ${doc.id}`);
                        } catch (err) {
                            console.error(`OCR failed for document ${doc.id}:`, err);
                            await Document.updateById(doc.id, {
                                structured_data: { error: 'OCR processing failed' },
                                status: 'failed'
                            });
                        }
                    })(); // fire and forget
                });

            } catch (error) {
                console.error("Document creation failed:", error);
                res.sendException(error);
            }
        }
    },

    put: { // Update
        data: ["id"],
        callback: async (req, res) => {
            res = res instanceof Messaging ? res : new Messaging(res);
            try {
                const id = req.body.id || req.params.id;
                const updates = req.body;
                // use updateById instead of findByIdAndUpdate
                const doc = await Document.updateById(id, updates);
                res.send(doc || { error: 'Document not found' });
            } catch (error) {
                res.sendException(error);
            }
        },
    },

    delete: { // Delete
        data: ["id"],
        callback: async (req, res) => {
            res = res instanceof Messaging ? res : new Messaging(res);
            try {
                const id = req.body.id || req.params.id;
                // use deleteById instead of findByIdAndDelete
                const deleted = await Document.deleteById(id);
                res.send({ success: !!deleted });
            } catch (error) {
                res.sendException(error);
            }
        },
    },
};


export { API_Routes as default, API_Routes };
