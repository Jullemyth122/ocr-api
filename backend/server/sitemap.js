// Import NPM and native modules
import fs from "fs";
import path from "path";
import { dirname, join } from 'path';
import { fileURLToPath } from "url";

const __dirname = join(dirname(fileURLToPath(import.meta.url)), `..`, `..`,); // ES6 module syntax to replace __dirname. 

class SiteMapGenerator {
    directory = path.join(__dirname, 'public'); // Change if your static files are elsewhere

    /**
     * 
     * @param {string} directory The directory to walk through. Defaults to the public directory.
     */
    constructor(directory) {
        this.directory = (directory && typeof directory == `string`) ? path.join(__dirname, directory) : this.directory;
    };

    /**
     * Recursively walks through the directory and collects all file paths.
     * @param {string[]} [fileList=[]] An array to of initial file paths.
     * @param {object} [options={}] Additional options for the file collection.
     * @returns {string[]} An array of file paths relative to the public directory.
     */
    get_files(files = [], options = {}) {
        let fileList = files || [];
        let dir = options[`directory`] || this.directory;
        let blockRegex;

        if (options[`block`]) {
            if (options["block"] instanceof RegExp) {
                blockRegex = options["block"];
            } else if (typeof options["block"] == "string") {
                blockRegex = new RegExp(options["block"], "i");
            }
        };

        fs.readdirSync(dir).forEach(file => {
            const filePath = path.join(dir, file);
            if (fs.statSync(filePath).isDirectory()) {
                fileList = [...fileList, ...this.get_files([], Object.assign({}, options, { directory: filePath }))];
            } else {
                // Store relative path for use in service worker
                const relPath = '/' + path.relative(this.directory, filePath).replace(/\\/g, '/');
                if (blockRegex ? blockRegex.test(relPath) : false) {
                    // Skipping file as it matches the block regex
                } else {
                    // Store relative path for use in service worker
                    fileList.push(relPath);
                }
            }
        });

        return fileList;
    }

    /**
     * Returns the list of files in the directory.
     * @returns {string[]} An array of file paths relative to the directory.
     */
    get files() {
        return this.get_files();
    }
};

export default SiteMapGenerator;