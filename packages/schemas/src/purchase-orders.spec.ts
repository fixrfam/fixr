import { createId } from "@paralleldrive/cuid2";
import { describe, expect, it } from "vitest";
import {
	createPurchaseOrderSchema,
	getOpenPurchaseOrdersQuerySchema,
	patchPurchaseOrderSchema,
	receivePurchaseOrderSchema,
} from "./purchase-orders";

const item = () => ({ partId: createId(), quantity: 2 });

describe("createPurchaseOrderSchema", () => {
	it("accepts lines with and without a unit cost", () => {
		const result = createPurchaseOrderSchema.safeParse({
			supplierId: createId(),
			items: [item(), { ...item(), unitCost: 0 }],
		});

		expect(result.success).toBe(true);
	});

	it.each([
		["no line", []],
		["a zero quantity", [{ ...item(), quantity: 0 }]],
		["a fraction of a unit", [{ ...item(), quantity: 1.5 }]],
		["a negative cost", [{ ...item(), unitCost: -1 }]],
	])("refuses %s", (_label, items) => {
		const result = createPurchaseOrderSchema.safeParse({
			supplierId: createId(),
			items,
		});

		expect(result.success).toBe(false);
	});

	it("refuses the same part twice", () => {
		const line = item();

		const result = createPurchaseOrderSchema.safeParse({
			supplierId: createId(),
			items: [line, line],
		});

		expect(result.success).toBe(false);
	});
});

describe("patchPurchaseOrderSchema", () => {
	it("accepts notes alone, but not an empty list of lines", () => {
		expect(patchPurchaseOrderSchema.safeParse({ notes: null }).success).toBe(
			true
		);
		expect(patchPurchaseOrderSchema.safeParse({ items: [] }).success).toBe(
			false
		);
	});
});

describe("receivePurchaseOrderSchema", () => {
	const line = { itemId: createId(), quantity: 2 };

	it("accepts the lines that arrived, with a note", () => {
		const result = receivePurchaseOrderSchema.safeParse({
			items: [line],
			note: "4 missing",
		});

		expect(result.success).toBe(true);
	});

	it.each([
		["no line", []],
		["the same line twice", [line, line]],
		["a line with nothing", [{ ...line, quantity: 0 }]],
	])("refuses %s", (_case, items) => {
		expect(receivePurchaseOrderSchema.safeParse({ items }).success).toBe(false);
	});
});

describe("getOpenPurchaseOrdersQuerySchema", () => {
	it("splits the comma separated part ids, refusing none", () => {
		expect(
			getOpenPurchaseOrdersQuerySchema.parse({ partIds: "abc,def" }).partIds
		).toEqual(["abc", "def"]);
		expect(
			getOpenPurchaseOrdersQuerySchema.safeParse({ partIds: "" }).success
		).toBe(false);
	});
});
