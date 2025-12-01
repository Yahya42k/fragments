const { Fragment } = require('../../fragment');

module.exports = async (req, res) => {
  const { id } = req.params;

  try {
    await Fragment.byId(req.user, id);

    await Fragment.delete(req.user, id);

    res.status(200).end();
  } catch (err) {
    // If it never existed → 404
    if (err.code === 404 || err.message?.includes('not found')) {
      return res.status(404).json({ error: 'fragment not found' });
    }

    // Real deletion failure → 500
    res.status(500).json({ error: 'unable to delete fragment' });
  }
};
