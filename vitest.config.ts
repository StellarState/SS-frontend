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
                "app/**/*.tsx",
                "next-env.d.ts",
            ],
            // Baseline thresholds captured when coverage reporting was introduced
            // (issue #806). Raise these gradually as tests are added.
            thresholds: {
                statements: 50,
                branches: 50,
                functions: 50,
                lines: 50,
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
