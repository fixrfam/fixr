import type { jwtPayload } from "@fixr/schemas/auth";
import type {
	getStockMovementsQuerySchema,
	stockAdjustmentRequestSchema,
} from "@fixr/schemas/inventory";
import type { FastifyReply } from "fastify";
import type { z } from "zod";
import { InventoryService } from "../services";

type UserJwt = z.infer<typeof jwtPayload>;

/** @description Inventory request handlers */
export class InventoryController {
	static adjustStock(params: {
		userJwt: UserJwt;
		subdomain: string;
		partId: string;
		data: z.infer<typeof stockAdjustmentRequestSchema>;
		response: FastifyReply;
	}) {
		return InventoryService.adjustStock(params);
	}

	static listMovements(
		params: {
			userJwt: UserJwt;
			subdomain: string;
			response: FastifyReply;
		} & z.infer<typeof getStockMovementsQuerySchema>
	) {
		return InventoryService.listMovements(params);
	}

	static getSummary(params: {
		userJwt: UserJwt;
		subdomain: string;
		response: FastifyReply;
	}) {
		return InventoryService.getSummary(params);
	}

	static consumeServiceOrder(params: {
		userJwt: UserJwt;
		subdomain: string;
		serviceOrderId: string;
		response: FastifyReply;
	}) {
		return InventoryService.consumeServiceOrder(params);
	}
}
