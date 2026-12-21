import {
	and,
	count,
	type DbExecutor,
	db,
	desc,
	eq,
	inArray,
	type SQL,
	sql,
	type Transaction,
} from "@fixr/db/connection";
import {
	companies,
	employees,
	parts,
	purchaseOrderHistory,
	purchaseOrderItems,
	purchaseOrders,
	stockMovements,
	suppliers,
} from "@fixr/db/schema";
import { createId } from "@paralleldrive/cuid2";

export type PurchaseOrderInsert = typeof purchaseOrders.$inferInsert;
export type PurchaseOrderItemInput = Omit<
	typeof purchaseOrderItems.$inferInsert,
	"id" | "purchaseOrderId" | "position"
>;
export type PurchaseOrderHistoryInput = Omit<
	typeof purchaseOrderHistory.$inferInsert,
	"id" | "purchaseOrderId" | "createdAt"
>;

/** Columns of an order in the list, with its supplier. */
export const purchaseOrdersListSelect = {
	id: purchaseOrders.id,
	number: purchaseOrders.number,
	status: purchaseOrders.status,
	origin: purchaseOrders.origin,
	supplier: { id: suppliers.id, name: suppliers.name },
	expectedAt: purchaseOrders.expectedAt,
	createdAt: purchaseOrders.createdAt,
};

export const purchaseOrdersListJoins = [
	{
		type: "inner" as const,
		table: suppliers,
		on: eq(suppliers.id, purchaseOrders.supplierId),
	},
];

/** @description Data access layer for purchase orders */
export class PurchaseOrdersRepository {
	static buildListFilter(
		companyId: string,
		filters: {
			status?: (typeof purchaseOrders.$inferSelect)["status"];
			supplierId?: string;
		}
	) {
		const conditions: SQL[] = [eq(purchaseOrders.companyId, companyId)];

		if (filters.status) {
			conditions.push(eq(purchaseOrders.status, filters.status));
		}
		if (filters.supplierId) {
			conditions.push(eq(purchaseOrders.supplierId, filters.supplierId));
		}

		return and(...conditions);
	}

	/** Number of lines and total of each order. */
	static async queryTotals(purchaseOrderIds: string[]) {
		if (purchaseOrderIds.length === 0) {
			return new Map<string, { itemCount: number; total: number }>();
		}

		const rows = await db
			.select({
				purchaseOrderId: purchaseOrderItems.purchaseOrderId,
				itemCount: count(),
				total: sql<string>`SUM(${purchaseOrderItems.quantity} * ${purchaseOrderItems.unitCost})`,
			})
			.from(purchaseOrderItems)
			.where(inArray(purchaseOrderItems.purchaseOrderId, purchaseOrderIds))
			.groupBy(purchaseOrderItems.purchaseOrderId);

		return new Map(
			rows.map((row) => [
				row.purchaseOrderId,
				{ itemCount: row.itemCount, total: Number(row.total) },
			])
		);
	}

	/**
	 * The orders of these statuses still waiting for units of each part, newest
	 * first. A line that arrived in full or was marked unavailable waits for none.
	 */
	static async queryOrdersAwaitingParts(
		companyId: string,
		partIds: string[],
		statuses: (typeof purchaseOrders.$inferSelect)["status"][]
	) {
		return await db
			.select({
				partId: purchaseOrderItems.partId,
				id: purchaseOrders.id,
				number: purchaseOrders.number,
				status: purchaseOrders.status,
			})
			.from(purchaseOrderItems)
			.innerJoin(
				purchaseOrders,
				eq(purchaseOrders.id, purchaseOrderItems.purchaseOrderId)
			)
			.leftJoin(
				stockMovements,
				eq(stockMovements.purchaseOrderItemId, purchaseOrderItems.id)
			)
			.where(
				and(
					eq(purchaseOrders.companyId, companyId),
					inArray(purchaseOrders.status, statuses),
					inArray(purchaseOrderItems.partId, partIds),
					eq(purchaseOrderItems.unavailable, false)
				)
			)
			.groupBy(
				purchaseOrderItems.id,
				purchaseOrderItems.quantity,
				purchaseOrders.id
			)
			.having(
				sql`COALESCE(SUM(${stockMovements.quantity}), 0) < ${purchaseOrderItems.quantity}`
			)
			.orderBy(desc(purchaseOrders.number));
	}

	static async queryOrder(purchaseOrderId: string, companyId: string) {
		const [order] = await db
			.select({
				id: purchaseOrders.id,
				number: purchaseOrders.number,
				status: purchaseOrders.status,
				origin: purchaseOrders.origin,
				notes: purchaseOrders.notes,
				sentTo: purchaseOrders.sentTo,
				expectedAt: purchaseOrders.expectedAt,
				trackingCode: purchaseOrders.trackingCode,
				createdAt: purchaseOrders.createdAt,
				supplier: {
					id: suppliers.id,
					name: suppliers.name,
					email: suppliers.email,
				},
			})
			.from(purchaseOrders)
			.innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
			.where(
				and(
					eq(purchaseOrders.id, purchaseOrderId),
					eq(purchaseOrders.companyId, companyId)
				)
			)
			.limit(1);
		return order ?? null;
	}

	/** Lines of an order, each with what already arrived of it. */
	static async queryItems(purchaseOrderId: string, executor: DbExecutor = db) {
		const rows = await executor
			.select({
				id: purchaseOrderItems.id,
				partId: purchaseOrderItems.partId,
				sku: purchaseOrderItems.sku,
				name: purchaseOrderItems.name,
				quantity: purchaseOrderItems.quantity,
				unitCost: purchaseOrderItems.unitCost,
				unavailable: purchaseOrderItems.unavailable,
				receivedQuantity: sql<string>`COALESCE(SUM(${stockMovements.quantity}), 0)`,
			})
			.from(purchaseOrderItems)
			.leftJoin(
				stockMovements,
				eq(stockMovements.purchaseOrderItemId, purchaseOrderItems.id)
			)
			.where(eq(purchaseOrderItems.purchaseOrderId, purchaseOrderId))
			.groupBy(purchaseOrderItems.id)
			.orderBy(purchaseOrderItems.position);

		return rows.map((row) => ({
			...row,
			receivedQuantity: Number(row.receivedQuantity),
		}));
	}

	/** The shop and the supplier of an order, as the PDF and the email print them. */
	static async queryParties(purchaseOrderId: string) {
		const [row] = await db
			.select({
				company: {
					name: companies.name,
					cnpj: companies.cnpj,
					address: companies.address,
					email: companies.email,
					phone: companies.phone,
					website: companies.website,
					logoUrl: companies.logoUrl,
				},
				supplier: {
					name: suppliers.name,
					cnpj: suppliers.cnpj,
					contact: suppliers.contact,
					email: suppliers.email,
					phone: suppliers.phone,
				},
			})
			.from(purchaseOrders)
			.innerJoin(companies, eq(companies.id, purchaseOrders.companyId))
			.innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
			.where(eq(purchaseOrders.id, purchaseOrderId))
			.limit(1);
		return row ?? null;
	}

	static async queryHistory(purchaseOrderId: string) {
		return await db
			.select({
				fromStatus: purchaseOrderHistory.fromStatus,
				toStatus: purchaseOrderHistory.toStatus,
				actorType: purchaseOrderHistory.actorType,
				employee: { id: employees.id, name: employees.name },
				note: purchaseOrderHistory.note,
				createdAt: purchaseOrderHistory.createdAt,
			})
			.from(purchaseOrderHistory)
			.leftJoin(employees, eq(employees.id, purchaseOrderHistory.employeeId))
			.where(eq(purchaseOrderHistory.purchaseOrderId, purchaseOrderId))
			.orderBy(
				desc(purchaseOrderHistory.createdAt),
				desc(purchaseOrderHistory.id)
			);
	}

	static async querySupplierOfCompany(supplierId: string, companyId: string) {
		const [supplier] = await db
			.select({ id: suppliers.id })
			.from(suppliers)
			.where(
				and(eq(suppliers.id, supplierId), eq(suppliers.companyId, companyId))
			)
			.limit(1);
		return supplier ?? null;
	}

	/** The parts among `partIds` that belong to the company. */
	static async queryPartsOfCompany(partIds: string[], companyId: string) {
		return await db
			.select({
				id: parts.id,
				sku: parts.sku,
				name: parts.name,
				costPrice: parts.costPrice,
				supplierId: parts.supplierId,
			})
			.from(parts)
			.where(and(inArray(parts.id, partIds), eq(parts.companyId, companyId)));
	}

	static async queryEmployeeId(userId: string, companyId: string) {
		const [employee] = await db
			.select({ id: employees.id })
			.from(employees)
			.where(
				and(eq(employees.userId, userId), eq(employees.companyId, companyId))
			)
			.limit(1);
		return employee?.id ?? null;
	}

	/**
	 * Insert the order with the next number of the company. The company row is
	 * locked so concurrent orders can't take the same number.
	 */
	static async insertOrder(
		tx: Transaction,
		values: Omit<PurchaseOrderInsert, "id" | "number">
	) {
		await tx
			.select({ id: companies.id })
			.from(companies)
			.where(eq(companies.id, values.companyId))
			.for("update");

		const [{ next }] = await tx
			.select({
				next: sql<number>`COALESCE(MAX(${purchaseOrders.number}), 0) + 1`,
			})
			.from(purchaseOrders)
			.where(eq(purchaseOrders.companyId, values.companyId))
			// A locking read sees orders committed after this transaction started.
			.for("update");

		const id = createId();
		const number = Number(next);
		await tx.insert(purchaseOrders).values({ ...values, id, number });

		return { id, number };
	}

	/**
	 * The status of an order, with its row locked until the transaction ends, so
	 * that two changes at once can't both pass the same status check.
	 */
	static async lockOrder(
		tx: Transaction,
		purchaseOrderId: string,
		companyId: string
	) {
		const [order] = await tx
			.select({
				status: purchaseOrders.status,
				supplierId: purchaseOrders.supplierId,
			})
			.from(purchaseOrders)
			.where(
				and(
					eq(purchaseOrders.id, purchaseOrderId),
					eq(purchaseOrders.companyId, companyId)
				)
			)
			.for("update");
		return order ?? null;
	}

	static async updateOrder(
		tx: Transaction,
		purchaseOrderId: string,
		values: Partial<PurchaseOrderInsert>
	) {
		await tx
			.update(purchaseOrders)
			.set(values)
			.where(eq(purchaseOrders.id, purchaseOrderId));
	}

	/** Replace the lines of a draft, keeping the order they were sent in. */
	static async replaceItems(
		tx: Transaction,
		purchaseOrderId: string,
		items: PurchaseOrderItemInput[]
	) {
		await tx
			.delete(purchaseOrderItems)
			.where(eq(purchaseOrderItems.purchaseOrderId, purchaseOrderId));
		await tx.insert(purchaseOrderItems).values(
			items.map((item, position) => ({
				...item,
				purchaseOrderId,
				position,
			}))
		);
	}

	static async insertHistory(
		tx: Transaction,
		purchaseOrderId: string,
		entry: PurchaseOrderHistoryInput
	) {
		await tx.insert(purchaseOrderHistory).values({ ...entry, purchaseOrderId });
	}
}
