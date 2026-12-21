import { createId } from "@paralleldrive/cuid2";
import { afterEach, describe, expect, it, vi } from "vitest";
import { asReply, createFakeReply } from "@/test/helpers/fake-reply";

const { repo, pagination, mail } = vi.hoisted(() => ({
	mail: { queueEmail: vi.fn(), createEmailQueue: vi.fn(() => "QUEUE") },
	repo: {
		buildListFilter: vi.fn(() => "FILTER"),
		queryTotals: vi.fn(),
		queryOrder: vi.fn(),
		queryItems: vi.fn(),
		queryHistory: vi.fn(),
		queryParties: vi.fn(),
		querySupplierOfCompany: vi.fn(),
		queryPartsOfCompany: vi.fn(),
		queryOrdersAwaitingParts: vi.fn(),
		queryEmployeeId: vi.fn(),
		insertOrder: vi.fn(),
		lockOrder: vi.fn(),
		updateOrder: vi.fn(),
		replaceItems: vi.fn(),
		insertHistory: vi.fn(),
	},
	pagination: { getPaginatedRecords: vi.fn(), getPaginatedCount: vi.fn() },
}));

vi.mock("@fixr/mail/queue", () => mail);
vi.mock("../../../config/redis", () => ({ redis: {} }));
vi.mock("../../estimates/pdf/render", () => ({ fetchLogo: async () => null }));
vi.mock("../pdf/render", () => ({
	renderPurchaseOrderPdf: async () => Buffer.from("%PDF-"),
	purchaseOrderFileName: () => "order.pdf",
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
const { events } = await import("../../../core/events");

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
const part = {
	id: createId(),
	sku: "SCR",
	name: "Screen",
	costPrice: 84.5,
	supplierId: "SUP",
};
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

	it("groups the open orders under each part asked for", async () => {
		repo.queryOrdersAwaitingParts.mockResolvedValue([
			{ partId: "P1", id: "A", number: 2, status: "draft" },
		]);
		const { reply, base } = caller();

		await PurchaseOrdersService.listOpen({ ...base, partIds: ["P1", "P2"] });

		expect(reply.state.body).toMatchObject({
			data: [
				{ partId: "P1", orders: [{ id: "A", number: 2 }] },
				{ partId: "P2", orders: [] },
			],
		});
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
		supplierId: "SUP",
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

	it("refuses a part another supplier sells", async () => {
		repo.querySupplierOfCompany.mockResolvedValue({ id: data.supplierId });
		repo.queryPartsOfCompany.mockResolvedValue([
			{ ...part, supplierId: "OTHER" },
		]);

		await expect(
			PurchaseOrdersService.create({ ...caller().base, data })
		).rejects.toMatchObject({ code: "purchase_order_part_other_supplier" });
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
		repo.lockOrder.mockResolvedValue({ status: "draft", supplierId: "SUP" });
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
			locale: "en",
		});

	it.each([
		"sent",
		"confirmed",
	])("tells the supplier when a %s order is cancelled", async (status) => {
		repo.lockOrder.mockResolvedValue({ status });
		storedOrder();
		repo.queryParties.mockResolvedValue({
			company: { name: "Shop", email: "shop@fixr.dev", phone: null },
			supplier: { name: "Supplier", email: "x@x.dev" },
		});

		await cancel();

		expect(mail.queueEmail).toHaveBeenCalledWith(
			"QUEUE",
			expect.objectContaining({
				job: "sendPurchaseOrderCancelledEmail",
				payload: expect.objectContaining({ replyTo: "shop@fixr.dev" }),
			})
		);
	});

	it("sends nothing when a draft is cancelled", async () => {
		repo.lockOrder.mockResolvedValue({ status: "draft" });
		storedOrder();

		await cancel();

		expect(mail.queueEmail).not.toHaveBeenCalled();
	});

	it("keeps the cancellation when the email can't be queued", async () => {
		repo.lockOrder.mockResolvedValue({ status: "sent" });
		storedOrder();
		repo.queryParties.mockResolvedValue(null);
		const log = vi.spyOn(console, "error").mockReturnValue();

		await expect(cancel()).resolves.not.toThrow();

		expect(log).toHaveBeenCalled();
		log.mockRestore();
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

describe("send and PDF", () => {
	const send = () =>
		PurchaseOrdersService.send({
			...caller().base,
			purchaseOrderId: orderId,
			locale: "en",
		});
	const parties = (email: string | null) => {
		repo.queryOrder.mockResolvedValue({
			id: orderId,
			number: 12,
			supplier: { name: "X", email: "x@x.dev" },
		});
		repo.queryItems.mockResolvedValue([{ quantity: 2, unitCost: 5 }]);
		repo.queryHistory.mockResolvedValue([]);
		repo.queryParties.mockResolvedValue({
			company: { name: "Fixr", email, phone: "11999999999", logoUrl: null },
			supplier: {},
		});
	};

	it("marks a draft as sent and queues the email", async () => {
		parties("shop@fixr.dev");
		repo.lockOrder.mockResolvedValue({ status: "draft" });

		await send();

		expect(repo.updateOrder).toHaveBeenCalledWith("TX", orderId, {
			status: "sent",
			sentTo: "x@x.dev",
		});
		expect(repo.insertHistory).toHaveBeenCalledOnce();
		expect(mail.queueEmail).toHaveBeenCalledWith(
			"QUEUE",
			expect.objectContaining({
				payload: expect.objectContaining({
					number: "0012",
					replyTo: "shop@fixr.dev",
					companyContact: "shop@fixr.dev",
				}),
			})
		);
	});

	it("sends again without recording a status change", async () => {
		parties(null);
		repo.lockOrder.mockResolvedValue({ status: "sent" });

		await send();

		expect(repo.insertHistory).not.toHaveBeenCalled();
		expect(mail.queueEmail).toHaveBeenCalledWith(
			"QUEUE",
			expect.objectContaining({
				payload: expect.objectContaining({ companyContact: "11999999999" }),
			})
		);
	});

	it.each([
		[null, "purchase_order_not_found"],
		[{ status: "cancelled" }, "purchase_order_invalid_transition"],
	])("sends nothing when the order is %o", async (order, code) => {
		parties(null);
		repo.lockOrder.mockResolvedValue(order);

		await expect(send()).rejects.toMatchObject({ code });
		expect(mail.queueEmail).not.toHaveBeenCalled();
	});

	it("serves the PDF inline", async () => {
		parties(null);
		const reply = createFakeReply() as ReturnType<typeof createFakeReply> & {
			header: ReturnType<typeof vi.fn>;
		};
		reply.header = vi.fn(() => reply);

		await PurchaseOrdersService.getPdf({
			userJwt,
			subdomain: "fixr",
			purchaseOrderId: orderId,
			locale: "en",
			response: asReply(reply),
		});

		expect(reply.header).toHaveBeenCalledWith(
			"Content-Disposition",
			'inline; filename="order.pdf"'
		);
	});
});

describe("receive", () => {
	const line = (over: object = {}) => ({
		id: "line-1",
		partId: "pt-1",
		quantity: 3,
		receivedQuantity: 0,
		unavailable: false,
		...over,
	});
	const receive = (quantity = 3, itemId = "line-1") =>
		PurchaseOrdersService.receive({
			...caller().base,
			purchaseOrderId: orderId,
			data: { items: [{ itemId, quantity }] },
		});
	const emit = vi.spyOn(events, "emit").mockResolvedValue();

	it.each([
		[3, "received"],
		[2, "partially_received"],
	])("after %i of 3 units the order is %s", async (quantity, status) => {
		repo.lockOrder.mockResolvedValue({ status: "sent" });
		repo.queryItems.mockResolvedValue([line()]);

		await receive(quantity);

		expect(repo.updateOrder).toHaveBeenCalledWith(
			"TX",
			orderId,
			expect.objectContaining({ status })
		);
		expect(emit).toHaveBeenCalledWith(
			"TX",
			"purchaseOrder.received",
			expect.objectContaining({
				lines: [{ purchaseOrderItemId: "line-1", partId: "pt-1", quantity }],
			})
		);
	});

	it("doesn't wait for a line the supplier doesn't have", async () => {
		repo.lockOrder.mockResolvedValue({ status: "confirmed" });
		repo.queryItems.mockResolvedValue([
			line(),
			line({ id: "line-2", unavailable: true }),
		]);

		await receive();

		expect(repo.updateOrder).toHaveBeenCalledWith(
			"TX",
			orderId,
			expect.objectContaining({ status: "received" })
		);
	});

	it.each([
		["draft", line(), 1, "line-1", "purchase_order_invalid_transition"],
		["sent", line(), 1, "other", "purchase_order_item_not_found"],
		[
			"sent",
			line({ partId: null }),
			1,
			"line-1",
			"purchase_order_item_part_deleted",
		],
		[
			"partially_received",
			line({ receivedQuantity: 2 }),
			2,
			"line-1",
			"purchase_order_receipt_exceeds_ordered",
		],
	])("refuses on a %s order (%#)", async (status, item, quantity, itemId, code) => {
		repo.lockOrder.mockResolvedValue({ status });
		repo.queryItems.mockResolvedValue([item]);

		await expect(receive(quantity, itemId)).rejects.toMatchObject({ code });

		expect(repo.updateOrder).not.toHaveBeenCalled();
		expect(emit).not.toHaveBeenCalled();
	});
});
