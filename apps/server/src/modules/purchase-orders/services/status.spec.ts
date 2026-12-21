import { purchaseOrderStatusValues } from "@fixr/db/schema";
import { describe, expect, it } from "vitest";
import { canTransition } from "./status";

describe("canTransition", () => {
	it("cancels only what hasn't been shipped or received", () => {
		const cancellable = purchaseOrderStatusValues.filter((status) =>
			canTransition(status, "cancelled")
		);

		expect(cancellable).toEqual(["draft", "sent", "confirmed"]);
	});

	it("receives only an order that was sent", () => {
		const receivable = purchaseOrderStatusValues.filter((status) =>
			canTransition(status, "received")
		);

		expect(receivable).toEqual([
			"sent",
			"confirmed",
			"shipped",
			"partially_received",
		]);
	});

	it.each([
		"received",
		"refused",
		"cancelled",
	] as const)("leaves a %s order where it is", (from) => {
		for (const to of purchaseOrderStatusValues) {
			expect(canTransition(from, to)).toBe(false);
		}
	});
});
