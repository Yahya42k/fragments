// Use crypto.randomUUID() to create unique IDs, see:
// https://nodejs.org/api/crypto.html#cryptorandomuuidoptions
const { randomUUID } = require('crypto');
// Use https://www.npmjs.com/package/content-type to create/parse Content-Type headers
const contentType = require('content-type');

const MarkdownIt = require('markdown-it');
const md = new MarkdownIt();
const sharp = require('sharp');
const yaml = require('js-yaml');

// Functions for working with fragment metadata/data using our DB
const {
  readFragment,
  writeFragment,
  readFragmentData,
  writeFragmentData,
  listFragments,
  deleteFragment,
} = require('./model/data');

class Fragment {
  constructor({ id, ownerId, created, updated, type, size = 0 }) {
    if (!ownerId) {
      throw new Error('ownerId is required');
    }
    if (!type) {
      throw new Error('type is required');
    }
    this.id = id || randomUUID();
    this.ownerId = ownerId;
    this.created = created || new Date().toISOString();
    this.updated = updated || this.created;
    this.type = type;
    this.size = size;
  }

  /**
   * Get all fragments (id or full) for the given user
   * @param {string} ownerId user's hashed email
   * @param {boolean} expand whether to expand ids to full fragments
   * @returns Promise<Array<Fragment>>
   */
  static async byUser(ownerId, expand = false) {
    const items = await listFragments(ownerId, expand);
    if (!items) return [];

    if (expand) {
      // For MemoryDB: items are JSON strings
      // For DynamoDB: items are plain JS objects
      return items.map((item) => {
        const obj = typeof item === 'string' ? JSON.parse(item) : item;
        return new Fragment(obj);
      });
    }

    // Not expanded: both MemoryDB and DynamoDB return an array of IDs (strings)
    return items;
  }

  /**
   * Gets a fragment for the user by the given id.
   * @param {string} ownerId user's hashed email
   * @param {string} id fragment's id
   * @returns Promise<Fragment>
   */
  static async byId(ownerId, id) {
    // TODO
    // TIP: make sure you properly re-create a full Fragment instance after getting from db.
    const obj = await readFragment(ownerId, id);
    if (!obj) {
      return null; // or throw 404
    }
    const frag = new Fragment(obj);
    return frag;
  }

  /**
   * Delete the user's fragment data and metadata for the given id
   * @param {string} ownerId user's hashed email
   * @param {string} id fragment's id
   * @returns Promise<void>
   */
  static delete(ownerId, id) {
    return deleteFragment(ownerId, id);
  }

  /**
   * Saves the current fragment (metadata) to the database
   * @returns Promise<void>
   */
  async save() {
    // Update updated timestamp
    this.updated = new Date().toISOString();
    // Persist metadata
    await writeFragment({
      id: this.id,
      ownerId: this.ownerId,
      created: this.created,
      updated: this.updated,
      type: this.type,
      size: this.size,
    });
  }

  /**
   * Gets the fragment's data from the database
   * @returns Promise<Buffer>
   */
  async getData() {
    const data = await readFragmentData(this.ownerId, this.id);
    return data;
  }

  /**
   * Set's the fragment's data in the database
   * @param {Buffer} data
   * @returns Promise<void>
   */
  async setData(buffer) {
    // TODO
    // TIP: make sure you update the metadata whenever you change the data, so they match
    if (!Buffer.isBuffer(buffer)) {
      throw new Error('Data must be a Buffer');
    }
    // Write raw data first
    await writeFragmentData(this.ownerId, this.id, buffer);
    // Update metadata size and updated timestamp
    this.size = buffer.length;
    this.updated = new Date().toISOString();
    await writeFragment({
      id: this.id,
      ownerId: this.ownerId,
      created: this.created,
      updated: this.updated,
      type: this.type,
      size: this.size,
    });
  }

  /**
   * Returns the mime type (e.g., without encoding) for the fragment's type:
   * "text/html; charset=utf-8" -> "text/html"
   * @returns {string} fragment's mime type (without encoding)
   */
  get mimeType() {
    const { type } = contentType.parse(this.type);
    return type;
  }

  /**
   * Returns true if this fragment is a text/* mime type
   * @returns {boolean} true if fragment's type is text/*
   */
  get isText() {
    const mt = this.mimeType;
    return mt.startsWith('text/') || mt === 'application/json' || mt === 'application/yaml';
  }

  /**
   * Returns the formats into which this fragment type can be converted
   * @returns {Array<string>} list of supported mime types
   */
  get formats() {
    switch (this.mimeType) {
      case 'text/plain':
        return ['text/plain'];
      case 'text/markdown':
        return ['text/markdown', 'text/html', 'text/plain'];
      case 'text/html':
        return ['text/html', 'text/plain'];
      case 'text/csv':
        return ['text/csv', 'text/plain', 'application/json'];
      case 'application/json':
        return ['application/json', 'application/yaml', 'text/plain'];
      case 'application/yaml':
        return ['application/yaml', 'text/plain'];

      // Images
      case 'image/png':
      case 'image/jpeg':
      case 'image/webp':
      case 'image/avif':
      case 'image/gif':
        return ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif'];

      default:
        return [this.mimeType];
    }
  }

  /**
   * Control how this Fragment is serialized in API responses.
   * This helps keep output consistent for tests.
   */
  toJSON() {
    return {
      id: this.id,
      ownerId: this.ownerId,
      created: this.created,
      updated: this.updated,
      type: this.type,
      size: this.size,
      formats: this.formats,
    };
  }

  /**
   * Convert fragment data to a requested format if supported
   * @param {string} ext file extension like ".html" or ".txt"
   * @returns {Promise<{type: string, data: Buffer}>}
   */
  async convert(ext) {
    const data = await this.getData();
    const originalType = this.mimeType;

    // If no extension provided, just return original
    if (!ext) {
      return { type: originalType, data };
    }

    // Normalize extension
    const normalizedExt = ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`;

    // Helper: extension -> mime type
    const extToMime = (e) => {
      switch (e) {
        case '.txt':
          return 'text/plain';
        case '.md':
          return 'text/markdown';
        case '.html':
          return 'text/html';
        case '.csv':
          return 'text/csv';
        case '.json':
          return 'application/json';
        case '.yaml':
        case '.yml':
          return 'application/yaml';
        case '.png':
          return 'image/png';
        case '.jpg':
        case '.jpeg':
          return 'image/jpeg';
        case '.webp':
          return 'image/webp';
        case '.gif':
          return 'image/gif';
        case '.avif':
          return 'image/avif';
        default:
          return null;
      }
    };

    const targetMime = extToMime(normalizedExt);
    if (!targetMime) {
      throw new Error(`Unsupported extension: ${normalizedExt}`);
    }

    // ---------- TEXT + STRUCTURED CONVERSIONS ----------

    // text/plain
    if (originalType === 'text/plain') {
      if (normalizedExt !== '.txt') {
        throw new Error(`Unsupported conversion from ${originalType} to ${normalizedExt}`);
      }
      return { type: 'text/plain', data };
    }

    // text/markdown
    if (originalType === 'text/markdown') {
      const text = data.toString();

      if (normalizedExt === '.md') {
        return { type: 'text/markdown', data };
      }

      if (normalizedExt === '.html') {
        const html = md.render(text);
        return { type: 'text/html', data: Buffer.from(html, 'utf-8') };
      }

      if (normalizedExt === '.txt') {
        return { type: 'text/plain', data: Buffer.from(text, 'utf-8') };
      }

      throw new Error(`Unsupported conversion from ${originalType} to ${normalizedExt}`);
    }

    // text/html
    if (originalType === 'text/html') {
      const text = data.toString();

      if (normalizedExt === '.html') {
        return { type: 'text/html', data };
      }

      if (normalizedExt === '.txt') {
        // Minimal HTML -> text (simple strip tags)
        const stripped = text.replace(/<[^>]*>/g, '');
        return { type: 'text/plain', data: Buffer.from(stripped, 'utf-8') };
      }

      throw new Error(`Unsupported conversion from ${originalType} to ${normalizedExt}`);
    }

    // text/csv
    if (originalType === 'text/csv') {
      const text = data.toString();

      if (normalizedExt === '.csv') {
        return { type: 'text/csv', data };
      }

      if (normalizedExt === '.txt') {
        return { type: 'text/plain', data: Buffer.from(text, 'utf-8') };
      }

      if (normalizedExt === '.json') {
        // Minimal CSV -> JSON conversion (header-based, simple comma split)
        const lines = text.trim().split(/\r?\n/);
        if (lines.length === 0) {
          return { type: 'application/json', data: Buffer.from('[]', 'utf-8') };
        }

        const headers = lines[0].split(',').map((h) => h.trim());
        const rows = lines.slice(1);

        const objects = rows
          .filter((l) => l.trim().length > 0)
          .map((row) => {
            const values = row.split(',').map((v) => v.trim());
            const obj = {};
            headers.forEach((h, i) => {
              obj[h] = values[i] ?? '';
            });
            return obj;
          });

        return {
          type: 'application/json',
          data: Buffer.from(JSON.stringify(objects), 'utf-8'),
        };
      }

      throw new Error(`Unsupported conversion from ${originalType} to ${normalizedExt}`);
    }

    // application/json
    if (originalType === 'application/json') {
      const text = data.toString();
      let obj;

      try {
        obj = JSON.parse(text);
      } catch {
        throw new Error('Invalid JSON data');
      }

      if (normalizedExt === '.json') {
        return { type: 'application/json', data };
      }

      if (normalizedExt === '.txt') {
        return { type: 'text/plain', data: Buffer.from(text, 'utf-8') };
      }

      if (normalizedExt === '.yaml' || normalizedExt === '.yml') {
        const y = yaml.dump(obj);
        return { type: 'application/yaml', data: Buffer.from(y, 'utf-8') };
      }

      throw new Error(`Unsupported conversion from ${originalType} to ${normalizedExt}`);
    }

    // application/yaml
    if (originalType === 'application/yaml') {
      const text = data.toString();
      let obj;

      try {
        obj = yaml.load(text);
      } catch {
        throw new Error('Invalid YAML data');
      }

      if (normalizedExt === '.yaml' || normalizedExt === '.yml') {
        return { type: 'application/yaml', data };
      }

      if (normalizedExt === '.txt') {
        return { type: 'text/plain', data: Buffer.from(text, 'utf-8') };
      }

      if (normalizedExt === '.json') {
        // NOTE: Spec doesn't list YAML -> JSON explicitly,
        // but your GET table doesn't include it.
        // To stay strict, we won't allow it.
        throw new Error(`Unsupported conversion from ${originalType} to ${normalizedExt}`);
      }

      throw new Error(`Unsupported conversion from ${originalType} to ${normalizedExt}`);
    }

    // ---------- IMAGE CONVERSIONS (sharp) ----------

    const isImage = originalType.startsWith('image/');
    if (isImage) {
      const allowedImageExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']);

      if (!allowedImageExts.has(normalizedExt)) {
        throw new Error(`Unsupported conversion from ${originalType} to ${normalizedExt}`);
      }

      // If someone asks for original format via extension, just return original
      if (targetMime === originalType) {
        return { type: originalType, data };
      }

      // Convert using sharp
      let pipeline = sharp(data);

      switch (normalizedExt) {
        case '.png':
          pipeline = pipeline.png();
          break;
        case '.jpg':
        case '.jpeg':
          pipeline = pipeline.jpeg();
          break;
        case '.webp':
          pipeline = pipeline.webp();
          break;
        case '.gif':
          // sharp has limited GIF output support in some environments.
          // We'll attempt it; if unsupported in your runtime, it will throw.
          pipeline = pipeline.gif();
          break;
        case '.avif':
          pipeline = pipeline.avif();
          break;
        default:
          throw new Error(`Unsupported conversion from ${originalType} to ${normalizedExt}`);
      }

      const out = await pipeline.toBuffer();
      return { type: targetMime, data: out };
    }

    // If we get here, type is unknown or unsupported
    throw new Error(`Unsupported fragment type: ${originalType}`);
  }

  /**
   * Returns true if we know how to work with this content type
   * @param {string} value a Content-Type value (e.g., 'text/plain' or 'text/plain: charset=utf-8')
   * @returns {boolean} true if we support this Content-Type (i.e., type/subtype)
   */
  static isSupportedType(value) {
    try {
      const { type } = contentType.parse(value);
      // Only support types whose mimeType is in a small set
      const supported = new Set([
        'text/plain',
        'text/markdown',
        'text/html',
        'text/csv',
        'application/json',
        'application/yaml',
        // Supported images
        'image/png',
        'image/jpeg',
        'image/webp',
        'image/avif',
        'image/gif',
      ]);
      return supported.has(type);
    } catch {
      return false;
    }
  }
}

module.exports.Fragment = Fragment;
