import picomatch from "picomatch";

/**
 * Built-in globs for sorting changed files into categories. A repository can
 * add or replace categories through `qa.categories` in its config; a config
 * entry with the same name replaces the default list.
 */
export const DEFAULT_CATEGORY_GLOBS: Record<string, string[]> = {
  docs: ["**/*.md", "**/*.mdx", "**/*.rst", "docs/**", "**/LICENSE*", "**/CHANGELOG*"],
  tests: ["**/*.test.*", "**/*.spec.*", "**/*_test.go", "**/test_*.py", "**/*_test.py", "**/conftest.py", "**/*_spec.rb", "**/spec/**", "**/__tests__/**", "test/**", "tests/**", "e2e/**", "cypress/**", "playwright/**"],
  dependencies: [
    "**/package.json",
    "**/package-lock.json",
    "**/yarn.lock",
    "**/pnpm-lock.yaml",
    "**/requirements*.txt",
    "**/pyproject.toml",
    "**/poetry.lock",
    "**/Pipfile*",
    "**/go.mod",
    "**/go.sum",
    "**/Cargo.toml",
    "**/Cargo.lock",
    "**/Gemfile*",
    "**/pom.xml",
    "**/build.gradle*",
  ],
  database: ["**/migrations/**", "**/migrate/**", "**/*.sql", "**/prisma/schema.prisma", "**/schema.rb", "**/alembic/**"],
  infrastructure: [
    ".github/workflows/**",
    "**/Dockerfile*",
    "**/docker-compose*.yml",
    "**/*.tf",
    "**/k8s/**",
    "**/helm/**",
    "**/terraform/**",
  ],
  config: ["**/.env*", "**/*.config.{js,cjs,mjs,ts}", "**/tsconfig*.json", "**/config/**", "**/settings.py", "**/*.ini"],
  ui: [
    "**/*.{css,scss,sass,less}",
    "**/*.{tsx,jsx,vue,svelte,astro}",
    "**/*.html",
    "**/components/**",
    "**/pages/**",
    "**/views/**",
    "**/public/**",
    "**/static/**",
    "**/assets/**",
  ],
  api: [
    "**/api/**",
    "**/routes/**",
    "**/controllers/**",
    "**/handlers/**",
    "**/server/**",
    "**/graphql/**",
    "**/*.proto",
    "**/openapi*.{yml,yaml,json}",
  ],
};

/**
 * Categories are tested in this order and a file takes the first one that
 * matches, so a test file under `components/` counts as `tests`, not `ui`.
 * Files matching nothing land in `core`.
 */
const CATEGORY_PRIORITY = ["docs", "tests", "dependencies", "database", "infrastructure", "config", "ui", "api"];

export const UNCATEGORIZED = "core";

export interface ChangedFile {
  filename: string;
  status?: string;
  additions?: number;
  deletions?: number;
}

export interface Classification {
  /** Category name → files in it. */
  byCategory: Record<string, string[]>;
  categories: string[];
  totalFiles: number;
  totalLines: number;
}

export function mergeCategoryGlobs(overrides: Record<string, string[]>): Record<string, string[]> {
  return { ...DEFAULT_CATEGORY_GLOBS, ...overrides };
}

export function classifyFiles(files: ChangedFile[], overrides: Record<string, string[]> = {}): Classification {
  const globs = mergeCategoryGlobs(overrides);
  // Custom categories from config are checked first: a repo that bothers to
  // name a category wants it to win over the generic defaults.
  const custom = Object.keys(overrides).filter((name) => !CATEGORY_PRIORITY.includes(name));
  const ordered = [...custom, ...CATEGORY_PRIORITY];

  const matchers = ordered.map((name) => [name, picomatch(globs[name] ?? [], { dot: true })] as const);

  const byCategory: Record<string, string[]> = {};
  let totalLines = 0;
  for (const file of files) {
    const category = matchers.find(([, isMatch]) => isMatch(file.filename))?.[0] ?? UNCATEGORIZED;
    (byCategory[category] ??= []).push(file.filename);
    totalLines += (file.additions ?? 0) + (file.deletions ?? 0);
  }

  return {
    byCategory,
    categories: Object.keys(byCategory).sort(),
    totalFiles: files.length,
    totalLines,
  };
}
