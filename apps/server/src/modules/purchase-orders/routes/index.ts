import { permissions } from "@fixr/permissions";
import type { userJWT } from "@fixr/schemas/auth";
import { getCompanyNestedDataSchema } from "@fixr/schemas/companies";
import {
	cancelPurchaseOrderSchema,
	createPurchaseOrderSchema,
	getOpenPurchaseOrdersQuerySchema,
	getPurchaseOrdersQuerySchema,
	patchPurchaseOrderSchema,
	purchaseOrderIdParamsSchema,
	receivePurchaseOrderSchema,
} from "@fixr/schemas/purchase-orders";
import type { FastifyRequest } from "fastify";
import type { z } from "zod";
import { purchaseOrdersDocs } from "../../../core/docs/purchase-orders.docs";
import type { FastifyTypedInstance } from "../../../core/interfaces/fastify";
import { requestLocale } from "../../../core/lib/locale";
import { authenticateEmployeeOrApiKey } from "../../../core/middlewares/authenticate-employee-or-api-key";
import { requirePermission } from "../../../core/middlewares/rbac";
import { withErrorHandler } from "../../../core/middlewares/with-error-handler";
import { PurchaseOrdersController } from "../controllers";

/** Session and company of the request. */
function caller(request: FastifyRequest) {
	return {
		userJwt: request.user as z.infer<typeof userJWT>,
		subdomain: getCompanyNestedDataSchema.parse(request.params).subdomain,
	};
}

const orderId = (request: FastifyRequest) =>
	purchaseOrderIdParamsSchema.parse(request.params).purchaseOrderId;

/** @description Purchase orders routes plugin */
export function purchaseOrdersRoutes(fastify: FastifyTypedInstance) {
	fastify.get(
		"/",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.purchaseOrders.read),
			],
			schema: purchaseOrdersDocs.listPurchaseOrdersSchema,
		},
		withErrorHandler(async (request, response) => {
			await PurchaseOrdersController.list({
				...caller(request),
				...getPurchaseOrdersQuerySchema.parse(request.query),
				response,
			});
		})
	);

	fastify.get(
		"/open",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.purchaseOrders.read),
			],
			schema: purchaseOrdersDocs.listOpenPurchaseOrdersSchema,
		},
		withErrorHandler(async (request, response) => {
			await PurchaseOrdersController.listOpen({
				...caller(request),
				...getOpenPurchaseOrdersQuerySchema.parse(request.query),
				response,
			});
		})
	);

	fastify.get(
		"/:purchaseOrderId",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.purchaseOrders.read),
			],
			schema: purchaseOrdersDocs.getPurchaseOrderSchema,
		},
		withErrorHandler(async (request, response) => {
			await PurchaseOrdersController.get({
				...caller(request),
				purchaseOrderId: orderId(request),
				response,
			});
		})
	);

	fastify.post(
		"/",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.purchaseOrders.create),
			],
			schema: purchaseOrdersDocs.createPurchaseOrderSchema,
		},
		withErrorHandler(async (request, response) => {
			await PurchaseOrdersController.create({
				...caller(request),
				data: createPurchaseOrderSchema.parse(request.body),
				response,
			});
		})
	);

	fastify.patch(
		"/:purchaseOrderId",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.purchaseOrders.update),
			],
			schema: purchaseOrdersDocs.patchPurchaseOrderSchema,
		},
		withErrorHandler(async (request, response) => {
			await PurchaseOrdersController.patch({
				...caller(request),
				purchaseOrderId: orderId(request),
				data: patchPurchaseOrderSchema.parse(request.body),
				response,
			});
		})
	);

	fastify.post(
		"/:purchaseOrderId/cancel",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.purchaseOrders.update),
			],
			schema: purchaseOrdersDocs.cancelPurchaseOrderSchema,
		},
		withErrorHandler(async (request, response) => {
			await PurchaseOrdersController.cancel({
				...caller(request),
				purchaseOrderId: orderId(request),
				note: cancelPurchaseOrderSchema.parse(request.body ?? {}).note,
				locale: requestLocale(request),
				response,
			});
		})
	);

	fastify.get(
		"/:purchaseOrderId/pdf",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.purchaseOrders.read),
			],
			schema: purchaseOrdersDocs.getPurchaseOrderPdfSchema,
		},
		withErrorHandler(async (request, response) => {
			await PurchaseOrdersController.getPdf({
				...caller(request),
				purchaseOrderId: orderId(request),
				locale: requestLocale(request),
				response,
			});
		})
	);

	fastify.post(
		"/:purchaseOrderId/receipts",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.purchaseOrders.receive),
			],
			schema: purchaseOrdersDocs.receivePurchaseOrderSchema,
		},
		withErrorHandler(async (request, response) => {
			await PurchaseOrdersController.receive({
				...caller(request),
				purchaseOrderId: orderId(request),
				data: receivePurchaseOrderSchema.parse(request.body),
				response,
			});
		})
	);

	fastify.post(
		"/:purchaseOrderId/send",
		{
			preHandler: [
				authenticateEmployeeOrApiKey,
				requirePermission(permissions.purchaseOrders.send),
			],
			schema: purchaseOrdersDocs.sendPurchaseOrderSchema,
		},
		withErrorHandler(async (request, response) => {
			await PurchaseOrdersController.send({
				...caller(request),
				purchaseOrderId: orderId(request),
				locale: requestLocale(request),
				response,
			});
		})
	);
}
