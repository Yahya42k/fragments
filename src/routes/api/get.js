// src/routes/api/get.js

const { createErrorResponse, createSuccessResponse } = require('../../response');
const { Fragment } = require('../../fragment');
const logger = require('../../logger');
//const contentType = require('content-type');  // for parsing extension maybe

module.exports = async (req, res) => {
  try {
    // Ensure user is authenticated
    if (!req.user) {
      logger.warn('GET /v1/fragments: unauthenticated');
      return res.status(401).json(createErrorResponse(401, 'Unauthorized'));
    }

    const ownerId = req.user;

    // If path includes an ID (i.e. route is GET /v1/fragments/:id)
    if (req.params && req.params.id) {
      // Support optional extension (e.g., /fragments/:id.html)
      const [fragId, ext] = req.params.id.split('.');
      logger.debug({ ownerId, fragId, ext }, 'GET fragment by id (with optional extension)');

      const frag = await Fragment.byId(ownerId, fragId);
      if (!frag) {
        logger.warn({ ownerId, fragId }, 'Fragment not found');
        return res.status(404).json(createErrorResponse(404, 'Not Found'));
      }

      // If extension is given, convert
      if (ext) {
        try {
          const { type, data } = await frag.convert('.' + ext);
          res.set('Content-Type', type);
          res.status(200).send(data);
          return;
        } catch (e) {
          logger.warn({ e }, 'Unsupported conversion');
          return res.status(415).json(createErrorResponse(415, 'Unsupported conversion'));
        }
      }

      // Get the raw data buffer
      const data = await frag.getData();
      if (data === undefined) {
        logger.error({ ownerId, fragId }, 'No fragment data found');
        return res.status(404).json(createErrorResponse(404, 'Not Found'));
      }

      // We return raw data (e.g. text/plain). Set content-type header
      res.set('Content-Type', frag.type);
      // Optionally set Content-Length
      res.set('Content-Length', Buffer.isBuffer(data) ? data.length : 0);

      // Send the buffer
      return res.status(200).send(data);
    }

    // Otherwise, this is GET /v1/fragments (list route)
    const expand = req.query.expand === '1';

    logger.debug({ ownerId, expand }, 'GET /v1/fragments listing');

    // Use Fragment.byUser to get either IDs or full metadata
    const frags = await Fragment.byUser(ownerId, expand);

    // If expand = true, frags is array of full fragments; else array of minimal or id-only
    // Return response JSON
    return res.status(200).json(
      createSuccessResponse({
        fragments: frags.map((frag) =>
          // If frag is instance of Fragment, convert to plain object
          typeof frag.toJSON === 'function' ? frag.toJSON() : frag
        ),
      })
    );
  } catch (err) {
    logger.error({ err }, 'Error in GET /v1/fragments');
    return res.status(500).json(createErrorResponse(500, 'Unable to retrieve fragments'));
  }
};
