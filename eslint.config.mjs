import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      // Build artifacts
      ".next/**/*",
      "out/**/*",
      "build/**/*",
      "dist/**/*",
      // Node modules
      "node_modules/**/*",
      // Other generated/build artifacts
      "*.d.ts",
      "coverage/**/*",
    ],
  },
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      // Allow unused variables if they start with underscore
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { 
          "argsIgnorePattern": "^_",
          "varsIgnorePattern": "^_"
        }
      ],
    },
  },
  {
    files: ["app/api/**/*.ts", "lib/cache.ts", "lib/ai/tools/**/*.ts", "components/ui/markdown.tsx"],
    rules: {
      // Be more lenient with any types in API routes, cache utilities, and AI tools
      // where external library types are often complex
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
];

export default eslintConfig;
