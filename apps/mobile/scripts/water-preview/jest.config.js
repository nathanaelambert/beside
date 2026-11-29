// Renders water frames offline with the real Skia (CanvasKit in Node):
//   npx jest -c scripts/water-preview/jest.config.js
// Frames and contact sheets go to $PREVIEW_OUT (default /tmp/water-preview).
/* eslint-env node */
const path = require("path")

const skia = path.dirname(require.resolve("@shopify/react-native-skia/package.json"))

/** @type {import('@jest/types').Config.ProjectConfig} */
module.exports = {
  rootDir: path.resolve(__dirname, "../.."),
  preset: "jest-expo",
  testEnvironment: path.join(skia, "jestEnv.js"),
  setupFiles: ["<rootDir>/test/setup.ts", path.join(skia, "jestSetup.js")],
  testMatch: ["<rootDir>/scripts/water-preview/*.preview.ts"],
  // Skia's mock ships as ES modules: transform it along with what jest-expo already does.
  transformIgnorePatterns: [
    "/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@shopify))",
    "/node_modules/react-native-reanimated/plugin/",
  ],
  testTimeout: 600000,
}
