// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  clearWidgetDataStore,
  deleteWidgetDataValue,
  getWidgetDataValue,
  readWidgetDataStore,
  setWidgetDataValue
} from "../../../src/infrastructure/widgetDataStore";

describe("widgetDataStore", () => {
  afterEach(async () => {
    await clearWidgetDataStore("weather");
    await clearWidgetDataStore("clock");
  });

  it("isolates storage per widget id and supports set/get/delete/clear", async () => {
    await setWidgetDataValue("weather", "lastTemp", 21);
    await setWidgetDataValue("clock", "lastTemp", 99);

    expect(await getWidgetDataValue("weather", "lastTemp")).toBe(21);
    expect(await getWidgetDataValue("clock", "lastTemp")).toBe(99);

    await deleteWidgetDataValue("weather", "lastTemp");
    expect(await getWidgetDataValue("weather", "lastTemp")).toBeUndefined();
    expect(await getWidgetDataValue("clock", "lastTemp")).toBe(99);

    await clearWidgetDataStore("clock");
    expect(await readWidgetDataStore("clock")).toEqual({});
  });
});
