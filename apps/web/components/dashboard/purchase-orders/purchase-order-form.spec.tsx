import { createTranslator } from "@fixr/i18n";
import { mockParts, mockSuppliers } from "@fixr/mock";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeJwt, setSessionCookie } from "@/test/jwt";
import "@/test/mocks";
import { serveInventory } from "@/test/msw/inventory";
import { purchaseOrder, servePurchaseOrders } from "@/test/msw/purchase-orders";
import { renderWithQuery as render } from "@/test/query";
import { PurchaseOrderForm } from "./purchase-order-form";

const { t } = createTranslator("pt-BR");

beforeEach(() => {
	setSessionCookie(fakeJwt());
});

describe("PurchaseOrderForm", () => {
	it("asks for at least one part", async () => {
		render(<PurchaseOrderForm onSuccess={vi.fn()} />);

		await userEvent.click(
			screen.getByRole("button", { name: t("purchaseOrders.form.save") })
		);

		expect(
			await screen.findByText(t("validation.purchaseOrder.itemsRequired"))
		).toBeInTheDocument();
	});

	it("takes the supplier and the cost from the parts", async () => {
		const [first, other] = [mockSuppliers[0]!, mockSuppliers[1]!];
		const part = (id: string, name: string, supplier: typeof first) => ({
			...mockParts[0]!,
			id,
			name,
			costPrice: 30,
			supplierId: supplier.id,
			supplier: { id: supplier.id, name: supplier.name },
		});
		serveInventory("fixr", {
			parts: [
				part("part1", "Tela A20", first),
				part("part2", "Bateria", other),
			],
			services: [],
			suppliers: [...mockSuppliers],
		});
		const writes = servePurchaseOrders("fixr", []);
		const onSuccess = vi.fn();
		render(<PurchaseOrderForm onSuccess={onSuccess} />);

		await userEvent.click(screen.getByText(t("purchaseOrders.form.addPart")));
		await userEvent.click(await screen.findByText("Tela A20"));

		expect(
			screen.getByText(t("purchaseOrders.form.supplier", { name: first.name }))
		).toBeInTheDocument();
		// The other supplier's part is no longer on offer.
		await waitFor(() =>
			expect(screen.queryByText("Bateria")).not.toBeInTheDocument()
		);
		await userEvent.keyboard("{Escape}");
		await userEvent.click(
			screen.getByRole("button", { name: t("purchaseOrders.form.save") })
		);

		await waitFor(() => expect(onSuccess).toHaveBeenCalledWith("created1"));
		expect(writes[0]?.body).toEqual({
			supplierId: first.id,
			notes: "",
			items: [{ partId: "part1", quantity: 1 }],
		});
	});

	it("saves the lines of a draft", async () => {
		const order = purchaseOrder({ status: "draft" });
		const writes = servePurchaseOrders("fixr", [order]);
		const onSuccess = vi.fn();
		render(<PurchaseOrderForm onSuccess={onSuccess} order={order} />);

		const quantity = screen.getByLabelText(t("purchaseOrders.form.quantity"));
		await userEvent.clear(quantity);
		await userEvent.type(quantity, "12");
		await userEvent.click(
			screen.getByRole("button", { name: t("purchaseOrders.form.save") })
		);

		await waitFor(() => expect(onSuccess).toHaveBeenCalledWith("order1"));
		expect(writes[0]).toMatchObject({
			method: "PATCH",
			body: { items: [{ partId: "part1", quantity: 12 }] },
		});
	});
});
