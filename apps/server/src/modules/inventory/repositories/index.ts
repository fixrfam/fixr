import {
	and,
	type DbExecutor,
	db,
	desc,
	eq,
	gte,
	isNotNull,
	isNull,
	type SQL,
	sql,
	type Transaction,
} from "@fixr/db/connection";
import {
	employees,
	parts,
	serviceOrderItems,
	serviceOrders,
	stockMovements,
	type stockMovementTypeValues,
} from "@fixr/db/schema";
import { createId } from "@paralleldrive/cuid2";
import { InvalidateCache } from "../../../shared/infra/cache";

export type StockMovementType = (typeof stockMovementTypeValues)[number];

export interface MoveInput {
	partId: string;
	type: StockMovementType;
	/** Signed: positive enters the stock, negative leaves it. Never 0. */
	quantity: number;
	reason?: string | null;
	/** Who did it; null when the system did. */
	employeeId: string | null;
	/** The part line of a service order, on `service_order` movements only. */
	serviceOrderItemId?: string | null;
}

/** Columns of a movement in the list, with what it points to. */
export const stockMovementsListSelect = {
	id: stockMovements.id,
	type: stockMovements.type,
	quantity: stockMovements.quantity,
	balanceAfter: stockMovements.balanceAfter,
	reason: stockMovements.reason,
	createdAt: stockMovements.createdAt,
	part: { id: parts.id, sku: parts.sku, name: parts.name },
	employee: { id: employees.id, name: employees.name },
	serviceOrder: { id: serviceOrders.id, number: serviceOrders.number },
};

export const stockMovementsListJoins = [
	{
		type: "inner" as const,
		table: parts,
		on: eq(parts.id, stockMovements.partId),
	},
	{
		type: "left" as const,
		table: employees,
		on: eq(employees.id, stockMovements.employeeId),
	},
	{
		type: "left" as const,
		table: serviceOrderItems,
		on: eq(serviceOrderItems.id, stockMovements.serviceOrderItemId),
	},
	{
		type: "left" as const,
		table: serviceOrders,
		on: eq(serviceOrders.id, serviceOrderItems.serviceOrderId),
	},
];

/** @description Data access layer for the stock and its movements */
export class InventoryRepository {
	/**
	 * The only way `parts.stock` changes: adds `quantity` in one atomic
	 * statement (refused when the result would be negative) and records the
	 * movement with the balance it left, in the same transaction.
	 *
	 * Returns `null`, changing nothing, when there isn't enough stock.
	 */
	@InvalidateCache({ patterns: ["parts:*", "services:*"] })
	static async move(tx: Transaction, input: MoveInput) {
		const [result] = await tx
			.update(parts)
			.set({ stock: sql`${parts.stock} + ${input.quantity}` })
			.where(
				and(
					eq(parts.id, input.partId),
					gte(sql`${parts.stock} + ${input.quantity}`, 0)
				)
			);
		if (result.affectedRows === 0) {
			return null;
		}

		// The row is locked by the update above, so this is the balance it left.
		const [{ stock }] = await tx
			.select({ stock: parts.stock })
			.from(parts)
			.where(eq(parts.id, input.partId));

		const movement = {
			id: createId(),
			partId: input.partId,
			type: input.type,
			quantity: input.quantity,
			balanceAfter: stock,
			reason: input.reason ?? null,
			employeeId: input.employeeId,
			serviceOrderItemId: input.serviceOrderItemId ?? null,
		};
		await tx.insert(stockMovements).values(movement);

		return movement;
	}

	/** The part's current stock, locking the row until the transaction ends. */
	static async queryStockForUpdate(tx: Transaction, partId: string) {
		const [part] = await tx
			.select({ stock: parts.stock })
			.from(parts)
			.where(eq(parts.id, partId))
			.for("update");
		return part?.stock ?? null;
	}

	static async queryPartOfCompany(partId: string, companyId: string) {
		const [part] = await db
			.select({ id: parts.id })
			.from(parts)
			.where(and(eq(parts.id, partId), eq(parts.companyId, companyId)))
			.limit(1);
		return part ?? null;
	}

	/** The caller's employee record in the company; null for an integration key without one. */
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

	static buildMovementsFilter(
		companyId: string,
		filters: { partId?: string; type?: StockMovementType }
	) {
		const conditions: SQL[] = [eq(parts.companyId, companyId)];
		if (filters.partId) {
			conditions.push(eq(stockMovements.partId, filters.partId));
		}
		if (filters.type) {
			conditions.push(eq(stockMovements.type, filters.type));
		}
		return and(...conditions);
	}

	static movementsOrder() {
		return [desc(stockMovements.createdAt), desc(stockMovements.id)];
	}

	/** Counts for the top of the inventory page. */
	static async querySummary(companyId: string) {
		const [summary] = await db
			.select({
				lowStock: sql<
					string | null
				>`SUM(CASE WHEN ${parts.minStock} > 0 AND ${parts.stock} <= ${parts.minStock} THEN 1 ELSE 0 END)`,
				outOfStock: sql<
					string | null
				>`SUM(CASE WHEN ${parts.stock} = 0 THEN 1 ELSE 0 END)`,
				totalValue: sql<
					string | null
				>`SUM(${parts.stock} * ${parts.costPrice})`,
			})
			.from(parts)
			.where(eq(parts.companyId, companyId));

		return {
			lowStock: Number(summary?.lowStock ?? 0),
			outOfStock: Number(summary?.outOfStock ?? 0),
			totalValue: Number(summary?.totalValue ?? 0),
		};
	}

	/**
	 * The order's status, locking the order so two attempts to take its parts
	 * from the stock can't run at the same time.
	 */
	static async queryServiceOrderForUpdate(
		tx: Transaction,
		serviceOrderId: string,
		companyId: string
	) {
		const [serviceOrder] = await tx
			.select({ id: serviceOrders.id, status: serviceOrders.status })
			.from(serviceOrders)
			.where(
				and(
					eq(serviceOrders.id, serviceOrderId),
					eq(serviceOrders.companyId, companyId)
				)
			)
			.for("update");
		return serviceOrder ?? null;
	}

	/** Part lines of the order that weren't taken from the stock yet. */
	static async queryPendingPartLines(
		executor: DbExecutor,
		serviceOrderId: string
	) {
		return await executor
			.select({
				id: serviceOrderItems.id,
				partId: serviceOrderItems.partId,
				quantity: serviceOrderItems.quantity,
			})
			.from(serviceOrderItems)
			.leftJoin(
				stockMovements,
				eq(stockMovements.serviceOrderItemId, serviceOrderItems.id)
			)
			.where(
				and(
					eq(serviceOrderItems.serviceOrderId, serviceOrderId),
					eq(serviceOrderItems.type, "part"),
					isNotNull(serviceOrderItems.partId),
					isNull(stockMovements.id)
				)
			)
			.orderBy(serviceOrderItems.createdAt, serviceOrderItems.id);
	}
}
