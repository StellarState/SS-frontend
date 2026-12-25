import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";
import tseslintPlugin from "@typescript-eslint/eslint-plugin";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const storageMessage =
  "Use the typed helpers in @/lib/storage (getStorageItem / setStorageItem / removeStorageItem, or the raw-string helpers for legacy keys) instead of direct localStorage access.";

const formatterMessage =
  "Use the shared formatters in @/lib/format (or @/src/i18n/formatting) instead of defining a local formatter (#840).";

const formatterSelectors = [
  {
    selector:
      "FunctionDeclaration[id.name=/^format(Date|DateTime|DateShort|Currency|Number|Percent|Asset|Usdc|USDC|XLM|Xlm|DateWithTimeZone)$/]",
    message: formatterMessage,
  },
  {
    selector:
      "VariableDeclarator[id.name=/^format(Date|DateTime|DateShort|Currency|Number|Percent|Asset|Usdc|USDC|XLM|Xlm|DateWithTimeZone)$/] > ArrowFunctionExpression",
    message: formatterMessage,
  },
];

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "coverage/**",
      "dist/**",
      "playwright-report/**",
      "test-results/**",
      "next-env.d.ts",
      "**/__tests__/**",
      "**/*.test.ts",
      "**/*.test.tsx",
      "tests/**",
      "test/**",
      "**/*.spec.ts",
      "**/*.spec.tsx",
    ],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    plugins: {
      "@typescript-eslint": tseslintPlugin,
    },
    rules: {
      // #854 (merged via #906): no explicit any in application code.
      // Ported from the legacy .eslintrc.json, which ESLint 9 ignores.
      "@typescript-eslint/no-explicit-any": "error",
      // #858/#835 (merged via #920): console output goes through
      // lib/logger. Ported from the legacy .eslintrc.json.
      "no-console": "error",
      // #873: direct localStorage access is a lint error.
      "no-restricted-globals": [
        "error",
        { name: "localStorage", message: storageMessage },
      ],
      "no-restricted-properties": [
        "error",
        { object: "window", property: "localStorage", message: storageMessage },
        // #846: native dialogs replaced by the accessible useConfirm dialog.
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
        ...formatterSelectors,
      ],
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": "warn",
      "jsx-a11y/alt-text": "error",
      "jsx-a11y/anchor-is-valid": "error",
      "jsx-a11y/aria-props": "error",
      "jsx-a11y/role-has-required-aria-props": "error",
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
    // The shared formatter modules themselves (#840).
    files: ["lib/format.ts", "src/i18n/formatting.ts", "lib/issuers.ts"],
    rules: {
      "no-restricted-syntax": "off",
    },
  },
  {
    // #852 (merged via #921): query keys in hooks come from the factory in
    // lib/queryKeys, never inline arrays. Flat config replaces a rule set
    // in a later block, so the shared-control/stable-key selectors repeat.
    files: ["hooks/**/*.ts", "hooks/**/*.tsx"],
    rules: {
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
        {
          selector: "Property[key.name=/^(queryKey|mutationKey)$/] > ArrayExpression",
          message:
            "Build query keys with the factory in @/lib/queryKeys instead of an inline array (#852).",
        },
        {
          selector:
            "CallExpression[callee.property.name=/^(setQueryData|getQueryData|setQueriesData)$/] > ArrayExpression.arguments:first-child",
          message:
            "Build query keys with the factory in @/lib/queryKeys instead of an inline array (#852).",
        },
        ...formatterSelectors,
      ],
    },
  },
  {
    // The logger itself is the one place console may be called (#858).
    files: ["lib/logger.ts"],
    rules: {
      "no-console": "off",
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
      "@typescript-eslint/no-explicit-any": "off",
      "no-console": "off",
    },
  },
];

export default eslintConfig;
