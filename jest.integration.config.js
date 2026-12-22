const base = require("./jest.config");

module.exports = {
  ...base,
  testMatch: ["**/*.integration.test.[jt]s?(x)"],
};
