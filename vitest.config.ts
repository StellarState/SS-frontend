import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
    test: {
        environment: "jsdom",
        globals: true,
        setupFiles: ["./vitest.setup.ts"],
        include: ["**/*.test.{ts,tsx}"],
        coverage: {
            provider: "v8",
            reporter: ["text", "html", "json-summary"],
            reportsDirectory: "./coverage",
            exclude: [
                "**/*.d.ts",
                "**/*.test.{ts,tsx}",
                "**/__tests__/**",
                "**/node_modules/**",
                "**/.next/**",
                "**/coverage/**",
                "test/**",
                "tests/**",
                "**/*.config.{ts,mjs,js}",
                "**/vitest.setup.ts",
                "next-env.d.ts",
            ],
            // Baseline thresholds updated when app/**/*.tsx pages were included
            // in coverage (issue #872; see docs/testing/coverage.md).
            // `autoUpdate: false` ensures thresholds cannot drop silently.
            thresholds: {
                autoUpdate: false,
                statements: 40,
                branches: 35,
                functions: 40,
                lines: 40,
            },
        },
    },
    oxc: {
        // `jsx` takes an options object; the bare "automatic" string is not a
        // valid value and fails `tsc --noEmit`.
        jsx: { runtime: "automatic" },
    },

    resolve: {
        alias: {
            "@": path.resolve(__dirname, "."),
        },
    },
});
