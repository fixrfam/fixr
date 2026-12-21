import { createTranslator } from "@fixr/i18n";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeJwt, setSessionCookie } from "@/test/jwt";
import { toast } from "@/test/mocks";
import { purchaseOrder, servePurchaseOrders } from "@/test/msw/purchase-orders";
import { renderWithQuery as render } from "@/test/query";
import { PurchaseOrderActions } from "./purchase-order-actions";

// jsdom has no matchMedia: render the desktop dialog.
vi.mock("@/lib/hooks/use-media-query", () => ({ useMediaQuery: () => true }));

const { t } = createTranslator("pt-BR");
const path = "/companies/fixr/purchase-orders/order1";

const button = (name: string) => screen.getByRole("button", { name });
const queryButton = (name: string) => screen.queryByRole("button", { name });

beforeEach(() => {
	setSessionCookie(fakeJwt());
	vi.clearAllMocks();
});

describe("PurchaseOrderActions", () => {
	it("offers only what the status allows", () => {
		render(
			<PurchaseOrderActions order={purchaseOrder({ status: "received" })} />
		);

		expect(button(t("purchaseOrders.actions.downloadPdf"))).toBeInTheDocument();
		for (const action of ["send", "receive", "cancel"] as const) {
			expect(
				queryButton(t(`purchaseOrders.actions.${action}`))
			).not.toBeInTheDocument();
		}
	});

	it("receives what arrived, refusing more than is missing", async () => {
		const writes = servePurchaseOrders("fixr", [purchaseOrder()]);
		render(<PurchaseOrderActions order={purchaseOrder()} />);

		await userEvent.click(button(t("purchaseOrders.actions.receive")));
		const input = screen.getByLabelText(
			t("purchaseOrders.receive.quantityOf", { name: "Tela A20" })
		);
		expect(input).toHaveValue(4);

		await userEvent.clear(input);
		await userEvent.type(input, "5");
		expect(button(t("purchaseOrders.receive.submit"))).toBeDisabled();

		await userEvent.clear(input);
		await userEvent.type(input, "3");
		await userEvent.click(button(t("purchaseOrders.receive.submit")));

		await waitFor(() => expect(toast.success).toHaveBeenCalled());
		expect(writes).toEqual([
			{
				method: "POST",
				path: `${path}/receipts`,
				body: { items: [{ itemId: "item1", quantity: 3 }] },
			},
		]);
	});

	it("sends a draft to the supplier", async () => {
		const writes = servePurchaseOrders("fixr", [purchaseOrder()]);
		render(<PurchaseOrderActions order={purchaseOrder({ status: "draft" })} />);

		await userEvent.click(button(t("purchaseOrders.actions.send")));
		await userEvent.click(button(t("purchaseOrders.send.submit")));

		await waitFor(() => expect(toast.success).toHaveBeenCalled());
		expect(writes[0]?.path).toBe(`${path}/send`);
	});

	it("cancels with the reason", async () => {
		const writes = servePurchaseOrders("fixr", [purchaseOrder()]);
		render(<PurchaseOrderActions order={purchaseOrder()} />);

		await userEvent.click(button(t("purchaseOrders.actions.cancel")));
		await userEvent.type(
			screen.getByLabelText(t("purchaseOrders.cancel.noteLabel")),
			"Preço errado"
		);
		await userEvent.click(button(t("purchaseOrders.cancel.submit")));

		await waitFor(() => expect(toast.success).toHaveBeenCalled());
		expect(writes[0]).toMatchObject({
			path: `${path}/cancel`,
			body: { note: "Preço errado" },
		});
	});
});
