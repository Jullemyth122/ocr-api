// Import NPM modules
import { dataUriToBuffer } from 'data-uri-to-buffer';
import sharp from 'sharp';

// Import local modules
import DataURIs from "../../utils/DataURIs.js";

/**
 * Utility tools for using files in the OpenAI-compatible chatbot
 * @class ChatBotFiles
 */
class ChatBotFiles {
	/**
	 * Create file parts for the large language model. 
	 * @static
	 * @async
	 * @function createFileParts
	 * @param {Array<string>} contents - The contents to include
	 */
	static async createFileParts(contents) {
		if (!Array.isArray(contents)) {
			contents = [contents];
		}

		DataURIs.test(contents);

		let files = [];

		for (let index = 0; index < contents.length; index++) {
			let image_data = contents[index];
			let file_type = await DataURIs.get_fileType(image_data);

			// Google GenAI SDK expects { inlineData: { data: "base64...", mimeType: "..." } }
			if (typeof image_data === "string" && image_data.startsWith("data:")) {
				const [header, base64] = image_data.split(",");
				const mimeType = header.match(/:(.*?);/)?.[1] || file_type?.mime || "image/jpeg";

				files.push({
					inlineData: {
						data: base64,
						mimeType: mimeType
					}
				});
			} else {
				// Fallback or error handling if needed, but assuming data URIs for now
				console.warn("ChatBotFiles: Non-data URI content encountered, skipping or handling as text if applicable.");
			}
		}

		return files;
	}

	/**
	 * Convert provided files into their supported alternatives. 
	 * @static
	 * @async
	 * @param {Array<string>|string} files - The contents to convert
	 * 
	 * @param {object} options - The options
	 * @param {object} options.image - The image options
	 * @param {string} [options.image.output='png'] - The desired output format for unsupported images. Can be 'jpeg', 'png', or 'webp'.
	 */
	static async convertToCommon(files, options = {}) {
		// Force convert to object
		options = Object.assign({}, options);

		let contents = (Array.isArray(files)) ? files : [files];
		DataURIs.test(contents);

		let converted_contents = [];

		/**
		 * 
		 * @param {string} image_original_uri - The original image's data URI
		 * @param {Object} [options] - The options for image conversion
		 * @param {string} [options.output='png'] - The output file format
		 */
		async function convertToCommon_Image(image_original_uri, options = {}) {
			const outputFormat = options?.output?.toLowerCase() || 'png';
			let fileType_original = await DataURIs.get_fileType(image_original_uri);
			let image_converted_URI;

			if (([`image/jpeg`, `image/png`, `image/webp`]).includes(fileType_original?.mime)) {
				// No need to convert because of being supported
				image_converted_URI = image_original_uri;
			} else {
				// Convert the image
				console.log(`Unsupported image type ${fileType_original?.mime}. Converting to ${outputFormat}...`);
				const image_original = dataUriToBuffer(image_original_uri).buffer;
				const convertedBuffer = await ((sharp(image_original))[outputFormat]().toBuffer());

				image_converted_URI = `data:image/${outputFormat};base64,${convertedBuffer.toString('base64')}`;
			}
			return image_converted_URI;
		}

		for (let contents_index = 0; contents_index < contents.length; contents_index++) {
			let content = contents[contents_index];

			const fileType = await DataURIs.get_fileType(content);
			if (fileType?.mime?.startsWith('image/')) {
				converted_contents.push(await convertToCommon_Image(content, options?.image || {}));
			} else {
				converted_contents.push(content);
			}
		}

		return (((typeof files).includes(`string`))) ? converted_contents[0] : converted_contents;
	}

}

export { ChatBotFiles as default, ChatBotFiles }