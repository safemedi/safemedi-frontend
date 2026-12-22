const base = require("./jest.config");

module.exports = {
  ...base,
  testPathIgnorePatterns: [...base.testPathIgnorePatterns, "[.]integration[.]test[.]"],
};
