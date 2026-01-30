// prompts.js
import fs from "fs";
import path from "path";
import get from "get-value";
import { fileURLToPath } from "url";

/**
 * The prompts class - as the name suggests - contains functions to use large language model prompts.
 * @class Prompts
 */
class Prompts {
    /**
     * Get a prompt, substituting placeholders if any. 
     * @static
     * @param {string} prompt - The prompt name, as defined by the file name
     * @param {object} values - The contents to fill in placeholders.
     * @returns {string} The prompt
     */
    static read(prompt, values = {}) {
        values = Object.assign({}, values);

        const prompts = Prompts.read_all();
        let selected = get(prompts, prompt, { default: null });

        if ((selected) && Object.keys(values).length) {
            Object.entries(values).forEach(([key, value]) => {
                // Replace all "${key}" with the value itself.  
                selected = selected.replaceAll(`\${${key}}`, value);
            })
        }

        return selected;
    }

    /**
     * Get all prompts.
     * @static
     * @param {Array<string>|string} folder - The folder
     * @returns {object} All of the available prompts
     */
    static read_all(folder) {
        let prompts = {};

        let directoryPath = path.join(
            path.dirname(fileURLToPath(import.meta.url)),
            `..`,
            `prompts`,
        );

        // Convert folder into a directory if possible
        if (folder) {
            switch (typeof folder) {
                case "string":
                    directoryPath = path.join(directoryPath, folder);
                    break;
                case "object":
                    if (Array.isArray(folder)) {
                        directoryPath = path.join(directoryPath, ...folder);
                    }
                    break;
                default:
                    throw new TypeError(`Invalid folder type: ${typeof folder}`);
            }
        }

        try {
            const files = fs.readdirSync(directoryPath);

            files.forEach((file) => {
                const filePath = path.join(directoryPath, file);
                fs.statSync(filePath).isDirectory()
                    ? (() => {
                        prompts[file] = Prompts.read_all(file);
                    })()
                    : (() => {
                        switch (path.extname(file).toLowerCase()) {
                            case ".txt":
                            case ".md":
                                const fileContent = fs.readFileSync(filePath, "utf8");
                                const fileNameWithoutExtension = path.basename(
                                    file,
                                    path.extname(file),
                                );
                                prompts[fileNameWithoutExtension] = fileContent;
                                break;
                        }
                    })();
            });
        } catch (error) {
            error.message = `Couldn't read prompts from directory. \n${error.message}`;
            throw error;
        }

        return prompts;
    }
}

export { Prompts as default, Prompts };