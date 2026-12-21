import type { Transaction } from "@fixr/db/connection";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EventBus } from "../../../core/events/bus";

const { repo } = vi.hoisted(() => ({
	repo: {
		move: vi.fn(async (_tx: unknown, input: { quantity: number }) => ({
			id: "MOVEMENT",
			balanceAfter: 10 + input.quantity,
		})),
		queryPendingPartLines: vi.fn(
			async (): Promise<
				{ id: string; partId: string | null; quantity: number }[]
			> => []
		),
	},
}));
vi.mock("../repositories", () => ({ InventoryRepository: repo }));

const { registerInventoryEffects } = await import(".");

const tx = "TX" as unknown as Transaction;

afterEach(() => {
	vi.clearAllMocks();
});

function bus() {
	const instance = new EventBus();
	registerInventoryEffects(instance);
	return instance;
}

const statusChange = {
	serviceOrderId: "so",
	companyId: "co",
	deviceId: "dv",
	employeeId: "em",
};

describe("inventory effects", () => {
	it("records the units a part was created with as its first movement", async () => {
		await bus().emit(tx, "part.created", {
			partId: "pt",
			companyId: "co",
			initialStock: 6,
			employeeId: "em",
		});

		expect(repo.move).toHaveBeenCalledWith(tx, {
			partId: "pt",
			type: "manual_entry",
			quantity: 6,
			employeeId: "em",
		});
	});

	it("records nothing for a part created without units", async () => {
		await bus().emit(tx, "part.created", {
			partId: "pt",
			companyId: "co",
			initialStock: 0,
			employeeId: null,
		});

		expect(repo.move).not.toHaveBeenCalled();
	});

	it("takes the order's part lines from the stock when it is approved", async () => {
		repo.queryPendingPartLines.mockResolvedValueOnce([
			{ id: "line-1", partId: "pt-1", quantity: 2 },
			{ id: "line-2", partId: "pt-2", quantity: 1 },
		]);

		await bus().emit(tx, "serviceOrder.statusChanged", {
			...statusChange,
			from: "waiting_approval",
			to: "approved",
		});

		expect(repo.move).toHaveBeenCalledTimes(2);
		expect(repo.move).toHaveBeenCalledWith(tx, {
			partId: "pt-1",
			type: "service_order",
			quantity: -2,
			employeeId: "em",
			serviceOrderItemId: "line-1",
		});
	});

	it("leaves a line short instead of failing when there isn't enough stock", async () => {
		repo.queryPendingPartLines.mockResolvedValueOnce([
			{ id: "line-1", partId: "pt-1", quantity: 50 },
		]);
		repo.move.mockResolvedValueOnce(null as never);

		await expect(
			bus().emit(tx, "serviceOrder.statusChanged", {
				...statusChange,
				from: "waiting_approval",
				to: "approved",
			})
		).resolves.toBeUndefined();
	});

	it("also takes the parts when the order skips straight past approval", async () => {
		await bus().emit(tx, "serviceOrder.statusChanged", {
			...statusChange,
			from: "diagnosing",
			to: "fixing",
		});

		expect(repo.queryPendingPartLines).toHaveBeenCalledWith(tx, "so");
	});

	it("puts the received lines into the stock, in part order", async () => {
		await bus().emit(tx, "purchaseOrder.received", {
			purchaseOrderId: "po",
			companyId: "co",
			employeeId: "em",
			lines: [
				{ purchaseOrderItemId: "line-2", partId: "pt-2", quantity: 1 },
				{ purchaseOrderItemId: "line-1", partId: "pt-1", quantity: 4 },
			],
		});

		expect(repo.move.mock.calls.map(([, input]) => input)).toEqual([
			{
				partId: "pt-1",
				type: "purchase_order",
				quantity: 4,
				employeeId: "em",
				purchaseOrderItemId: "line-1",
			},
			{
				partId: "pt-2",
				type: "purchase_order",
				quantity: 1,
				employeeId: "em",
				purchaseOrderItemId: "line-2",
			},
		]);
	});

	it("fails the whole receipt when a part is gone", async () => {
		repo.move.mockResolvedValueOnce(null as never);

		await expect(
			bus().emit(tx, "purchaseOrder.received", {
				purchaseOrderId: "po",
				companyId: "co",
				employeeId: null,
				lines: [{ purchaseOrderItemId: "line-1", partId: "pt-1", quantity: 1 }],
			})
		).rejects.toThrow();
	});

	it("does nothing on moves before approval or after it", async () => {
		await bus().emit(tx, "serviceOrder.statusChanged", {
			...statusChange,
			from: "pending",
			to: "diagnosing",
		});
		await bus().emit(tx, "serviceOrder.statusChanged", {
			...statusChange,
			from: "approved",
			to: "fixing",
		});

		expect(repo.queryPendingPartLines).not.toHaveBeenCalled();
	});
});
