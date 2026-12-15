import { permissions } from "@fixr/permissions";
import type { userJWT } from "@fixr/schemas/auth";
import { getCompanyNestedDataSchema } from "@fixr/schemas/companies";
import {
	getStockMovementsQuerySchema,
	stockAdjustmentRequestSchema,
} from "@fixr/schemas/inventory";
import { partIdParamsSchema } from "@fixr/schemas/parts";
import { serviceOrderIdParamsSchema } from "@fixr/schemas/service-orders";
import type { z } from "zod";
import { inventoryDocs } from "../../../core/docs/inventory.docs";
import type { FastifyTypedInstance } from "../../../core/interfaces/fastify";
import { authenticateEmployeeOrApiKey } from "../../../core/middlewares/authenticate-employee-or-api-key";
import { requirePermission } from "../../../core/middlewares/rbac";
import { withErrorHandler } from "../../../core/middlewares/with-error-handler";
import { InventoryController } from "../controllers";

/**
 * @description Inventory routes plugin, registered under `/companies/:subdomain`.
 * The stock adjustment keeps its path under `/parts`, where clients already
 * call it; everything else lives under `/inventory`.
 */
export function inventoryRoutes(fastify: FastifyTypedInstance) {
	fastify.post(
		"/parts/:partId/stock-adjustments",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.inventory.adjust),
			],
			schema: inventoryDocs.adjustStockSchema,
		},
		withErrorHandler(async (request, response) => {
			const userJwt = request.user as z.infer<typeof userJWT>;
			const { partId } = partIdParamsSchema.parse(request.params);
			const { subdomain } = getCompanyNestedDataSchema.parse(request.params);
			const data = stockAdjustmentRequestSchema.parse(request.body);

			await InventoryController.adjustStock({
				userJwt,
				subdomain,
				partId,
				data,
				response,
			});
		})
	);

	fastify.get(
		"/inventory/movements",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.inventory.read),
			],
			schema: inventoryDocs.listMovementsSchema,
		},
		withErrorHandler(async (request, response) => {
			const userJwt = request.user as z.infer<typeof userJWT>;
			const { subdomain } = getCompanyNestedDataSchema.parse(request.params);
			const query = getStockMovementsQuerySchema.parse(request.query);

			await InventoryController.listMovements({
				userJwt,
				subdomain,
				response,
				...query,
			});
		})
	);

	fastify.get(
		"/inventory/summary",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.inventory.read),
			],
			schema: inventoryDocs.getSummarySchema,
		},
		withErrorHandler(async (request, response) => {
			const userJwt = request.user as z.infer<typeof userJWT>;
			const { subdomain } = getCompanyNestedDataSchema.parse(request.params);

			await InventoryController.getSummary({ userJwt, subdomain, response });
		})
	);

	fastify.post(
		"/inventory/service-orders/:serviceOrderId/consume",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.inventory.adjust),
			],
			schema: inventoryDocs.consumeServiceOrderSchema,
		},
		withErrorHandler(async (request, response) => {
			const userJwt = request.user as z.infer<typeof userJWT>;
			const { subdomain } = getCompanyNestedDataSchema.parse(request.params);
			const { serviceOrderId } = serviceOrderIdParamsSchema.parse(
				request.params
			);

			await InventoryController.consumeServiceOrder({
				userJwt,
				subdomain,
				serviceOrderId,
				response,
			});
		})
	);
}
