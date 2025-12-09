// src/routes/api/put.js

const contentType = require('content-type');
const { Fragment } = require('../../fragment');
const { createErrorResponse, createSuccessResponse } = require('../../response');
const logger = require('../../logger');

module.exports = async (req, res) => {
  try {
    // Auth safety check (should already be handled by middleware)
    if (!req.user) {
      return res.status(401).json(createErrorResponse(401, 'Unauthorized'));
    }

    const ownerId = req.user;
    const id = req.params.id;

    // 1) Make sure the fragment exists
    const fragment = await Fragment.byId(ownerId, id);
    if (!fragment) {
      return res.status(404).json(createErrorResponse(404, 'Fragment not found'));
    }

    // 2) Parse request Content-Type
    let incomingType;
    try {
      incomingType = contentType.parse(req).type;
    } catch (err) {
      logger.warn({ err }, 'PUT /fragments/:id invalid Content-Type');
      return res.status(400).json(createErrorResponse(400, 'Invalid Content-Type'));
    }

    // 3) Must match existing fragment type (type cannot change)
    if (incomingType !== fragment.type) {
      return res
        .status(400)
        .json(createErrorResponse(400, 'Content-Type does not match existing fragment type'));
    }

    // 4) Body must be raw binary buffer
    if (!Buffer.isBuffer(req.body)) {
      return res.status(415).json(createErrorResponse(415, 'Unsupported or missing content type'));
    }

    // 5) Update data (also updates size + updated timestamp)
    await fragment.setData(req.body);

    // 6) Return updated metadata
    return res.status(200).json(createSuccessResponse({ fragment }));
  } catch (err) {
    logger.error({ err }, 'Error in PUT /v1/fragments/:id');
    return res.status(500).json(createErrorResponse(500, 'Server error'));
  }
};
