// src/routes/api/post.js

const contentType = require('content-type');
const { Fragment } = require('../../fragment');
const { createErrorResponse, createSuccessResponse } = require('../../response');
const logger = require('../../logger');

module.exports = async (req, res) => {
  try {
    // Check authentication: req.user should be set by auth middleware
    if (!req.user) {
      logger.warn('POST /fragments: unauthenticated request');
      return res.status(401).json(createErrorResponse(401, 'Unauthorized'));
    }

    // Check the raw body is a Buffer
    if (!Buffer.isBuffer(req.body)) {
      logger.warn('POST /fragments: request body is not a buffer');
      return res.status(415).json(createErrorResponse(415, 'Unsupported or missing content type'));
    }

    // Parse Content-Type header
    let type;
    try {
      type = contentType.parse(req).type;
    } catch (err) {
      logger.warn({ err }, 'POST /fragments: invalid content type header');
      return res.status(415).json(createErrorResponse(415, 'Invalid Content-Type'));
    }

    // Verify we support this type
    if (!Fragment.isSupportedType(type)) {
      logger.warn('POST /fragments: unsupported content type', { type });
      return res.status(415).json(createErrorResponse(415, 'Unsupported Content-Type'));
    }

    // Create new Fragment metadata
    const fragment = new Fragment({
      ownerId: req.user,
      type,
    });
    await fragment.save();

    // Save raw data
    await fragment.setData(req.body);

    // Build Location header
    const protocol = req.protocol || 'http';
    const host = req.get('host');
    const baseUrl = process.env.API_URL || `${protocol}://${host}`;
    const location = `${baseUrl}/v1/fragments/${fragment.id}`;

    logger.info('Fragment created', { ownerId: fragment.ownerId, id: fragment.id });

    res.status(201).set('Location', location).json(createSuccessResponse({ fragment }));
  } catch (err) {
    logger.error({ err }, 'Error handling POST /fragments');
    res.status(500).json(createErrorResponse(500, 'Server error'));
  }
};
