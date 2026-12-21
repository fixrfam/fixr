// First: the mocks have to be registered before the components load.
import "@/test/mocks";
import { createTranslator } from "@fixr/i18n";
import { mockParts, mockSuppliers } from "@fixr/mock";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PartsTable } from "@/components/dashboard/parts";
import { fakeJwt, setSessionCookie } from "@/test/jwt";
import { navigation } from "@/test/mocks";
import { serveInventory } from "@/test/msw/inventory";
import { purchaseOrder, servePurchaseOrders } from "@/test/msw/purchase-orders";
import { renderWithQuery as render } from "@/test/query";
import { NewPurchaseOrder } from "./new-purchase-order";

const { t } = createTranslator("pt-BR");
const part = {
	...mockParts[0]!,
	id: "part1",
	name: "Tela A20",
	supplier: { id: mockSuppliers[0]!.id, name: mockSuppliers[0]!.name },
};

beforeEach(() => {
	setSessionCookie(fakeJwt());
	navigation.searchParams = new URLSearchParams();
	serveInventory("fixr", {
		parts: [part],
		services: [],
		suppliers: [...mockSuppliers],
	});
});

describe("ordering from the inventory", () => {
	it("shows the open orders of each part and offers to order it", async () => {
		servePurchaseOrders("fixr", [purchaseOrder()]);
		render(<PartsTable variant="stock" />);

		expect(await screen.findByRole("link", { name: "#0007" })).toHaveAttribute(
			"href",
			"/dashboard/fixr/inventory/purchase-orders/order1"
		);
		expect(
			screen.getByRole("link", {
				name: t("parts.table.orderLabel", { name: "Tela A20" }),
			})
		).toHaveAttribute(
			"href",
			"/dashboard/fixr/inventory/purchase-orders/new?partId=part1"
		);
	});

	it("starts a new order with the part from the URL", async () => {
		navigation.searchParams = new URLSearchParams("partId=part1");
		render(<NewPurchaseOrder onSuccess={vi.fn()} />);

		expect(await screen.findByText("Tela A20")).toBeInTheDocument();
		expect(
			screen.getByLabelText(t("purchaseOrders.form.quantity"))
		).toHaveValue(1);
		expect(
			screen.getByText(
				t("purchaseOrders.form.supplier", { name: part.supplier.name })
			)
		).toBeInTheDocument();
	});
});
