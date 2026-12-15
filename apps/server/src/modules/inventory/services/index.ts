import { stockMovements } from "@fixr/db/schema";
import type { jwtPayload } from "@fixr/schemas/auth";
import type {
	getStockMovementsQuerySchema,
	stockAdjustmentRequestSchema,
} from "@fixr/schemas/inventory";
import type { FastifyReply } from "fastify";
import type { z } from "zod";
import { AppError } from "../../../core/lib/app-error";
import {
	getPaginatedCount,
	getPaginatedRecords,
	paginationMeta,
} from "../../../core/lib/pagination";
import { apiResponse, paginatedData } from "../../../core/lib/response";
import { inTransaction } from "../../../core/lib/transaction";
import { PartsRepository } from "../../parts/repositories";
import {
	InventoryRepository,
	type StockMovementType,
	stockMovementsListJoins,
	stockMovementsListSelect,
} from "../repositories";
import { consumePendingPartLines, usesParts } from "./consume";
import { buildDailyTrend, trendsStart } from "./trends";

/** How many of the parts most below their minimum the summary lists. */
const LOWEST_PARTS = 5;

type UserJwt = z.infer<typeof jwtPayload>;
type StockAdjustmentRequest = z.infer<typeof stockAdjustmentRequestSchema>;

/**
 * The older `{ delta }` body as a typed adjustment: a positive amount is an
 * entry, a negative one an exit.
 */
function normalizeAdjustment(data: StockAdjustmentRequest) {
	if ("delta" in data) {
		return data.delta > 0
			? { type: "manual_entry" as const, quantity: data.delta }
			: { type: "manual_exit" as const, quantity: -data.delta };
	}
	return data;
}

/** @description Business logic for the stock: adjustments, movements and parts used by orders */
export class InventoryService {
	/** Resolve the caller's company, refusing a subdomain that isn't theirs. */
	private static resolveCompanyId(userJwt: UserJwt, subdomain: string) {
		if (!userJwt.company) {
			throw new AppError("INVENTORY_COMPANY_NOT_FOUND");
		}
		if (userJwt.company.subdomain !== subdomain) {
			throw new AppError("INVENTORY_NOT_ALLOWED");
		}
		return userJwt.company.id;
	}

	static async adjustStock({
		userJwt,
		subdomain,
		partId,
		data,
		response,
	}: {
		userJwt: UserJwt;
		subdomain: string;
		partId: string;
		data: StockAdjustmentRequest;
		response: FastifyReply;
	}) {
		const companyId = InventoryService.resolveCompanyId(userJwt, subdomain);
		const [part, employeeId] = await Promise.all([
			InventoryRepository.queryPartOfCompany(partId, companyId),
			InventoryRepository.queryEmployeeId(userJwt.id, companyId),
		]);
		if (!part) {
			throw new AppError("INVENTORY_PART_NOT_FOUND");
		}

		const adjustment = normalizeAdjustment(data);
		const reason = "reason" in adjustment ? (adjustment.reason ?? null) : null;

		const movement = await inTransaction(async (tx) => {
			let type: StockMovementType = adjustment.type;
			let quantity: number;

			if (adjustment.type === "correction") {
				const current = await InventoryRepository.queryStockForUpdate(
					tx,
					partId
				);
				quantity = adjustment.countedStock - (current ?? 0);
				if (quantity === 0) {
					throw new AppError("INVENTORY_CORRECTION_UNCHANGED");
				}
				type = "correction";
			} else {
				quantity =
					adjustment.type === "manual_entry"
						? adjustment.quantity
						: -adjustment.quantity;
			}

			const moved = await InventoryRepository.move(tx, {
				partId,
				type,
				quantity,
				reason,
				employeeId,
			});
			if (!moved) {
				throw new AppError("INVENTORY_STOCK_INSUFFICIENT");
			}
			return moved;
		});

		const updated = await PartsRepository.queryPartById(partId);

		return response.status(200).send(
			apiResponse({
				status: 200,
				error: null,
				code: "adjust_part_stock_success",
				message: "Part stock adjusted successfully.",
				data: {
					...updated,
					movement: {
						id: movement.id,
						type: movement.type,
						quantity: movement.quantity,
						balanceAfter: movement.balanceAfter,
						reason: movement.reason,
					},
				},
			})
		);
	}

	static async listMovements({
		userJwt,
		subdomain,
		page,
		perPage,
		partId,
		type,
		response,
	}: {
		userJwt: UserJwt;
		subdomain: string;
		response: FastifyReply;
	} & z.infer<typeof getStockMovementsQuerySchema>) {
		const companyId = InventoryService.resolveCompanyId(userJwt, subdomain);
		const PER_PAGE = perPage ?? 20;
		const filter = InventoryRepository.buildMovementsFilter(companyId, {
			partId,
			type,
		});

		const [records, totalRecords] = await Promise.all([
			getPaginatedRecords({
				table: stockMovements,
				select: stockMovementsListSelect,
				skip: (page - 1) * PER_PAGE,
				take: PER_PAGE,
				where: filter,
				order: InventoryRepository.movementsOrder(),
				joins: stockMovementsListJoins,
			}),
			getPaginatedCount({
				table: stockMovements,
				where: filter,
				joins: stockMovementsListJoins.slice(0, 1),
			}),
		]);

		const pagination = paginationMeta({
			page,
			perPage: PER_PAGE,
			totalRecords,
			recordsOnPage: records.length,
		});
		if (!pagination) {
			throw new AppError("INVENTORY_PAGE_OUT_OF_BOUNDS");
		}

		return response.status(200).send(
			apiResponse({
				status: 200,
				error: null,
				code: "list_stock_movements_success",
				message: "Stock movements retrieved successfully.",
				data: paginatedData({
					// Purchase orders arrive in a later change; the field is already in the contract.
					records: records.map((record) => ({
						...(record as object),
						purchaseOrder: null,
					})),
					pagination,
				}),
			})
		);
	}

	/**
	 * Counts for the top of the inventory page, with what its charts draw: the
	 * stock value and the units in and out per day, the parts most below their
	 * minimum, and the orders waiting for a part.
	 */
	static async getSummary({
		userJwt,
		subdomain,
		response,
	}: {
		userJwt: UserJwt;
		subdomain: string;
		response: FastifyReply;
	}) {
		const companyId = InventoryService.resolveCompanyId(userJwt, subdomain);
		const now = new Date();

		const [counts, movements, stockLevels, lowestParts, ordersWaitingParts] =
			await Promise.all([
				InventoryRepository.querySummary(companyId),
				InventoryRepository.queryMovementsSince(companyId, trendsStart(now)),
				InventoryRepository.queryStockLevels(companyId),
				InventoryRepository.queryLowestParts(companyId, LOWEST_PARTS),
				InventoryRepository.queryOrdersWaitingParts(companyId),
			]);

		return response.status(200).send(
			apiResponse({
				status: 200,
				error: null,
				code: "get_inventory_summary_success",
				message: "Inventory summary retrieved successfully.",
				data: {
					...counts,
					ordersWaitingParts,
					lowestParts,
					daily: buildDailyTrend({
						movements,
						parts: stockLevels,
						currentValue: counts.totalValue,
						now,
					}),
				},
			})
		);
	}

	/** Try again to take from the stock the part lines of an approved order that were short. */
	static async consumeServiceOrder({
		userJwt,
		subdomain,
		serviceOrderId,
		response,
	}: {
		userJwt: UserJwt;
		subdomain: string;
		serviceOrderId: string;
		response: FastifyReply;
	}) {
		const companyId = InventoryService.resolveCompanyId(userJwt, subdomain);
		const employeeId = await InventoryRepository.queryEmployeeId(
			userJwt.id,
			companyId
		);

		const result = await inTransaction(async (tx) => {
			const serviceOrder = await InventoryRepository.queryServiceOrderForUpdate(
				tx,
				serviceOrderId,
				companyId
			);
			if (!serviceOrder) {
				throw new AppError("INVENTORY_SERVICE_ORDER_NOT_FOUND");
			}
			if (!usesParts(serviceOrder.status)) {
				throw new AppError("INVENTORY_SERVICE_ORDER_NOT_APPROVED");
			}
			return await consumePendingPartLines(tx, {
				serviceOrderId,
				employeeId,
			});
		});

		return response.status(200).send(
			apiResponse({
				status: 200,
				error: null,
				code: "consume_service_order_parts_success",
				message: "The order's parts were taken from the stock where possible.",
				data: result,
			})
		);
	}
}
