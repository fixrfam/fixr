import { describe, expect, it } from "vitest";
import {
	getStockMovementsQuerySchema,
	stockAdjustmentRequestSchema,
	stockAdjustmentSchema,
} from "./inventory";
import { issuePaths } from "./test-utils";

describe("stockAdjustmentSchema", () => {
	it.each([
		{ type: "manual_entry", quantity: 5, reason: "Compra" },
		{ type: "manual_exit", quantity: 1 },
		{ type: "correction", countedStock: 0 },
	])("accepts %o", (body) => {
		expect(stockAdjustmentSchema.safeParse(body).success).toBe(true);
	});

	it("refuses a zero or negative quantity: the type gives the direction", () => {
		for (const quantity of [0, -2]) {
			expect(
				issuePaths(stockAdjustmentSchema, { type: "manual_exit", quantity })
			).toContain("quantity");
		}
	});

	it("refuses a fractional quantity", () => {
		expect(
			issuePaths(stockAdjustmentSchema, { type: "manual_entry", quantity: 1.5 })
		).toContain("quantity");
	});

	it("refuses a negative counted stock", () => {
		expect(
			issuePaths(stockAdjustmentSchema, {
				type: "correction",
				countedStock: -1,
			})
		).toContain("countedStock");
	});

	it("refuses a reason over 255 characters", () => {
		expect(
			issuePaths(stockAdjustmentSchema, {
				type: "manual_entry",
				quantity: 1,
				reason: "a".repeat(256),
			})
		).toContain("reason");
	});

	it("doesn't take movement types that only the system records", () => {
		expect(
			stockAdjustmentSchema.safeParse({ type: "service_order", quantity: 1 })
				.success
		).toBe(false);
	});
});

describe("stockAdjustmentRequestSchema", () => {
	it("still accepts the older signed { delta } body", () => {
		expect(stockAdjustmentRequestSchema.safeParse({ delta: -2 }).success).toBe(
			true
		);
		expect(stockAdjustmentRequestSchema.safeParse({ delta: 0 }).success).toBe(
			false
		);
	});
});

describe("getStockMovementsQuerySchema", () => {
	it("coerces the page and takes optional part and type filters", () => {
		const result = getStockMovementsQuerySchema.safeParse({
			page: "2",
			type: "correction",
		});
		expect(result.success && result.data.page).toBe(2);
	});

	it("refuses an unknown type", () => {
		expect(
			issuePaths(getStockMovementsQuerySchema, { page: "1", type: "gift" })
		).toContain("type");
	});
});
