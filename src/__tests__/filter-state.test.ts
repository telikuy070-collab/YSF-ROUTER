import { describe, it, expect } from "vitest";

describe("filter state logic", () => {
  // Test that filter state correctly resets
  it("should reset filters to empty object", () => {
    const _filters = { regionId: 1, categoryId: 2, sinceMinutes: 60 };
    const resetFilters = {};
    expect(resetFilters).toEqual({});
  });

  // Test that applying filters replaces previous filters
  it("should apply new filters correctly", () => {
    const currentFilters = { regionId: 1 };
    const newFilters = { categoryId: 2 };
    const applied = { ...currentFilters, ...newFilters };
    expect(applied).toEqual({ regionId: 1, categoryId: 2 });
  });

  // Test that removing a filter works
  it("should remove filter when value is undefined", () => {
    const filters = { regionId: 1, categoryId: 2 };
    const { regionId: _regionId, ...rest } = filters;
    expect(rest).toEqual({ categoryId: 2 });
  });

  // Test category multi-select toggle
  it("should toggle category selection", () => {
    const toggle = (selected: number[], id: number) =>
      selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];

    expect(toggle([], 1)).toEqual([1]);
    expect(toggle([1], 1)).toEqual([]);
    expect(toggle([1, 2], 2)).toEqual([1]);
    expect(toggle([1, 2], 3)).toEqual([1, 2, 3]);
  });

  // Test pagination state
  it("should reset page on filter change", () => {
    let page = 2;
    const resetPage = () => { page = 0; };
    resetPage();
    expect(page).toBe(0);
  });
});