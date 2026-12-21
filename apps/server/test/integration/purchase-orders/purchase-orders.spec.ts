import { createEmailQueue } from "@fixr/mail/queue";
import { createId } from "@paralleldrive/cuid2";
import { afterAll, describe, expect, it } from "vitest";
import { redis } from "@/src/config/redis";
import { makePart, makeSupplier } from "../../factories";
import { createTestApp } from "../../helpers/app";
import { authedInject, createEmployeeSession } from "../../helpers/auth";

const app = await createTestApp();
const queue = createEmailQueue(redis);

afterAll(async () => {
	await queue.close();
});

/**
 * A session with a supplier and two parts of its company. A manager by default;
 * only an admin deletes parts and suppliers.
 */
async function setup(role: "manager" | "admin" = "manager") {
	const session = await createEmployeeSession(app, { role });
	const companyId = session.company.id;
	const supplier = await makeSupplier({ companyId });
	const screen = await makePart({
		companyId,
		supplierId: supplier.id,
		costPrice: 84.5,
	});
	const battery = await makePart({
		companyId,
		supplierId: supplier.id,
		costPrice: 20,
	});
	const base = `/companies/${session.company.subdomain}`;
	const orders = `${base}/purchase-orders`;

	const call = (
		method: "GET" | "POST" | "PATCH" | "DELETE",
		url: string,
		payload?: object
	) => authedInject(app, session.token, { method, url, payload });

	const create = async () => {
		const response = await call("POST", orders, {
			supplierId: supplier.id,
			items: [
				{ partId: screen.id, quantity: 2 },
				{ partId: battery.id, quantity: 3, unitCost: 18 },
			],
		});
		if (response.statusCode !== 201) {
			throw new Error(`Creating the order failed: ${response.body}`);
		}
		return response.json().data as { id: string; number: number };
	};

	return { ...session, supplier, screen, battery, base, orders, call, create };
}

describe("creating purchase orders", () => {
	it("opens a numbered draft with a copy of each part", async () => {
		const { create, call, orders, employee, screen, battery } = await setup();

		const first = await create();
		const second = await create();
		expect([first.number, second.number]).toEqual([1, 2]);

		const response = await call("GET", `${orders}/${first.id}`);

		expect(response.statusCode).toBe(200);
		expect(response.json().data).toMatchObject({
			number: 1,
			status: "draft",
			origin: "manual",
			total: 223,
			items: [
				{
					partId: screen.id,
					sku: screen.sku,
					name: screen.name,
					quantity: 2,
					unitCost: 84.5,
					receivedQuantity: 0,
				},
				{ partId: battery.id, quantity: 3, unitCost: 18 },
			],
			history: [
				{
					fromStatus: null,
					toStatus: "draft",
					actorType: "employee",
					employee: { id: employee.id },
				},
			],
		});
	});

	it("gives different numbers to orders created at the same time", async () => {
		const { create } = await setup();

		const created = await Promise.all([create(), create(), create()]);

		expect(created.map((order) => order.number).sort()).toEqual([1, 2, 3]);
	});

	it("refuses another company's supplier or part", async () => {
		const mine = await setup();
		const theirs = await setup();

		const supplier = await mine.call("POST", mine.orders, {
			supplierId: theirs.supplier.id,
			items: [{ partId: mine.screen.id, quantity: 1 }],
		});
		const part = await mine.call("POST", mine.orders, {
			supplierId: mine.supplier.id,
			items: [{ partId: theirs.screen.id, quantity: 1 }],
		});

		expect(supplier.statusCode).toBe(404);
		expect(supplier.json().code).toBe("supplier_not_found");
		expect(part.statusCode).toBe(404);
		expect(part.json().code).toBe("part_not_found");
	});
});

describe("listing purchase orders", () => {
	it("refuses a part another supplier sells", async () => {
		const { call, orders, screen, company } = await setup();
		const other = await makeSupplier({ companyId: company.id });

		const response = await call("POST", orders, {
			supplierId: other.id,
			items: [{ partId: screen.id, quantity: 1 }],
		});

		expect(response.statusCode).toBe(409);
		expect(response.json().code).toBe("purchase_order_part_other_supplier");
	});

	it("lists, per part, the orders still waiting for it", async () => {
		const { create, call, orders, screen, battery } = await setup();
		const first = await create();
		const cancelled = await create();
		await call("POST", `${orders}/${cancelled.id}/cancel`);

		const open = async () =>
			(await call("GET", `${orders}/open?partIds=${screen.id},${battery.id}`))
				.json()
				.data.map((part: { orders: { id: string }[] }) =>
					part.orders.map((order) => order.id)
				);

		expect(await open()).toEqual([[first.id], [first.id]]);

		// Once every screen arrived, only the batteries are still waited for.
		await call("POST", `${orders}/${first.id}/send`);
		const detail = await call("GET", `${orders}/${first.id}`);
		const line = detail
			.json()
			.data.items.find((item: { partId: string }) => item.partId === screen.id);
		await call("POST", `${orders}/${first.id}/receipts`, {
			items: [{ itemId: line.id, quantity: 2 }],
		});

		expect(await open()).toEqual([[], [first.id]]);
	});

	it("lists the company's orders, newest first, filtered by status", async () => {
		const { create, call, orders, supplier } = await setup();
		const first = await create();
		const second = await create();
		await (await setup()).create();
		await call("POST", `${orders}/${first.id}/cancel`);

		const all = await call("GET", `${orders}?page=1`);
		const drafts = await call(
			"GET",
			`${orders}?page=1&status=draft&supplierId=${supplier.id}`
		);

		expect(all.json().data.records).toMatchObject([
			{ id: second.id, itemCount: 2, total: 223 },
			{ id: first.id, status: "cancelled", supplier: { id: supplier.id } },
		]);
		expect(all.json().data.pagination.total_records).toBe(2);
		expect(drafts.json().data.records).toMatchObject([{ id: second.id }]);
	});

	it("hides another company's order", async () => {
		const mine = await setup();
		const theirs = await setup();
		const order = await theirs.create();

		for (const [method, url, payload] of [
			["GET", `${mine.orders}/${order.id}`, undefined],
			["PATCH", `${mine.orders}/${order.id}`, { notes: "x" }],
			["POST", `${mine.orders}/${order.id}/cancel`, undefined],
		] as const) {
			const response = await mine.call(method, url, payload);
			expect(response.statusCode, `${method} ${url}`).toBe(404);
		}
	});
});

describe("editing and cancelling", () => {
	it("replaces the lines of a draft", async () => {
		const { create, call, orders, battery } = await setup();
		const order = await create();

		const response = await call("PATCH", `${orders}/${order.id}`, {
			notes: "Entregar até sexta",
			items: [{ partId: battery.id, quantity: 5 }],
		});

		expect(response.statusCode).toBe(200);
		expect(response.json().data).toMatchObject({
			notes: "Entregar até sexta",
			total: 100,
			items: [{ partId: battery.id, quantity: 5, unitCost: 20 }],
		});
	});

	it("cancels a draft once, after which it can't be edited", async () => {
		const { create, call, orders } = await setup();
		const order = await create();
		const url = `${orders}/${order.id}`;

		const cancelled = await call("POST", `${url}/cancel`, {
			note: "Pedido errado",
		});
		const again = await call("POST", `${url}/cancel`);
		const edit = await call("PATCH", url, { notes: "x" });

		expect(cancelled.statusCode).toBe(200);
		expect(cancelled.json().data).toMatchObject({
			status: "cancelled",
			history: [
				{ fromStatus: "draft", toStatus: "cancelled", note: "Pedido errado" },
				{ toStatus: "draft" },
			],
		});
		expect(again.json().code).toBe("purchase_order_invalid_transition");
		expect(edit.json().code).toBe("purchase_order_not_draft");
	});

	it("answers 404 for an order that doesn't exist", async () => {
		const { call, orders } = await setup();

		const response = await call("GET", `${orders}/${createId()}`);

		expect(response.json().code).toBe("purchase_order_not_found");
	});
});

describe("suppliers and parts of an order", () => {
	it("keeps a supplier with orders, and the order when a part is deleted", async () => {
		const { create, call, orders, base, supplier, screen, battery } =
			await setup("admin");
		const order = await create();
		for (const part of [screen, battery]) {
			const deleted = await call("DELETE", `${base}/parts/${part.id}`);
			expect(deleted.statusCode).toBe(200);
		}

		// The factory's parts have no stock history, so both were deleted.
		const removed = await call("DELETE", `${base}/suppliers/${supplier.id}`);
		const detail = await call("GET", `${orders}/${order.id}`);

		expect(removed.statusCode).toBe(409);
		expect(removed.json().code).toBe("supplier_in_use");
		expect(detail.json().data.items).toMatchObject([
			{ partId: null, sku: screen.sku },
			{ partId: null, sku: battery.sku },
		]);
	});
});

describe("sending to the supplier", () => {
	it("marks the draft as sent and queues the email with the PDF", async () => {
		const { create, call, orders, supplier } = await setup();
		const order = await create();
		const url = `${orders}/${order.id}`;

		const sent = await call("POST", `${url}/send`);
		const detail = await call("GET", url);

		expect(sent.statusCode).toBe(200);
		expect(sent.json().data).toEqual({
			status: "sent",
			sentTo: supplier.email,
		});
		expect(detail.json().data).toMatchObject({
			status: "sent",
			sentTo: supplier.email,
			history: [{ fromStatus: "draft", toStatus: "sent" }, {}],
		});
		const jobs = await queue.getJobs(["waiting"]);
		expect(jobs.map((job) => job.data)).toMatchObject([
			{
				job: "sendPurchaseOrderEmail",
				payload: {
					to: supplier.email,
					number: "0001",
					itemCount: 2,
					attachment: { contentBase64: expect.any(String) },
				},
			},
		]);
	});

	it("sends again without a second history entry", async () => {
		const { create, call, orders } = await setup();
		const url = `${orders}/${(await create()).id}`;
		await call("POST", `${url}/send`);

		const again = await call("POST", `${url}/send`);
		const detail = await call("GET", url);

		expect(again.statusCode).toBe(200);
		expect(detail.json().data.history).toHaveLength(2);
		expect(await queue.getJobs(["waiting"])).toHaveLength(2);
	});

	it("refuses to send a cancelled order", async () => {
		const { create, call, orders } = await setup();
		const url = `${orders}/${(await create()).id}`;
		await call("POST", `${url}/cancel`);

		const response = await call("POST", `${url}/send`);

		expect(response.json().code).toBe("purchase_order_invalid_transition");
		expect(await queue.getJobs(["waiting"])).toHaveLength(0);
	});

	it("serves the PDF", async () => {
		const { create, call, orders } = await setup();
		const order = await create();

		const response = await call("GET", `${orders}/${order.id}/pdf`);

		expect(response.statusCode).toBe(200);
		expect(response.headers["content-type"]).toContain("application/pdf");
		expect(response.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");
	});
});

describe("receiving", () => {
	const receive = async () => {
		const context = await setup();
		const { create, call, orders, screen, battery } = context;
		const { id } = await create();
		await call("POST", `${orders}/${id}/send`);
		const detail = async () =>
			(await call("GET", `${orders}/${id}`)).json().data as {
				status: string;
				items: { id: string; partId: string; receivedQuantity: number }[];
			};
		const { items } = await detail();
		const lineOf = (partId: string) =>
			items.find((item) => item.partId === partId)?.id as string;
		const post = (lines: { itemId: string; quantity: number }[]) =>
			call("POST", `${orders}/${id}/receipts`, { items: lines });
		return {
			...context,
			detail,
			post,
			screenLine: lineOf(screen.id),
			batteryLine: lineOf(battery.id),
		};
	};

	it("moves the stock and the status as the parts arrive", async () => {
		const { post, detail, call, base, screenLine, batteryLine } =
			await receive();

		const partial = await post([{ itemId: screenLine, quantity: 2 }]);
		expect(partial.json().data.status).toBe("partially_received");

		const rest = await post([{ itemId: batteryLine, quantity: 3 }]);
		expect(rest.json().data.status).toBe("received");
		expect((await detail()).items.map((item) => item.receivedQuantity)).toEqual(
			[2, 3]
		);

		const movements = await call("GET", `${base}/inventory/movements?page=1`);
		expect(movements.json().data.records).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					type: "purchase_order",
					quantity: 3,
					purchaseOrder: expect.objectContaining({ number: 1 }),
				}),
			])
		);
	});

	it("refuses more than is missing, changing nothing", async () => {
		const { post, detail, screenLine, batteryLine } = await receive();

		const response = await post([
			{ itemId: screenLine, quantity: 1 },
			{ itemId: batteryLine, quantity: 4 },
		]);

		expect(response.statusCode).toBe(409);
		expect(response.json().code).toBe("purchase_order_receipt_exceeds_ordered");
		expect(await detail()).toMatchObject({
			status: "sent",
			items: [{ receivedQuantity: 0 }, { receivedQuantity: 0 }],
		});
	});

	it("doesn't count the same units twice when received at the same time", async () => {
		const { post, screenLine } = await receive();

		const responses = await Promise.all([
			post([{ itemId: screenLine, quantity: 2 }]),
			post([{ itemId: screenLine, quantity: 2 }]),
		]);

		expect(responses.map((response) => response.statusCode).sort()).toEqual([
			200, 409,
		]);
	});
});
