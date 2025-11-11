// Use crypto.randomUUID() to create unique IDs, see:
// https://nodejs.org/api/crypto.html#cryptorandomuuidoptions
const { randomUUID } = require('crypto');
// Use https://www.npmjs.com/package/content-type to create/parse Content-Type headers
const contentType = require('content-type');

const MarkdownIt = require('markdown-it');
const md = new MarkdownIt();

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
    // listFragments returns either array of serialized JSON (when expand = true)
    // or array of IDs when expand = false
    const items = await listFragments(ownerId, expand);
    if (!items) return [];

    if (expand) {
      // items are serialized JSON strings; parse into objects & wrap in Fragment
      return items.map((serialized) => {
        const obj = JSON.parse(serialized);
        return new Fragment(obj);
      });
    } else {
      // items are IDs; wrap into minimal Fragments with only id & ownerId
      return items.map((id) => new Fragment({ id, ownerId, type: 'unknown', size: 0 }));
    }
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
    // e.g. for text/*, or application/json maybe treat as text
    const mt = this.mimeType;
    return mt.startsWith('text/') || mt === 'application/json';
  }

  /**
   * Returns the formats into which this fragment type can be converted
   * @returns {Array<string>} list of supported mime types
   */
  get formats() {
    switch (this.mimeType) {
      case 'text/markdown':
        return ['text/markdown', 'text/html', 'text/plain'];
      case 'text/plain':
        return ['text/plain'];
      case 'text/html':
        return ['text/html', 'text/plain'];
      case 'application/json':
        return ['application/json', 'text/plain'];
      default:
        return [this.mimeType];
    }
  }

  /**
   * Convert fragment data to a requested format if supported
   * @param {string} ext file extension like ".html" or ".txt"
   * @returns {Promise<{type: string, data: Buffer}>}
   */
  async convert(ext) {
    const data = await this.getData();
    const originalType = this.mimeType;
    let convertedData = data;
    let outType = originalType;

    switch (originalType) {
      case 'text/markdown':
        if (ext === '.html') {
          convertedData = Buffer.from(md.render(data.toString()), 'utf-8');
          outType = 'text/html';
        } else if (ext === '.md' || ext === '.txt') {
          convertedData = Buffer.from(data.toString(), 'utf-8');
          outType = 'text/plain';
        } else {
          //  Unsupported markdown conversion target
          throw new Error(`Unsupported conversion from ${originalType} to ${ext}`);
        }
        break;

      case 'text/plain':
        if (ext !== '.txt') {
          throw new Error(`Unsupported conversion from ${originalType} to ${ext}`);
        }
        break;

      case 'text/html':
        if (ext !== '.html' && ext !== '.txt') {
          throw new Error(`Unsupported conversion from ${originalType} to ${ext}`);
        }
        break;

      case 'application/json':
        if (ext === '.txt') {
          convertedData = Buffer.from(data.toString(), 'utf-8');
          outType = 'text/plain';
        } else if (ext !== undefined) {
          // Unsupported JSON conversion target
          throw new Error(`Unsupported conversion from ${originalType} to ${ext}`);
        }
        break;

      default:
        // Unknown type
        throw new Error(`Unsupported fragment type: ${originalType}`);
    }

    return { type: outType, data: convertedData };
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
        // you can add more later
      ]);
      return supported.has(type);
    } catch {
      return false;
    }
  }
}

module.exports.Fragment = Fragment;
