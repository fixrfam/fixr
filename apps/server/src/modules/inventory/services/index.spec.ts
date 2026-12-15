import { createId } from "@paralleldrive/cuid2";
import { afterEach, describe, expect, it, vi } from "vitest";
import { asReply, createFakeReply } from "@/test/helpers/fake-reply";

const { repo, partsRepo } = vi.hoisted(() => ({
	repo: {
		queryPartOfCompany: vi.fn(
			async (): Promise<{ id: string } | null> => ({ id: "PART" })
		),
		queryEmployeeId: vi.fn(async (): Promise<string | null> => "EMPLOYEE"),
		queryStockForUpdate: vi.fn(async (): Promise<number | null> => 10),
		move: vi.fn(
			async (
				_tx: unknown,
				input: { type: string; quantity: number; reason?: string | null }
			) => ({
				id: "MOVEMENT",
				type: input.type,
				quantity: input.quantity,
				balanceAfter: 10 + input.quantity,
				reason: input.reason ?? null,
			})
		),
		queryServiceOrderForUpdate: vi.fn(),
		queryPendingPartLines: vi.fn(async (): Promise<unknown[]> => []),
	},
	partsRepo: { queryPartById: vi.fn(async () => ({ id: "PART", stock: 15 })) },
}));

vi.mock("../repositories", () => ({
	InventoryRepository: repo,
	stockMovementsListJoins: [],
	stockMovementsListSelect: {},
}));
vi.mock("../../parts/repositories", () => ({ PartsRepository: partsRepo }));
vi.mock("../../../core/lib/transaction", () => ({
	inTransaction: (work: (tx: unknown) => unknown) => work("TX"),
}));

const { InventoryService } = await import(".");

const companyId = createId();
const userJwt = {
	id: createId(),
	email: "a@fixr.test",
	displayName: null,
	avatarUrl: null,
	profileType: "employee" as const,
	createdAt: new Date(),
	company: {
		id: companyId,
		name: "Fixr",
		subdomain: "fixr",
		role: "warehouse" as const,
	},
};

afterEach(() => {
	vi.clearAllMocks();
});

function adjust(
	data: Parameters<typeof InventoryService.adjustStock>[0]["data"]
) {
	const reply = createFakeReply();
	const done = InventoryService.adjustStock({
		userJwt,
		subdomain: "fixr",
		partId: "PART",
		data,
		response: asReply(reply),
	});
	return { reply, done };
}

describe("InventoryService.adjustStock", () => {
	it("records an entry as a positive movement, by the caller's employee", async () => {
		const { reply, done } = adjust({
			type: "manual_entry",
			quantity: 5,
			reason: "Compra",
		});
		await done;

		expect(repo.move).toHaveBeenCalledWith("TX", {
			partId: "PART",
			type: "manual_entry",
			quantity: 5,
			reason: "Compra",
			employeeId: "EMPLOYEE",
		});
		expect(reply.state.body).toMatchObject({
			code: "adjust_part_stock_success",
			data: { stock: 15, movement: { type: "manual_entry", quantity: 5 } },
		});
	});

	it("records an exit as a negative movement", async () => {
		await adjust({ type: "manual_exit", quantity: 2 }).done;

		expect(repo.move).toHaveBeenCalledWith(
			"TX",
			expect.objectContaining({ type: "manual_exit", quantity: -2 })
		);
	});

	it("turns the counted stock of a correction into the difference", async () => {
		await adjust({ type: "correction", countedStock: 7 }).done;

		expect(repo.queryStockForUpdate).toHaveBeenCalledWith("TX", "PART");
		expect(repo.move).toHaveBeenCalledWith(
			"TX",
			expect.objectContaining({ type: "correction", quantity: -3 })
		);
	});

	it("refuses a correction that changes nothing", async () => {
		await expect(
			adjust({ type: "correction", countedStock: 10 }).done
		).rejects.toMatchObject({ code: "stock_correction_unchanged" });
		expect(repo.move).not.toHaveBeenCalled();
	});

	it.each([
		[4, "manual_entry", 4],
		[-3, "manual_exit", -3],
	])("still accepts the older { delta: %i } body", async (delta, type, quantity) => {
		await adjust({ delta }).done;

		expect(repo.move).toHaveBeenCalledWith(
			"TX",
			expect.objectContaining({ type, quantity })
		);
	});

	it("refuses an exit that would leave the stock below zero", async () => {
		repo.move.mockResolvedValueOnce(null as never);

		await expect(
			adjust({ type: "manual_exit", quantity: 50 }).done
		).rejects.toMatchObject({ code: "part_stock_insufficient" });
	});

	it("reports another tenant's part as not found", async () => {
		repo.queryPartOfCompany.mockResolvedValueOnce(null);

		await expect(
			adjust({ type: "manual_entry", quantity: 1 }).done
		).rejects.toMatchObject({ code: "part_not_found" });
		expect(repo.move).not.toHaveBeenCalled();
	});
});

describe("InventoryService.consumeServiceOrder", () => {
	const call = () =>
		InventoryService.consumeServiceOrder({
			userJwt,
			subdomain: "fixr",
			serviceOrderId: "SO",
			response: asReply(createFakeReply()),
		});

	it("refuses an order that isn't approved yet", async () => {
		repo.queryServiceOrderForUpdate.mockResolvedValueOnce({
			id: "SO",
			status: "waiting_approval",
		});

		await expect(call()).rejects.toMatchObject({
			code: "service_order_not_approved",
		});
		expect(repo.queryPendingPartLines).not.toHaveBeenCalled();
	});

	it("reports another tenant's order as not found", async () => {
		repo.queryServiceOrderForUpdate.mockResolvedValueOnce(null);

		await expect(call()).rejects.toMatchObject({
			code: "service_order_not_found",
		});
	});
});
