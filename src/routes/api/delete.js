// src/routes/api/delete.js

const { Fragment } = require('../../fragment');
const { createErrorResponse, createSuccessResponse } = require('../../response');
const logger = require('../../logger');

module.exports = async (req, res) => {
  const { id } = req.params;
  const ownerId = req.user;

  try {
    // Safety check (should already be enforced by auth middleware)
    if (!ownerId) {
      return res.status(401).json(createErrorResponse(401, 'Unauthorized'));
    }

    // Confirm fragment exists first (so we can return proper 404)
    const fragment = await Fragment.byId(ownerId, id);
    if (!fragment) {
      return res.status(404).json(createErrorResponse(404, 'Fragment not found'));
    }

    // Delete metadata + data
    await Fragment.delete(ownerId, id);

    // Spec-compliant success response
    return res.status(200).json(createSuccessResponse({}));
  } catch (err) {
    logger.error({ err, ownerId, id }, 'Error deleting fragment');

    return res.status(500).json(createErrorResponse(500, 'Unable to delete fragment'));
  }
};
