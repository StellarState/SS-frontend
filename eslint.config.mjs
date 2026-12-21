import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const storageMessage =
  "Use the typed helpers in @/lib/storage (getStorageItem / setStorageItem / removeStorageItem, or the raw-string helpers for legacy keys) instead of direct localStorage access.";

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
      "next-env.d.ts",
      "**/__tests__/**",
      "**/*.test.ts",
      "**/*.test.tsx",
      "tests/**",
    ],
  },
  ...compat.extends("next/core-web-vitals"),
  {
    rules: {
      // #873: direct localStorage access is a lint error.
      "no-restricted-globals": [
        "error",
        { name: "localStorage", message: storageMessage },
      ],
      "no-restricted-properties": [
        "error",
        { object: "window", property: "localStorage", message: storageMessage },
        // #846: native dialogs replaced by the accessible useConfirm dialog.
        // (Warn in the legacy .eslintrc.json; error here so it can share this
        // rule with the #873 localStorage ban — flat config replaces, rather
        // than merges, a rule set in a later block.)
        {
          object: "window",
          property: "confirm",
          message: "Use the useConfirm hook (@/hooks/useConfirm) instead of window.confirm.",
        },
        {
          object: "window",
          property: "alert",
          message:
            "Use the useConfirm hook (@/hooks/useConfirm) or a toast instead of window.alert.",
        },
      ],
      // #845/#848: shared form controls and stable list keys.
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement[name.name=/^(input|select|button|textarea)$/]",
          message:
            "Use the shared UI controls (Button, Input, NativeSelect/Select, Textarea, Checkbox, Radio, Slider from @/components/ui) instead of raw form elements.",
        },
        {
          selector:
            "JSXAttribute[name.name='key'] > JSXExpressionContainer > Identifier[name=/^(index|idx|i)$/]",
          message:
            "Use a stable record ID as the React key instead of the array index. Static placeholder lists may use a descriptive string key.",
        },
      ],
    },
  },
  {
    // The shared controls themselves wrap the raw elements (#845).
    files: ["components/ui/**/*.tsx"],
    rules: {
      "no-restricted-syntax": "off",
    },
  },
  {
    // The helper module itself.
    files: ["lib/storage.ts"],
    rules: {
      "no-restricted-globals": "off",
      "no-restricted-properties": "off",
    },
  },
  {
    // Tests that seed/assert stored values and render raw elements.
    files: ["**/__tests__/**", "**/*.test.ts", "**/*.test.tsx"],
    rules: {
      "no-restricted-globals": "off",
      "no-restricted-properties": "off",
      "no-restricted-syntax": "off",
    },
  },
];

export default eslintConfig;
