import js from "@eslint/js";
import tseslint from "typescript-eslint";

// Regras de qualidade aplicadas pela etapa de análise estática do pipeline.
export default tseslint.config(
  { ignores: ["dist/", "node_modules/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "no-console": ["error", { allow: ["error"] }],
      eqeqeq: "error",
      "prefer-const": "error"
    }
  }
);
