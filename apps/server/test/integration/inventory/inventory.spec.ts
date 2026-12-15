import { db, eq } from "@fixr/db/connection";
import { parts, stockMovements } from "@fixr/db/schema";
import { describe, expect, it } from "vitest";
import {
	makeCategory,
	makeCustomer,
	makeMaker,
	makePart,
	makeServiceOrder,
	makeSupplier,
} from "../../factories";
import { createTestApp } from "../../helpers/app";
import { authedInject, createEmployeeSession } from "../../helpers/auth";

const app = await createTestApp();

const stockOf = async (partId: string) =>
	(await db.select().from(parts).where(eq(parts.id, partId)))[0]?.stock;

const movementsOf = async (partId: string) =>
	await db
		.select()
		.from(stockMovements)
		.where(eq(stockMovements.partId, partId));

/** A manager's session with a supplier and a part of its company. */
async function setup(stock = 10) {
	const session = await createEmployeeSession(app, { role: "manager" });
	const supplier = await makeSupplier({ companyId: session.company.id });
	const part = await makePart({
		companyId: session.company.id,
		supplierId: supplier.id,
		stock,
		minStock: 3,
		costPrice: 50,
	});
	const base = `/companies/${session.company.subdomain}`;
	return { ...session, supplier, part, base };
}

describe("stock adjustments", () => {
	it("records an entry with its type, reason, author and resulting balance", async () => {
		const { token, part, base, employee } = await setup(10);

		const response = await authedInject(app, token, {
			method: "POST",
			url: `${base}/parts/${part.id}/stock-adjustments`,
			payload: { type: "manual_entry", quantity: 5, reason: "Compra" },
		});

		expect(response.statusCode).toBe(200);
		expect(response.json().data).toMatchObject({
			id: part.id,
			stock: 15,
			movement: { type: "manual_entry", quantity: 5, balanceAfter: 15 },
		});
		expect(await movementsOf(part.id)).toMatchObject([
			{
				type: "manual_entry",
				quantity: 5,
				balanceAfter: 15,
				reason: "Compra",
				employeeId: employee.id,
			},
		]);
	});

	it("sets the counted stock on a correction and records the difference", async () => {
		const { token, part, base } = await setup(10);

		const response = await authedInject(app, token, {
			method: "POST",
			url: `${base}/parts/${part.id}/stock-adjustments`,
			payload: { type: "correction", countedStock: 7 },
		});

		expect(response.statusCode).toBe(200);
		expect(await stockOf(part.id)).toBe(7);
		expect(await movementsOf(part.id)).toMatchObject([
			{ type: "correction", quantity: -3, balanceAfter: 7 },
		]);
	});

	it("refuses an exit beyond the stock and records nothing", async () => {
		const { token, part, base } = await setup(2);

		const response = await authedInject(app, token, {
			method: "POST",
			url: `${base}/parts/${part.id}/stock-adjustments`,
			payload: { type: "manual_exit", quantity: 3 },
		});

		expect(response.statusCode).toBe(409);
		expect(response.json().code).toBe("part_stock_insufficient");
		expect(await stockOf(part.id)).toBe(2);
		expect(await movementsOf(part.id)).toHaveLength(0);
	});

	it("still accepts the older { delta } body, as a recorded movement", async () => {
		const { token, part, base } = await setup(4);

		const response = await authedInject(app, token, {
			method: "POST",
			url: `${base}/parts/${part.id}/stock-adjustments`,
			payload: { delta: -1 },
		});

		expect(response.statusCode).toBe(200);
		expect(await movementsOf(part.id)).toMatchObject([
			{ type: "manual_exit", quantity: -1, balanceAfter: 3 },
		]);
	});
});

describe("parts and their stock history", () => {
	it("records the units a part is created with as its first movement", async () => {
		const { token, supplier, base } = await setup();

		const response = await authedInject(app, token, {
			method: "POST",
			url: `${base}/parts`,
			payload: {
				sku: "BAT-NEW",
				name: "Bateria",
				category: "Baterias",
				costPrice: 50,
				salePrice: 90,
				stock: 6,
				minStock: 2,
				supplierId: supplier.id,
			},
		});

		expect(response.statusCode).toBe(201);
		expect(response.json().data.stock).toBe(6);
		expect(await movementsOf(response.json().data.id)).toMatchObject([
			{ type: "manual_entry", quantity: 6, balanceAfter: 6 },
		]);
	});

	it("refuses to delete a part with stock movements", async () => {
		const admin = await createEmployeeSession(app, { role: "admin" });
		const supplier = await makeSupplier({ companyId: admin.company.id });
		const part = await makePart({
			companyId: admin.company.id,
			supplierId: supplier.id,
			stock: 1,
		});
		const url = `/companies/${admin.company.subdomain}/parts/${part.id}`;
		await authedInject(app, admin.token, {
			method: "POST",
			url: `${url}/stock-adjustments`,
			payload: { type: "manual_entry", quantity: 1 },
		});

		const response = await authedInject(app, admin.token, {
			method: "DELETE",
			url,
		});

		expect(response.statusCode).toBe(409);
		expect(response.json().code).toBe("part_has_stock_movements");
		expect(await stockOf(part.id)).toBe(2);
	});
});

describe("stock movements and summary", () => {
	it("lists the company's movements, newest first, with who made them", async () => {
		const { token, part, base, employee } = await setup(10);
		for (const payload of [
			{ type: "manual_entry", quantity: 2 },
			{ type: "manual_exit", quantity: 1 },
		]) {
			await authedInject(app, token, {
				method: "POST",
				url: `${base}/parts/${part.id}/stock-adjustments`,
				payload,
			});
		}

		const response = await authedInject(app, token, {
			method: "GET",
			url: `${base}/inventory/movements?page=1&partId=${part.id}`,
		});

		expect(response.statusCode).toBe(200);
		expect(response.json().data.records).toMatchObject([
			{
				type: "manual_exit",
				quantity: -1,
				balanceAfter: 11,
				part: { id: part.id },
				employee: { id: employee.id },
				serviceOrder: null,
				purchaseOrder: null,
			},
			{ type: "manual_entry", quantity: 2, balanceAfter: 12 },
		]);
	});

	it("never shows another company's movements", async () => {
		const { token, base } = await setup();
		const other = await setup();
		await authedInject(app, other.token, {
			method: "POST",
			url: `${other.base}/parts/${other.part.id}/stock-adjustments`,
			payload: { type: "manual_entry", quantity: 1 },
		});

		const response = await authedInject(app, token, {
			method: "GET",
			url: `${base}/inventory/movements?page=1`,
		});

		expect(response.statusCode).toBe(200);
		expect(response.json().data.records).toHaveLength(0);
	});

	it("sums low, out of stock and the stock value", async () => {
		const { token, supplier, company, base } = await setup(10);
		const low = await makePart({
			companyId: company.id,
			supplierId: supplier.id,
			stock: 2,
			minStock: 3,
			costPrice: 10,
		});
		await makePart({
			companyId: company.id,
			supplierId: supplier.id,
			stock: 0,
			minStock: 0,
			costPrice: 10,
		});

		const response = await authedInject(app, token, {
			method: "GET",
			url: `${base}/inventory/summary`,
		});

		expect(response.statusCode).toBe(200);
		// 10 × 50 + 2 × 10; a part without a minimum isn't "low" even at zero.
		expect(response.json().data).toMatchObject({
			lowStock: 1,
			outOfStock: 1,
			totalValue: 520,
			totalParts: 3,
			ordersWaitingParts: 0,
			lowestParts: [{ id: low.id, stock: 2, minStock: 3 }],
		});
	});

	it("draws the last 30 days, with today's units in and out", async () => {
		const { token, part, base } = await setup(10);
		for (const payload of [
			{ type: "manual_entry", quantity: 4 },
			{ type: "manual_exit", quantity: 1 },
		]) {
			await authedInject(app, token, {
				method: "POST",
				url: `${base}/parts/${part.id}/stock-adjustments`,
				payload,
			});
		}

		const response = await authedInject(app, token, {
			method: "GET",
			url: `${base}/inventory/summary`,
		});

		const { daily, totalValue } = response.json().data;
		expect(daily).toHaveLength(30);
		const [yesterday, today] = daily.slice(-2);
		expect(today).toMatchObject({
			entries: 4,
			exits: 1,
			value: totalValue,
		});
		// 3 units (× 50) more than before today's movements.
		expect(yesterday.value).toBe(totalValue - 150);
	});
});

describe("parts used by service orders", () => {
	async function orderWithParts() {
		const session = await setup(3);
		const { company, employee, token, base, supplier } = session;
		const [customer, maker, category] = await Promise.all([
			makeCustomer({ companyId: company.id }),
			makeMaker(),
			makeCategory(),
		]);
		const serviceOrder = await makeServiceOrder({
			companyId: company.id,
			customerId: customer.id,
			employeeId: employee.id,
			deviceMakerId: maker.id,
			deviceCategoryId: category.id,
		});
		const scarce = await makePart({
			companyId: company.id,
			supplierId: supplier.id,
			stock: 0,
		});
		const orderUrl = `${base}/service-orders/${serviceOrder.id}`;
		const add = async (itemId: string, quantity: number) =>
			await authedInject(app, token, {
				method: "POST",
				url: `${orderUrl}/items`,
				payload: { type: "part", itemId, quantity },
			});
		await add(session.part.id, 2);
		await add(scarce.id, 1);

		return { ...session, serviceOrder, scarce, orderUrl };
	}

	it("takes the parts on approval and leaves a line without stock short", async () => {
		const { token, part, scarce, orderUrl, employee } = await orderWithParts();

		const approve = await authedInject(app, token, {
			method: "PATCH",
			url: `${orderUrl}/status`,
			payload: { status: "approved" },
		});

		expect(approve.statusCode).toBe(200);
		expect(await stockOf(part.id)).toBe(1);
		expect(await movementsOf(part.id)).toMatchObject([
			{ type: "service_order", quantity: -2, employeeId: employee.id },
		]);
		expect(await movementsOf(scarce.id)).toHaveLength(0);

		const items = await authedInject(app, token, {
			method: "GET",
			url: `${orderUrl}/items`,
		});
		const statuses = Object.fromEntries(
			items
				.json()
				.data.items.map((item: { partId: string; stockStatus: string }) => [
					item.partId,
					item.stockStatus,
				])
		);
		expect(statuses).toEqual({ [part.id]: "consumed", [scarce.id]: "short" });

		const summary = await authedInject(app, token, {
			method: "GET",
			url: `${orderUrl.split("/service-orders")[0]}/inventory/summary`,
		});
		expect(summary.json().data.ordersWaitingParts).toBe(1);
	});

	it("takes a short line once the part arrives, and never the same line twice", async () => {
		const { token, scarce, orderUrl, base, serviceOrder } =
			await orderWithParts();
		await authedInject(app, token, {
			method: "PATCH",
			url: `${orderUrl}/status`,
			payload: { status: "approved" },
		});
		await authedInject(app, token, {
			method: "POST",
			url: `${base}/parts/${scarce.id}/stock-adjustments`,
			payload: { type: "manual_entry", quantity: 1 },
		});
		const consumeUrl = `${base}/inventory/service-orders/${serviceOrder.id}/consume`;

		const first = await authedInject(app, token, {
			method: "POST",
			url: consumeUrl,
		});
		const again = await authedInject(app, token, {
			method: "POST",
			url: consumeUrl,
		});

		expect(first.statusCode).toBe(200);
		expect(first.json().data.consumed).toHaveLength(1);
		expect(first.json().data.short).toHaveLength(0);
		expect(again.json().data).toEqual({ consumed: [], short: [] });
		expect(await stockOf(scarce.id)).toBe(0);
	});

	it("refuses to take an order's parts before it is approved", async () => {
		const { token, base, serviceOrder, part } = await orderWithParts();

		const response = await authedInject(app, token, {
			method: "POST",
			url: `${base}/inventory/service-orders/${serviceOrder.id}/consume`,
		});

		expect(response.statusCode).toBe(409);
		expect(response.json().code).toBe("service_order_not_approved");
		expect(await stockOf(part.id)).toBe(3);
	});
});
