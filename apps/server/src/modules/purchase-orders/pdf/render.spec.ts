import { describe, expect, it } from "vitest";
import { purchaseOrderFileName, renderPurchaseOrderPdf } from "./render";
import type { PurchaseOrderPdfData } from "./types";

const data: PurchaseOrderPdfData = {
	number: 12,
	createdAt: new Date("2026-12-01T12:00:00Z"),
	notes: "Entregar até sexta.",
	company: {
		name: "Assistência Alfa",
		cnpj: "12345678000190",
		address: null,
		email: "contato@alfa.dev",
		phone: "1134567890",
		website: null,
		logo: null,
	},
	supplier: {
		name: "Distribuidora X",
		cnpj: "11222333000181",
		contact: "Renata",
		email: "compras@x.dev",
		phone: "11998765432",
	},
	items: Array.from({ length: 40 }, (_, i) => ({
		sku: `SKU-${i}`,
		name: `Peça ${i}`,
		quantity: 2,
		unitCost: 10,
	})),
	total: 800,
};

describe("renderPurchaseOrderPdf", () => {
	it.each([
		"pt-BR",
		"en",
	] as const)("renders a multi-page PDF in %s", async (locale) => {
		const pdf = await renderPurchaseOrderPdf(data, locale);

		expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
		expect(
			(pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length
		).toBeGreaterThan(1);
	});

	it("names the file after the order number", () => {
		expect(purchaseOrderFileName(12, "pt-BR")).toContain("0012.pdf");
	});
});
