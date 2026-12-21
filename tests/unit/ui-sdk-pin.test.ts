import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// UI SDK in lockstep with the kit: the same exact versions, so an app installs one @ui-sdk/core and has one layer
// stack (an Escape in a kit popover inside a package dialog closes the popover only)
const root = path.resolve(import.meta.dirname, "../..");
const manifest = (file: string) => JSON.parse(readFileSync(path.join(root, file), "utf8"));
const PACKAGES = ["@ui-sdk/react", "@ui-sdk/core"];

/** Each UI SDK package whose version here is not exactly the kit's, as "name: ours, the kit's". */
function pinMismatches(ours: Record<string, string>, kit: Record<string, string>): string[] {
  return PACKAGES.filter((name) => ours[name] !== kit[name]).map((name) => `${name}: ${ours[name]}, the kit's ${kit[name]}`);
}

describe("UI SDK pins", () => {
  it("are exactly the versions the installed kosmeo-view pins", () => {
    // The kit exports no ./package.json, so it is read by its path
    const kit = manifest("node_modules/kosmeo-view/package.json").dependencies;
    expect(PACKAGES.every((name) => /^\d+\.\d+\.\d+/.test(kit[name]))).toBe(true);
    expect(pinMismatches(manifest("package.json").dependencies, kit)).toEqual([]);
  });

  it("a difference, or a range where the kit pins exactly, fails", () => {
    const kit = { "@ui-sdk/react": "0.1.0-beta.17", "@ui-sdk/core": "0.1.0-beta.17" };
    expect(pinMismatches({ ...kit, "@ui-sdk/core": "0.1.0-beta.18" }, kit)).toEqual(["@ui-sdk/core: 0.1.0-beta.18, the kit's 0.1.0-beta.17"]);
    expect(pinMismatches({ ...kit, "@ui-sdk/react": "^0.1.0-beta.17" }, kit)).toHaveLength(1);
  });
});
