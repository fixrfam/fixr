import { createTranslator } from "@fixr/i18n";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeJwt, setSessionCookie } from "@/test/jwt";
import "@/test/mocks";
import { purchaseOrder, servePurchaseOrders } from "@/test/msw/purchase-orders";
import { renderWithQuery as render } from "@/test/query";
import { PurchaseOrderForm } from "./purchase-order-form";

const { t } = createTranslator("pt-BR");

beforeEach(() => {
	setSessionCookie(fakeJwt());
});

describe("PurchaseOrderForm", () => {
	it("asks for a supplier and at least one part", async () => {
		render(<PurchaseOrderForm onSuccess={vi.fn()} />);

		await userEvent.click(
			screen.getByRole("button", { name: t("purchaseOrders.form.save") })
		);

		expect(
			await screen.findByText(t("validation.purchaseOrder.supplierRequired"))
		).toBeInTheDocument();
		expect(
			screen.getByText(t("validation.purchaseOrder.itemsRequired"))
		).toBeInTheDocument();
	});

	it("saves the lines of a draft", async () => {
		const order = purchaseOrder({ status: "draft" });
		const writes = servePurchaseOrders("fixr", [order]);
		const onSuccess = vi.fn();
		render(<PurchaseOrderForm onSuccess={onSuccess} order={order} />);

		const quantity = screen.getByLabelText(
			t("purchaseOrders.form.quantityOf", { name: "Tela A20" })
		);
		await userEvent.clear(quantity);
		await userEvent.type(quantity, "12");
		await userEvent.click(
			screen.getByRole("button", { name: t("purchaseOrders.form.save") })
		);

		await waitFor(() => expect(onSuccess).toHaveBeenCalledWith("order1"));
		expect(writes[0]).toMatchObject({
			method: "PATCH",
			body: { items: [{ partId: "part1", quantity: 12, unitCost: 25 }] },
		});
	});
});
