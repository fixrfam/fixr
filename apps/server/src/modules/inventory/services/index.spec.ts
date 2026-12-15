import { createId } from "@paralleldrive/cuid2";
import { afterEach, describe, expect, it, vi } from "vitest";
import { asReply, createFakeReply } from "@/test/helpers/fake-reply";

const { repo, partsRepo, pagination } = vi.hoisted(() => ({
	pagination: {
		getPaginatedRecords: vi.fn(async (): Promise<unknown[]> => []),
		getPaginatedCount: vi.fn(async () => 0),
	},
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
		queryPendingPartLines: vi.fn(
			async (): Promise<
				{ id: string; partId: string | null; quantity: number }[]
			> => []
		),
		buildMovementsFilter: vi.fn(() => "FILTER"),
		movementsOrder: vi.fn(() => ["ORDER"]),
		querySummary: vi.fn(async () => ({
			lowStock: 2,
			outOfStock: 1,
			totalValue: 300,
			totalParts: 8,
		})),
		queryMovementsSince: vi.fn(async () => []),
		queryStockLevels: vi.fn(async () => []),
		queryLowestParts: vi.fn(async () => [
			{ id: "P1", name: "Tela", stock: 1, minStock: 4 },
		]),
		queryOrdersWaitingParts: vi.fn(async () => 2),
	},
	partsRepo: { queryPartById: vi.fn(async () => ({ id: "PART", stock: 15 })) },
}));

vi.mock("../repositories", () => ({
	InventoryRepository: repo,
	stockMovementsListJoins: [],
	stockMovementsListSelect: {},
}));
vi.mock("../../parts/repositories", () => ({ PartsRepository: partsRepo }));
vi.mock("../../../core/lib/pagination", async (importOriginal) => ({
	...(await importOriginal<object>()),
	...pagination,
}));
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

describe("InventoryService company scope", () => {
	it("refuses a caller without a company", async () => {
		await expect(
			InventoryService.getSummary({
				userJwt: { ...userJwt, company: undefined },
				subdomain: "fixr",
				response: asReply(createFakeReply()),
			})
		).rejects.toMatchObject({ code: "company_not_found" });
	});

	it("refuses another company's subdomain", async () => {
		await expect(
			InventoryService.getSummary({
				userJwt,
				subdomain: "other",
				response: asReply(createFakeReply()),
			})
		).rejects.toMatchObject({ code: "not_allowed" });
	});
});

describe("InventoryService.getSummary", () => {
	it("returns the company's counts", async () => {
		const reply = createFakeReply();

		await InventoryService.getSummary({
			userJwt,
			subdomain: "fixr",
			response: asReply(reply),
		});

		expect(repo.querySummary).toHaveBeenCalledWith(companyId);
		expect(reply.state.body).toMatchObject({
			code: "get_inventory_summary_success",
			data: {
				lowStock: 2,
				outOfStock: 1,
				totalValue: 300,
				totalParts: 8,
				ordersWaitingParts: 2,
				lowestParts: [{ id: "P1", stock: 1, minStock: 4 }],
			},
		});
		const { daily } = (reply.state.body as { data: { daily: unknown[] } }).data;
		expect(daily).toHaveLength(30);
		const [today] = daily.slice(-1);
		expect(today).toMatchObject({
			value: 300,
			entries: 0,
			exits: 0,
		});
	});
});

describe("InventoryService.listMovements", () => {
	it("lists the company's movements, 20 per page by default", async () => {
		pagination.getPaginatedRecords.mockResolvedValueOnce([{ id: "M1" }]);
		pagination.getPaginatedCount.mockResolvedValueOnce(1);
		const reply = createFakeReply();

		await InventoryService.listMovements({
			userJwt,
			subdomain: "fixr",
			page: 1,
			partId: "PART",
			response: asReply(reply),
		});

		expect(repo.buildMovementsFilter).toHaveBeenCalledWith(companyId, {
			partId: "PART",
			type: undefined,
		});
		expect(pagination.getPaginatedRecords).toHaveBeenCalledWith(
			expect.objectContaining({ skip: 0, take: 20 })
		);
		expect(reply.state.body).toMatchObject({
			code: "list_stock_movements_success",
			data: { records: [{ id: "M1", purchaseOrder: null }] },
		});
	});

	it("refuses a page past the last one", async () => {
		pagination.getPaginatedCount.mockResolvedValueOnce(3);

		await expect(
			InventoryService.listMovements({
				userJwt,
				subdomain: "fixr",
				page: 9,
				perPage: 5,
				response: asReply(createFakeReply()),
			})
		).rejects.toMatchObject({ code: "page_out_of_bounds" });
	});
});

describe("InventoryService.consumeServiceOrder, approved", () => {
	it("takes the pending lines and reports the short ones", async () => {
		repo.queryServiceOrderForUpdate.mockResolvedValueOnce({
			id: "SO",
			status: "approved",
		});
		repo.queryPendingPartLines.mockResolvedValueOnce([
			{ id: "L1", partId: "P1", quantity: 1 },
			{ id: "L2", partId: "P2", quantity: 9 },
			{ id: "L3", partId: null, quantity: 1 },
		]);
		repo.move
			.mockResolvedValueOnce({
				id: "M",
				type: "service_order",
				quantity: -1,
				balanceAfter: 0,
				reason: null,
			})
			.mockResolvedValueOnce(null as never);
		const reply = createFakeReply();

		await InventoryService.consumeServiceOrder({
			userJwt,
			subdomain: "fixr",
			serviceOrderId: "SO",
			response: asReply(reply),
		});

		expect(repo.move).toHaveBeenCalledTimes(2);
		expect(reply.state.body).toMatchObject({
			code: "consume_service_order_parts_success",
			data: { consumed: ["L1"], short: ["L2"] },
		});
	});
});
