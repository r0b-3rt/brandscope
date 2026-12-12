import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    globalSetup: ["tests/globalSetup.ts"],
    restoreMocks: true,
    // Fișierele rulează pe rând: testele de integrare dintr-o rulare folosesc aceeași bază (tests/globalSetup.ts).
    fileParallelism: false,
  },
});
