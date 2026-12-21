import { createId } from "@paralleldrive/cuid2";
import { afterEach, describe, expect, it, vi } from "vitest";
import { asReply, createFakeReply } from "@/test/helpers/fake-reply";

const { repo, pagination } = vi.hoisted(() => ({
	repo: {
		buildListFilter: vi.fn(() => "FILTER"),
		queryTotals: vi.fn(),
		queryOrder: vi.fn(),
		queryItems: vi.fn(),
		queryHistory: vi.fn(),
		querySupplierOfCompany: vi.fn(),
		queryPartsOfCompany: vi.fn(),
		queryEmployeeId: vi.fn(),
		insertOrder: vi.fn(),
		lockOrder: vi.fn(),
		updateOrder: vi.fn(),
		replaceItems: vi.fn(),
		insertHistory: vi.fn(),
	},
	pagination: { getPaginatedRecords: vi.fn(), getPaginatedCount: vi.fn() },
}));

vi.mock("../repositories", () => ({
	PurchaseOrdersRepository: repo,
	purchaseOrdersListSelect: {},
	purchaseOrdersListJoins: [],
}));
vi.mock("../../../core/lib/pagination", async (importOriginal) => ({
	...(await importOriginal<object>()),
	...pagination,
}));
vi.mock("../../../core/lib/transaction", () => ({
	inTransaction: (work: (tx: string) => unknown) => work("TX"),
}));

const { PurchaseOrdersService } = await import(".");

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
		role: "manager" as const,
	},
};
const orderId = createId();
const part = { id: createId(), sku: "SCR", name: "Screen", costPrice: 84.5 };
const caller = () => {
	const reply = createFakeReply();
	return {
		reply,
		base: { userJwt, subdomain: "fixr", response: asReply(reply) },
	};
};
const storedOrder = () => {
	repo.queryOrder.mockResolvedValue({ id: orderId, status: "draft" });
	repo.queryItems.mockResolvedValue([{ quantity: 3, unitCost: 0.1 }]);
	repo.queryHistory.mockResolvedValue([]);
};

afterEach(() => {
	vi.clearAllMocks();
});

describe("company scoping", () => {
	it.each([
		["a user without company", { ...userJwt, company: undefined }, "fixr"],
		["another company's subdomain", userJwt, "other"],
	])("rejects %s", async (_label, jwt, subdomain) => {
		await expect(
			PurchaseOrdersService.get({
				userJwt: jwt as never,
				subdomain,
				purchaseOrderId: orderId,
				response: asReply(createFakeReply()),
			})
		).rejects.toThrow();
		expect(repo.queryOrder).not.toHaveBeenCalled();
	});
});

describe("list and get", () => {
	it("adds the number of lines and the total to each record", async () => {
		pagination.getPaginatedRecords.mockResolvedValue([
			{ id: "A" },
			{ id: "B" },
		]);
		pagination.getPaginatedCount.mockResolvedValue(2);
		repo.queryTotals.mockResolvedValue(
			new Map([["A", { itemCount: 2, total: 40 }]])
		);
		const { reply, base } = caller();

		await PurchaseOrdersService.list({ ...base, page: 1 });

		expect(reply.state.body).toMatchObject({
			data: {
				records: [
					{ id: "A", itemCount: 2, total: 40 },
					{ id: "B", itemCount: 0, total: 0 },
				],
			},
		});
	});

	it("rejects a page past the last one", async () => {
		pagination.getPaginatedRecords.mockResolvedValue([]);
		pagination.getPaginatedCount.mockResolvedValue(3);

		await expect(
			PurchaseOrdersService.list({ ...caller().base, page: 9 })
		).rejects.toMatchObject({ code: "page_out_of_bounds" });
	});

	it("totals the lines in whole cents", async () => {
		storedOrder();
		const { reply, base } = caller();

		await PurchaseOrdersService.get({ ...base, purchaseOrderId: orderId });

		expect(reply.state.body).toMatchObject({ data: { total: 0.3 } });
	});

	it("answers 404 for an order that isn't the company's", async () => {
		repo.queryOrder.mockResolvedValue(null);

		await expect(
			PurchaseOrdersService.get({
				...caller().base,
				purchaseOrderId: orderId,
			})
		).rejects.toMatchObject({ code: "purchase_order_not_found" });
	});
});

describe("create", () => {
	const data = {
		supplierId: createId(),
		items: [{ partId: part.id, quantity: 2 }],
	};

	it("copies the part and records the draft in the history", async () => {
		repo.querySupplierOfCompany.mockResolvedValue({ id: data.supplierId });
		repo.queryPartsOfCompany.mockResolvedValue([part]);
		repo.queryEmployeeId.mockResolvedValue("EMP");
		repo.insertOrder.mockResolvedValue({ id: orderId, number: 1 });
		const { reply, base } = caller();

		await PurchaseOrdersService.create({ ...base, data });

		expect(repo.replaceItems).toHaveBeenCalledWith("TX", orderId, [
			{
				partId: part.id,
				sku: "SCR",
				name: "Screen",
				quantity: 2,
				unitCost: 84.5,
			},
		]);
		expect(repo.insertHistory).toHaveBeenCalledWith(
			"TX",
			orderId,
			expect.objectContaining({ toStatus: "draft", employeeId: "EMP" })
		);
		expect(reply.state.statusCode).toBe(201);
	});

	it("refuses another company's supplier", async () => {
		repo.querySupplierOfCompany.mockResolvedValue(null);

		await expect(
			PurchaseOrdersService.create({ ...caller().base, data })
		).rejects.toMatchObject({ code: "supplier_not_found" });
		expect(repo.insertOrder).not.toHaveBeenCalled();
	});

	it("refuses another company's part", async () => {
		repo.querySupplierOfCompany.mockResolvedValue({ id: data.supplierId });
		repo.queryPartsOfCompany.mockResolvedValue([]);

		await expect(
			PurchaseOrdersService.create({ ...caller().base, data })
		).rejects.toMatchObject({ code: "part_not_found" });
		expect(repo.insertOrder).not.toHaveBeenCalled();
	});
});

describe("patch", () => {
	const patch = (data: object) =>
		PurchaseOrdersService.patch({
			...caller().base,
			purchaseOrderId: orderId,
			data,
		});

	it("replaces the lines of a draft", async () => {
		repo.queryPartsOfCompany.mockResolvedValue([part]);
		repo.lockOrder.mockResolvedValue({ status: "draft" });
		storedOrder();

		await patch({ items: [{ partId: part.id, quantity: 1, unitCost: 5 }] });

		expect(repo.replaceItems).toHaveBeenCalledWith("TX", orderId, [
			expect.objectContaining({ quantity: 1, unitCost: 5 }),
		]);
	});

	it("changes the notes without touching the lines", async () => {
		repo.lockOrder.mockResolvedValue({ status: "draft" });
		storedOrder();

		await patch({ notes: "" });

		expect(repo.replaceItems).not.toHaveBeenCalled();
		expect(repo.updateOrder).toHaveBeenCalledWith(
			"TX",
			orderId,
			expect.objectContaining({ notes: null })
		);
	});

	it.each([
		[null, "purchase_order_not_found"],
		[{ status: "sent" }, "purchase_order_not_draft"],
	])("refuses when the order is %o", async (order, code) => {
		repo.lockOrder.mockResolvedValue(order);

		await expect(patch({ notes: "x" })).rejects.toMatchObject({ code });
		expect(repo.updateOrder).not.toHaveBeenCalled();
	});
});

describe("cancel", () => {
	const cancel = () =>
		PurchaseOrdersService.cancel({
			...caller().base,
			purchaseOrderId: orderId,
			note: "wrong",
		});

	it("records who cancelled and why", async () => {
		repo.queryEmployeeId.mockResolvedValue("EMP");
		repo.lockOrder.mockResolvedValue({ status: "sent" });
		storedOrder();

		await cancel();

		expect(repo.updateOrder).toHaveBeenCalledWith("TX", orderId, {
			status: "cancelled",
		});
		expect(repo.insertHistory).toHaveBeenCalledWith("TX", orderId, {
			fromStatus: "sent",
			toStatus: "cancelled",
			actorType: "employee",
			employeeId: "EMP",
			note: "wrong",
		});
	});

	it.each([
		[null, "purchase_order_not_found"],
		[{ status: "received" }, "purchase_order_invalid_transition"],
	])("refuses when the order is %o", async (order, code) => {
		repo.lockOrder.mockResolvedValue(order);

		await expect(cancel()).rejects.toMatchObject({ code });
		expect(repo.updateOrder).not.toHaveBeenCalled();
	});
});
