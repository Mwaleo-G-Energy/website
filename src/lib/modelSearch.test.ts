import { describe, expect, it } from "vitest";
import { nameMatchesSearch } from "@/lib/modelSearch";

const inverter = "Felicity IVEM6048-II 6kW Off-Grid Inverter";

describe("nameMatchesSearch", () => {
  it("finds a model code at the end of a long product name", () => {
    expect(nameMatchesSearch("6kW Off-Grid Solar Inverter for Home and Business (IVEM6048-II)", "IVEM6048-II")).toBe(true);
  });

  it("finds part of a model code, anywhere in the name", () => {
    expect(nameMatchesSearch(inverter, "6048")).toBe(true);
    expect(nameMatchesSearch(inverter, "ivem")).toBe(true);
  });

  it("ignores case, spaces, hyphens and slashes in what was typed and in the name", () => {
    expect(nameMatchesSearch(inverter, "ivem 6048")).toBe(true);
    expect(nameMatchesSearch(inverter, "IVEM-6048-II")).toBe(true);
    expect(nameMatchesSearch(inverter, "ivem6048ii")).toBe(true);
    expect(nameMatchesSearch("IVEM 6048 II", "ivem6048-ii")).toBe(true);
    expect(nameMatchesSearch("12V/200Ah Gel Battery", "12v 200ah")).toBe(true);
  });

  it("needs every word that was typed", () => {
    expect(nameMatchesSearch(inverter, "ivem battery")).toBe(false);
    expect(nameMatchesSearch(inverter, "6kw inverter")).toBe(true);
  });

  it("does not find a name that is not there", () => {
    expect(nameMatchesSearch(inverter, "IVCM3024")).toBe(false);
    expect(nameMatchesSearch(inverter, "6049")).toBe(false);
  });

  it("matches everything for an empty search, or one made only of spaces and symbols", () => {
    expect(nameMatchesSearch(inverter, "")).toBe(true);
    expect(nameMatchesSearch(inverter, "   ")).toBe(true);
    expect(nameMatchesSearch(inverter, "---")).toBe(true);
  });

  it("copes with a missing name", () => {
    expect(nameMatchesSearch(undefined, "ivem")).toBe(false);
    expect(nameMatchesSearch(null, "")).toBe(true);
  });
});
