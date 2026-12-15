import { createTranslator } from "@fixr/i18n";
import { mockParts, mockSuppliers } from "@fixr/mock";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
	InventoryTrendDay,
	StockMovement,
} from "@/lib/services/inventory";
import { fakeJwt, setSessionCookie } from "@/test/jwt";
import "@/test/mocks";
import { serveInventory } from "@/test/msw/inventory";
import { renderWithQuery as render } from "@/test/query";
import { InventorySummary } from "./inventory-summary";
import { StockHistoryDialog } from "./stock-history-dialog";

// jsdom has no matchMedia: render the desktop dialog.
vi.mock("@/lib/hooks/use-media-query", () => ({ useMediaQuery: () => true }));

const { t } = createTranslator("pt-BR");
const part = mockParts[0]!;

function movement(overrides: Partial<StockMovement>): StockMovement {
	return {
		id: "mov-1",
		type: "manual_entry",
		quantity: 5,
		balanceAfter: 8,
		reason: null,
		createdAt: "2026-12-10T14:00:00.000Z",
		part: { id: part.id, sku: part.sku, name: part.name },
		employee: { id: "emp-1", name: "Ana" },
		serviceOrder: null,
		purchaseOrder: null,
		...overrides,
	};
}

beforeEach(() => {
	setSessionCookie(fakeJwt());
});

describe("InventorySummary", () => {
	const lowPart = {
		...part,
		id: "p1",
		name: "Tela A20",
		stock: 2,
		minStock: 3,
		costPrice: 10,
	};
	const emptyPart = {
		...part,
		id: "p2",
		name: "Bateria",
		stock: 0,
		minStock: 0,
		costPrice: 50,
	};
	const okPart = {
		...part,
		id: "p3",
		name: "Placa",
		stock: 4,
		minStock: 1,
		costPrice: 25,
	};

	const day = (
		date: string,
		values: Partial<InventoryTrendDay> = {}
	): InventoryTrendDay => ({
		date,
		value: 120,
		entries: 0,
		exits: 0,
		lowStock: 1,
		outOfStock: 1,
		...values,
	});

	function serve(
		overrides: Partial<NonNullable<Parameters<typeof serveInventory>[1]>> = {}
	) {
		serveInventory("fixr", {
			parts: [lowPart, emptyPart, okPart],
			services: [],
			suppliers: [...mockSuppliers],
			...overrides,
		});
	}

	/** The skeleton keeps a sample copy around: read the card that has the data. */
	async function card(label: string, text: string | RegExp) {
		const value = await screen.findByText(text, undefined, { timeout: 5000 });
		const found = value.closest("[data-slot=card]") as HTMLElement;
		// Throws when the value isn't on the card with that label.
		within(found).getByText(label);
		return found;
	}

	it("values the stock at cost and compares it with 30 days ago", async () => {
		serve({
			daily: [
				day("2026-11-16", { value: 100 }),
				day("2026-12-15", { value: 120 }),
			],
		});
		render(<InventorySummary />);

		const value = await card(t("inventory.summary.totalValue"), /120,00/);
		expect(within(value).getByText("+20%")).toBeInTheDocument();
		expect(
			within(value).getByText(t("inventory.summary.comparedTo"), {
				exact: false,
			})
		).toBeInTheDocument();
	});

	it("says when nothing changed in the period", async () => {
		serve();
		render(<InventorySummary />);

		const value = await card(t("inventory.summary.totalValue"), /120,00/);
		expect(
			within(value).getByText(t("inventory.summary.noChange"))
		).toBeInTheDocument();
	});

	it("counts the parts below their minimum and names the most urgent", async () => {
		serve({
			daily: [day("2026-11-16", { lowStock: 0 }), day("2026-12-15")],
		});
		render(<InventorySummary />);

		const low = await card(
			t("inventory.summary.lowStock"),
			t("inventory.summary.mostUrgent", { name: "Tela A20", stock: 2, min: 3 })
		);
		// One more low part than 30 days ago: bad news.
		expect(within(low).getByText("+1")).toHaveClass("text-red-600");
	});

	it("tells how many orders wait for a part that ran out", async () => {
		serve({ ordersWaitingParts: 2 });
		render(<InventorySummary />);

		await card(
			t("inventory.summary.outOfStock"),
			t("inventory.summary.ordersWaiting", { count: 2 })
		);
	});

	it("adds up the units in and out of the period", async () => {
		serve({
			daily: [
				day("2026-12-13", { entries: 5, exits: 1 }),
				day("2026-12-14", { entries: 1, exits: 3 }),
			],
		});
		render(<InventorySummary />);

		await card(
			t("inventory.summary.movements"),
			`${t("inventory.summary.entries", { count: 6 })} · ${t(
				"inventory.summary.exits",
				{ count: 4 }
			)}`
		);
	});
});

describe("StockHistoryDialog", () => {
	async function open() {
		const user = userEvent.setup();
		render(<StockHistoryDialog part={part} />);
		await user.click(
			screen.getByRole("button", {
				name: t("inventory.history.triggerLabel", { name: part.name }),
			})
		);
		return user;
	}

	it("lists the part's movements with who made them and why", async () => {
		serveInventory("fixr", {
			parts: [part],
			services: [],
			suppliers: [],
			movements: [
				movement({
					id: "mov-2",
					type: "service_order",
					quantity: -2,
					balanceAfter: 6,
					employee: null,
					serviceOrder: { id: "so-1", number: 42 },
				}),
				movement({ reason: "Compra no balcão" }),
			],
		});

		await open();

		expect(
			await screen.findByText(t("inventory.movementTypes.service_order"))
		).toBeInTheDocument();
		expect(screen.getByText("-2")).toBeInTheDocument();
		expect(screen.getByText(t("inventory.history.system"))).toBeInTheDocument();
		expect(
			screen.getByRole("link", {
				name: t("inventory.history.serviceOrder", { number: 42 }),
			})
		).toHaveAttribute("href", "/dashboard/fixr/service-orders/so-1");
		expect(screen.getByText("+5")).toBeInTheDocument();
		expect(screen.getByText("Compra no balcão")).toBeInTheDocument();
		expect(screen.getByText("Ana")).toBeInTheDocument();
	});

	it("loads older movements on request", async () => {
		serveInventory("fixr", {
			parts: [part],
			services: [],
			suppliers: [],
			movements: Array.from({ length: 12 }, (_, index) =>
				movement({ id: `mov-${index}`, balanceAfter: 100 - index })
			),
		});

		const user = await open();
		const more = await screen.findByRole("button", {
			name: t("inventory.history.loadMore"),
		});
		expect(screen.getAllByText("+5")).toHaveLength(10);

		await user.click(more);

		expect(await screen.findAllByText("+5")).toHaveLength(12);
		expect(
			screen.queryByRole("button", { name: t("inventory.history.loadMore") })
		).not.toBeInTheDocument();
	});

	it("says when the part has no movements yet", async () => {
		serveInventory("fixr", { parts: [part], services: [], suppliers: [] });

		await open();

		expect(
			await screen.findByText(t("inventory.history.empty"))
		).toBeInTheDocument();
	});
});
