import { describe, expect, it } from "vitest";
import { buildDailyTrend, dayKey } from "./trends";

// 15 Dec 2026, 12:00 in São Paulo (UTC−3).
const now = new Date("2026-12-15T15:00:00.000Z");

describe("dayKey", () => {
	it("puts a late evening movement on its São Paulo day, not the UTC one", () => {
		expect(dayKey(new Date("2026-12-15T01:30:00.000Z"))).toBe("2026-12-14");
	});
});

describe("buildDailyTrend", () => {
	it("returns one day per day of the window, oldest first, ending today", () => {
		const series = buildDailyTrend({
			movements: [],
			currentValue: 100,
			now,
			days: 3,
		});

		expect(series.map((day) => day.date)).toEqual([
			"2026-12-13",
			"2026-12-14",
			"2026-12-15",
		]);
		expect(series.every((day) => day.value === 100)).toBe(true);
	});

	it("counts units in and out per day", () => {
		const series = buildDailyTrend({
			movements: [
				{ partId: "p1", quantity: 5, createdAt: now, costPrice: 10 },
				{ partId: "p1", quantity: -2, createdAt: now, costPrice: 10 },
				{ partId: "p1", quantity: -1, createdAt: now, costPrice: 30 },
			],
			currentValue: 500,
			now,
			days: 2,
		});

		const [today] = series.slice(-1);
		expect(today).toMatchObject({ entries: 5, exits: 3 });
		expect(series[0]).toMatchObject({ entries: 0, exits: 0 });
	});

	it("walks the value back from today's: before an entry it was lower", () => {
		const yesterday = new Date("2026-12-14T15:00:00.000Z");
		const series = buildDailyTrend({
			movements: [
				// Today 4 × 25 entered; yesterday 1 × 50.30 left.
				{ partId: "p1", quantity: 4, createdAt: now, costPrice: 25 },
				{ partId: "p1", quantity: -1, createdAt: yesterday, costPrice: 50.3 },
			],
			currentValue: 1000,
			now,
			days: 3,
		});

		expect(series.map((day) => day.value)).toEqual([950.3, 900, 1000]);
	});

	it("ignores movements outside the window", () => {
		const series = buildDailyTrend({
			movements: [
				{
					partId: "p1",
					quantity: 9,
					createdAt: new Date("2026-11-01T12:00:00.000Z"),
					costPrice: 10,
				},
			],
			currentValue: 90,
			now,
			days: 2,
		});

		expect(series.every((day) => day.entries === 0 && day.value === 90)).toBe(
			true
		);
	});

	it("counts low and empty parts per day, walking each part's stock back", () => {
		const longAgo = new Date("2026-01-01T12:00:00.000Z");
		const series = buildDailyTrend({
			movements: [
				// Today the screen went from 3 to 0; the battery from 1 up to 6.
				{ partId: "screen", quantity: -3, createdAt: now, costPrice: 1 },
				{ partId: "battery", quantity: 5, createdAt: now, costPrice: 1 },
			],
			parts: [
				{ id: "screen", stock: 0, minStock: 2, createdAt: longAgo },
				{ id: "battery", stock: 6, minStock: 2, createdAt: longAgo },
				{ id: "case", stock: 0, minStock: 0, createdAt: longAgo },
			],
			currentValue: 6,
			now,
			days: 2,
		});

		expect(series[0]).toMatchObject({ lowStock: 1, outOfStock: 1 });
		expect(series[1]).toMatchObject({ lowStock: 1, outOfStock: 2 });
	});

	it("doesn't count a part before the day it was created", () => {
		const series = buildDailyTrend({
			// Created today with 5 units: yesterday it didn't exist, it wasn't empty.
			movements: [{ partId: "new", quantity: 5, createdAt: now, costPrice: 1 }],
			parts: [{ id: "new", stock: 5, minStock: 1, createdAt: now }],
			currentValue: 5,
			now,
			days: 2,
		});

		expect(series[0]).toMatchObject({ lowStock: 0, outOfStock: 0 });
	});
});
