import { createTranslator } from "@fixr/i18n";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeJwt, setSessionCookie } from "@/test/jwt";
import { router } from "@/test/mocks";
import { purchaseOrder, servePurchaseOrders } from "@/test/msw/purchase-orders";
import { renderWithQuery as render } from "@/test/query";
import { PurchaseOrderDetails } from "./purchase-order-details";
import { PurchaseOrdersTable } from "./purchase-orders-table";

const { t } = createTranslator("pt-BR");

beforeEach(() => {
	setSessionCookie(fakeJwt());
	vi.clearAllMocks();
});

describe("PurchaseOrdersTable", () => {
	it("lists the orders and opens the one clicked", async () => {
		servePurchaseOrders("fixr", [purchaseOrder()]);
		render(<PurchaseOrdersTable />);

		await userEvent.click(await screen.findByText("Peças BR"));

		expect(screen.getByText("#0007")).toBeInTheDocument();
		expect(router.push).toHaveBeenCalledWith(
			"/dashboard/fixr/inventory/purchase-orders/order1"
		);
	});
});

describe("PurchaseOrderDetails", () => {
	it("shows what arrived of each line and who did what", () => {
		render(<PurchaseOrderDetails order={purchaseOrder()} />);

		expect(
			screen.getByText(
				t("purchaseOrders.detail.received", { received: 6, quantity: 10 })
			)
		).toBeInTheDocument();
		expect(screen.getByText("Ana", { exact: false })).toBeInTheDocument();
		expect(
			screen.getByText(
				t("purchaseOrders.detail.sentTo", { email: "vendas@pecas.test" })
			)
		).toBeInTheDocument();
	});

	it("flags lines that can't arrive, and hides receipts on a draft", () => {
		const order = purchaseOrder();
		render(
			<PurchaseOrderDetails
				order={{
					...order,
					status: "draft",
					origin: "low_stock",
					items: [{ ...order.items[0]!, partId: null, unavailable: true }],
				}}
			/>
		);

		expect(
			screen.getByText(t("purchaseOrders.detail.deletedPart"))
		).toBeInTheDocument();
		expect(
			screen.getByText(t("purchaseOrders.detail.unavailable"))
		).toBeInTheDocument();
		expect(
			screen.getByText(t("purchaseOrders.detail.lowStockOrigin"))
		).toBeInTheDocument();
		expect(
			screen.queryByText(
				t("purchaseOrders.detail.received", { received: 6, quantity: 10 })
			)
		).not.toBeInTheDocument();
	});
});
