import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const originalDataDir = process.env.DATA_DIR;
let tempDir;
let renameModelAliasPrefix, getModelAliases, setModelAlias;

beforeEach(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "9router-alias-rename-"));
  process.env.DATA_DIR = tempDir;
  // Reset modules AND the cached adapter (driver.js caches it on globalThis,
  // which vi.resetModules() does not clear) so each test gets a fresh DB.
  vi.resetModules();
  global._dbAdapter = null;
  const db = await import("@/lib/db/index.js");
  await db.initDb();
  const repo = await import("@/lib/db/repos/aliasRepo.js");
  renameModelAliasPrefix = repo.renameModelAliasPrefix;
  getModelAliases = repo.getModelAliases;
  setModelAlias = repo.setModelAlias;
});

afterEach(() => {
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
  process.env.DATA_DIR = originalDataDir;
});

describe("renameModelAliasPrefix", () => {
  it("is callable through the models entry used by the provider-node API", async () => {
    const models = await import("@/models");
    expect(typeof models.renameModelAliasPrefix).toBe("function");
    await models.setModelAlias("entry-test", "old/model");
    await models.renameModelAliasPrefix("old", "new");
    expect((await models.getModelAliases())["entry-test"]).toBe("new/model");
  });
  // Aliases are stored as { aliasName: "provider/model" }; the provider prefix
  // lives in the value, keyed by an arbitrary user-chosen alias name.
  it("rewrites every alias value pointing at the old prefix", async () => {
    await setModelAlias("fast", "xiaomi/mimo-v2.5");
    await setModelAlias("smart", "xiaomi/mimo-pro");
    await setModelAlias("gpt", "openai/gpt-4");

    const result = await renameModelAliasPrefix("xiaomi", "xiaomi2");

    expect(result).toEqual({ migrated: 2 });
    const aliases = await getModelAliases();
    expect(aliases).toEqual({
      fast: "xiaomi2/mimo-v2.5",
      smart: "xiaomi2/mimo-pro",
      gpt: "openai/gpt-4",
    });
  });

  it("leaves the alias name (key) untouched", async () => {
    // An alias whose NAME happens to equal the prefix must not be renamed.
    await setModelAlias("xiaomi", "openai/gpt-4");

    const result = await renameModelAliasPrefix("xiaomi", "xiaomi2");

    expect(result).toEqual({ migrated: 0 });
    const aliases = await getModelAliases();
    expect(aliases).toEqual({ xiaomi: "openai/gpt-4" });
  });

  it("does not touch a prefix that is only a substring of another provider", async () => {
    await setModelAlias("a", "xiaomixyz/model");
    await setModelAlias("b", "mimo/model");

    const result = await renameModelAliasPrefix("xiaomi", "xiaomi2");

    expect(result).toEqual({ migrated: 0 });
    const aliases = await getModelAliases();
    expect(aliases).toEqual({ a: "xiaomixyz/model", b: "mimo/model" });
  });

  it("returns zero when oldPrefix === newPrefix", async () => {
    const result = await renameModelAliasPrefix("xiaomi", "xiaomi");
    expect(result).toEqual({ migrated: 0 });
  });
});

describe("renameComboModelPrefix", () => {
  it("rewrites combo members pointing at the old prefix and leaves the rest", async () => {
    const combos = await import("@/lib/db/repos/combosRepo.js");
    const a = await combos.createCombo({ name: "mix", models: ["xiaomi/mimo-v2.5", "openai/gpt-4", "xiaomixyz/m", "nested-combo"] });
    const b = await combos.createCombo({ name: "other", models: ["openai/gpt-4"] });

    const result = await combos.renameComboModelPrefix("xiaomi", "xiaomi2");

    expect(result).toEqual({ migrated: 1 });
    expect((await combos.getComboById(a.id)).models).toEqual(["xiaomi2/mimo-v2.5", "openai/gpt-4", "xiaomixyz/m", "nested-combo"]);
    expect((await combos.getComboById(b.id)).models).toEqual(["openai/gpt-4"]);
  });

  it("is exported through the models entry used by the provider-node API", async () => {
    const models = await import("@/models");
    expect(typeof models.renameComboModelPrefix).toBe("function");
  });

  it("returns zero when oldPrefix === newPrefix", async () => {
    const combos = await import("@/lib/db/repos/combosRepo.js");
    expect(await combos.renameComboModelPrefix("xiaomi", "xiaomi")).toEqual({ migrated: 0 });
  });
});
