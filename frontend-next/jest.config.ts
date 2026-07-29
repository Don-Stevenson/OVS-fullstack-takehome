import type { Config } from "jest";
import nextJest from "next/jest.js";

// next/jest wires up SWC transforms, the @/* path alias (from tsconfig.json),
// and CSS/asset mocking automatically, so this config only needs to add
// what's specific to this project: jsdom (these are component/DOM tests,
// not Node-only unit tests) and the jest-dom matcher setup file.
const createJestConfig = nextJest({ dir: "./" });

const config: Config = {
  testEnvironment: "jsdom",
  // Avoids requiring the `watchman` binary/daemon, which isn't installed
  // (or permitted) in every dev/CI environment; Jest's built-in watcher is
  // plenty fast for this project's size.
  watchman: false,
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  testPathIgnorePatterns: ["<rootDir>/node_modules/", "<rootDir>/tests/e2e/"],
  // Mirrors tsconfig.json's "@/*" path alias — next/jest applies this to
  // resolving imports *within* source files, but jest.mock()'s own module
  // resolution needs it declared explicitly here too.
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
};

export default createJestConfig(config);
