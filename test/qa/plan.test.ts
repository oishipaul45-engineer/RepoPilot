import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, parseConfig } from "../../src/config.js";
import { classifyFiles } from "../../src/qa/classify.js";
import { planQa } from "../../src/qa/plan.js";

const files = (...names: string[]) => names.map((filename) => ({ filename, additions: 5, deletions: 1 }));

describe("planQa", () => {
  const qa = DEFAULT_CONFIG.qa;

  it("skips documentation-only changes", () => {
    const plan = planQa({ classification: classifyFiles(files("docs/guide.md", "README.md")), config: qa });
    expect(plan.mode).toBe("skip");
  });

  it("runs targeted suites for a UI-only change", () => {
    const plan = planQa({ classification: classifyFiles(files("src/components/Nav.tsx", "src/styles/nav.css")), config: qa });
    expect(plan.mode).toBe("targeted");
    expect(plan.suites).toEqual(["unit", "e2e"]);
  });

  it("unions suites across categories", () => {
    const plan = planQa({ classification: classifyFiles(files("src/components/Nav.tsx", "src/api/nav.ts")), config: qa });
    expect(plan.suites).toEqual(["unit", "integration", "api", "e2e"]);
  });

  it("forces full QA for dependency changes in auto mode", () => {
    const plan = planQa({ classification: classifyFiles(files("package.json", "src/lib/a.ts")), config: qa });
    expect(plan.mode).toBe("full");
    expect(plan.suites).toEqual(qa.fullSuites);
  });

  it("forces full QA above the file threshold", () => {
    const many = files(...Array.from({ length: 41 }, (_, i) => `src/lib/f${i}.ts`));
    expect(planQa({ classification: classifyFiles(many), config: qa }).mode).toBe("full");
  });

  it("upgrades to full QA when the review rates the change high-risk", () => {
    const plan = planQa({ classification: classifyFiles(files("src/lib/a.ts")), config: qa, reviewRisk: "high" });
    expect(plan.mode).toBe("full");
  });

  it("respects labels and maintainer commands", () => {
    const classification = classifyFiles(files("package.json"));
    expect(planQa({ classification, config: qa, labels: ["qa:targeted"] }).mode).toBe("targeted");
    expect(planQa({ classification, config: qa, labels: ["qa:skip"] }).mode).toBe("skip");
    expect(planQa({ classification, config: qa, labels: ["qa:skip"], requestedMode: "full" }).mode).toBe("full");
    const docs = classifyFiles(files("README.md"));
    expect(planQa({ classification: docs, config: qa, labels: ["qa:full"] }).mode).toBe("full");
  });

  it("honours repository mode and suite overrides", () => {
    const config = parseConfig({ qa: { mode: "targeted", suites: { ui: ["visual"] } } }).qa;
    const plan = planQa({ classification: classifyFiles(files("package.json", "src/components/A.tsx")), config });
    expect(plan.mode).toBe("targeted");
    expect(plan.suites).toEqual(["unit", "integration", "api", "e2e", "regression", "visual"]);
    const full = parseConfig({ qa: { mode: "full" } }).qa;
    expect(planQa({ classification: classifyFiles(files("src/a.ts")), config: full }).mode).toBe("full");
  });

  it.each([
    ["Go", "internal/server_test.go"],
    ["Python", "test_login.py"],
    ["Ruby", "spec/user_spec.rb"],
  ])("runs only unit QA for %s test-only changes", (_language, filename) => {
    const classification = classifyFiles(files(filename));

    const plan = planQa({ classification, config: qa });

    expect(classification.categories).toEqual(["tests"]);
    expect(plan.mode).toBe("targeted");
    expect(plan.suites).toEqual(["unit"]);
  });
});
