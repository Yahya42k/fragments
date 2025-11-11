const { createErrorResponse, createSuccessResponse } = require('../../response');
const { Fragment } = require('../../fragment');
const logger = require('../../logger');

module.exports = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json(createErrorResponse(401, 'Unauthorized'));
    }

    const ownerId = req.user;
    const id = req.params.id;

    const fragment = await Fragment.byId(ownerId, id);
    if (!fragment) {
      return res.status(404).json(createErrorResponse(404, 'Fragment not found'));
    }

    // Return metadata only
    return res.status(200).json(createSuccessResponse({ fragment }));
  } catch (err) {
    logger.error({ err }, 'Error in GET /v1/fragments/:id/info');
    return res.status(500).json(createErrorResponse(500, 'Server error'));
  }
};
