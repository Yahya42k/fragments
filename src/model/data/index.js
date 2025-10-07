// src/model/data/index.js

if (process.env.USE_AWS) {
  module.exports = require('./aws');
} else {
  module.exports = require('./memory');
}
