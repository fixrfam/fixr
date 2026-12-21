import { APP_NAME } from "@fixr/constants/app";
import { desc } from "@fixr/db/connection";
import { purchaseOrders } from "@fixr/db/schema";
import { createTranslator, type Locale } from "@fixr/i18n";
import { createEmailQueue, queueEmail } from "@fixr/mail/queue";
import type { jwtPayload } from "@fixr/schemas/auth";
import type {
	createPurchaseOrderSchema,
	getPurchaseOrdersQuerySchema,
	patchPurchaseOrderSchema,
	receivePurchaseOrderSchema,
} from "@fixr/schemas/purchase-orders";
import type { FastifyReply } from "fastify";
import type { z } from "zod";
import { redis } from "../../../config/redis";
import { events } from "../../../core/events";
import { AppError } from "../../../core/lib/app-error";
import {
	getPaginatedCount,
	getPaginatedRecords,
	paginationMeta,
} from "../../../core/lib/pagination";
import { apiResponse, paginatedData } from "../../../core/lib/response";
import { inTransaction } from "../../../core/lib/transaction";
import { tryCatch } from "../../../core/lib/try-catch";
import { fetchLogo } from "../../estimates/pdf/render";
import { orderNumber } from "../pdf/purchase-order-document";
import { purchaseOrderFileName, renderPurchaseOrderPdf } from "../pdf/render";
import {
	type PurchaseOrderItemInput,
	PurchaseOrdersRepository,
	purchaseOrdersListJoins,
	purchaseOrdersListSelect,
} from "../repositories";
import { canTransition, OPEN_STATUSES } from "./status";

type UserJwt = z.infer<typeof jwtPayload>;
type ItemRequest = z.infer<typeof createPurchaseOrderSchema>["items"][number];

interface Caller {
	userJwt: UserJwt;
	subdomain: string;
	response: FastifyReply;
}

const toCents = (value: number) => Math.round(value * 100) / 100;

/** @description Business logic for purchase orders */
export class PurchaseOrdersService {
	/** Resolve the caller's company, refusing a subdomain that isn't theirs. */
	private static resolveCompanyId(userJwt: UserJwt, subdomain: string) {
		if (!userJwt.company) {
			throw new AppError("PURCHASE_ORDER_COMPANY_NOT_FOUND");
		}
		if (userJwt.company.subdomain !== subdomain) {
			throw new AppError("PURCHASE_ORDER_NOT_ALLOWED");
		}
		return userJwt.company.id;
	}

	/**
	 * The lines of an order, with the SKU, name and cost of each part copied.
	 * Another company's part is reported as not found, and every part has to be
	 * one the order's supplier sells.
	 */
	private static async buildItems(
		requested: ItemRequest[],
		companyId: string,
		supplierId: string
	): Promise<PurchaseOrderItemInput[]> {
		const found = await PurchaseOrdersRepository.queryPartsOfCompany(
			requested.map((item) => item.partId),
			companyId
		);
		const byId = new Map(found.map((part) => [part.id, part]));

		return requested.map((item) => {
			const part = byId.get(item.partId);
			if (!part) {
				throw new AppError("PURCHASE_ORDER_PART_NOT_FOUND");
			}
			if (part.supplierId !== supplierId) {
				throw new AppError("PURCHASE_ORDER_PART_OTHER_SUPPLIER");
			}
			return {
				partId: part.id,
				sku: part.sku,
				name: part.name,
				quantity: item.quantity,
				unitCost: item.unitCost ?? part.costPrice,
			};
		});
	}

	static async list({
		userJwt,
		subdomain,
		response,
		page,
		perPage,
		status,
		supplierId,
	}: Caller & z.infer<typeof getPurchaseOrdersQuerySchema>) {
		const companyId = PurchaseOrdersService.resolveCompanyId(
			userJwt,
			subdomain
		);
		const PER_PAGE = perPage ?? 10;
		const where = PurchaseOrdersRepository.buildListFilter(companyId, {
			status,
			supplierId,
		});

		const [rows, totalRecords] = await Promise.all([
			getPaginatedRecords({
				table: purchaseOrders,
				select: purchaseOrdersListSelect,
				joins: purchaseOrdersListJoins,
				skip: (page - 1) * PER_PAGE,
				take: PER_PAGE,
				where,
				// The number is unique in the company and grows with each order.
				order: desc(purchaseOrders.number),
			}),
			getPaginatedCount({ table: purchaseOrders, where }),
		]);

		const pagination = paginationMeta({
			page,
			perPage: PER_PAGE,
			totalRecords,
			recordsOnPage: rows.length,
		});
		if (!pagination) {
			throw new AppError("PURCHASE_ORDER_PAGE_OUT_OF_BOUNDS");
		}

		const orders = rows as { id: string }[];
		const totals = await PurchaseOrdersRepository.queryTotals(
			orders.map((order) => order.id)
		);
		const records = orders.map((order) => ({
			...order,
			itemCount: totals.get(order.id)?.itemCount ?? 0,
			total: totals.get(order.id)?.total ?? 0,
		}));

		return response.status(200).send(
			apiResponse({
				status: 200,
				error: null,
				code: "list_purchase_orders_success",
				message: "Purchase orders retrieved successfully.",
				data: paginatedData({ records, pagination }),
			})
		);
	}

	/** For each of the parts, the orders that will still bring some of it. */
	static async listOpen({
		userJwt,
		subdomain,
		partIds,
		response,
	}: Caller & { partIds: string[] }) {
		const companyId = PurchaseOrdersService.resolveCompanyId(
			userJwt,
			subdomain
		);
		const rows = await PurchaseOrdersRepository.queryOrdersAwaitingParts(
			companyId,
			partIds,
			OPEN_STATUSES
		);
		const data = partIds.map((partId) => ({
			partId,
			orders: rows
				.filter((row) => row.partId === partId)
				.map(({ id, number, status }) => ({ id, number, status })),
		}));

		return response.status(200).send(
			apiResponse({
				status: 200,
				error: null,
				code: "list_open_purchase_orders_success",
				message: "Open purchase orders retrieved successfully.",
				data,
			})
		);
	}

	/** The order with its supplier, lines and history. */
	private static async detail(purchaseOrderId: string, companyId: string) {
		const order = await PurchaseOrdersRepository.queryOrder(
			purchaseOrderId,
			companyId
		);
		if (!order) {
			throw new AppError("PURCHASE_ORDER_NOT_FOUND");
		}
		const [items, history] = await Promise.all([
			PurchaseOrdersRepository.queryItems(purchaseOrderId),
			PurchaseOrdersRepository.queryHistory(purchaseOrderId),
		]);
		const total = toCents(
			items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0)
		);

		return { ...order, total, items, history };
	}

	static async get({
		userJwt,
		subdomain,
		purchaseOrderId,
		response,
	}: Caller & { purchaseOrderId: string }) {
		const companyId = PurchaseOrdersService.resolveCompanyId(
			userJwt,
			subdomain
		);

		return response.status(200).send(
			apiResponse({
				status: 200,
				error: null,
				code: "get_purchase_order_success",
				message: "Purchase order retrieved successfully.",
				data: await PurchaseOrdersService.detail(purchaseOrderId, companyId),
			})
		);
	}

	static async create({
		userJwt,
		subdomain,
		data,
		response,
	}: Caller & { data: z.infer<typeof createPurchaseOrderSchema> }) {
		const companyId = PurchaseOrdersService.resolveCompanyId(
			userJwt,
			subdomain
		);
		const supplier = await PurchaseOrdersRepository.querySupplierOfCompany(
			data.supplierId,
			companyId
		);
		if (!supplier) {
			throw new AppError("PURCHASE_ORDER_SUPPLIER_NOT_FOUND");
		}
		const [items, employeeId] = await Promise.all([
			PurchaseOrdersService.buildItems(data.items, companyId, supplier.id),
			PurchaseOrdersRepository.queryEmployeeId(userJwt.id, companyId),
		]);

		const created = await inTransaction(async (tx) => {
			const order = await PurchaseOrdersRepository.insertOrder(tx, {
				companyId,
				supplierId: supplier.id,
				createdBy: employeeId,
				notes: data.notes || null,
			});
			await PurchaseOrdersRepository.replaceItems(tx, order.id, items);
			await PurchaseOrdersRepository.insertHistory(tx, order.id, {
				fromStatus: null,
				toStatus: "draft",
				actorType: "employee",
				employeeId,
			});
			return order;
		});

		return response.status(201).send(
			apiResponse({
				status: 201,
				error: null,
				code: "create_purchase_order_success",
				message: "Purchase order created successfully.",
				data: created,
			})
		);
	}

	static async patch({
		userJwt,
		subdomain,
		purchaseOrderId,
		data,
		response,
	}: Caller & {
		purchaseOrderId: string;
		data: z.infer<typeof patchPurchaseOrderSchema>;
	}) {
		const companyId = PurchaseOrdersService.resolveCompanyId(
			userJwt,
			subdomain
		);
		await inTransaction(async (tx) => {
			const order = await PurchaseOrdersRepository.lockOrder(
				tx,
				purchaseOrderId,
				companyId
			);
			if (!order) {
				throw new AppError("PURCHASE_ORDER_NOT_FOUND");
			}
			if (order.status !== "draft") {
				throw new AppError("PURCHASE_ORDER_NOT_DRAFT");
			}
			if (data.items) {
				const items = await PurchaseOrdersService.buildItems(
					data.items,
					companyId,
					order.supplierId
				);
				await PurchaseOrdersRepository.replaceItems(tx, purchaseOrderId, items);
			}
			// Touches the order even when only its lines changed.
			await PurchaseOrdersRepository.updateOrder(tx, purchaseOrderId, {
				...(data.notes === undefined ? {} : { notes: data.notes || null }),
				updatedAt: new Date(),
			});
		});

		return response.status(200).send(
			apiResponse({
				status: 200,
				error: null,
				code: "patch_purchase_order_success",
				message: "Purchase order updated successfully.",
				data: await PurchaseOrdersService.detail(purchaseOrderId, companyId),
			})
		);
	}

	static async cancel({
		userJwt,
		subdomain,
		purchaseOrderId,
		note,
		locale,
		response,
	}: Caller & {
		purchaseOrderId: string;
		note?: string | null;
		locale: Locale;
	}) {
		const companyId = PurchaseOrdersService.resolveCompanyId(
			userJwt,
			subdomain
		);
		const employeeId = await PurchaseOrdersRepository.queryEmployeeId(
			userJwt.id,
			companyId
		);

		const previousStatus = await inTransaction(async (tx) => {
			const order = await PurchaseOrdersRepository.lockOrder(
				tx,
				purchaseOrderId,
				companyId
			);
			if (!order) {
				throw new AppError("PURCHASE_ORDER_NOT_FOUND");
			}
			if (!canTransition(order.status, "cancelled")) {
				throw new AppError("PURCHASE_ORDER_INVALID_TRANSITION");
			}
			await PurchaseOrdersRepository.updateOrder(tx, purchaseOrderId, {
				status: "cancelled",
			});
			await PurchaseOrdersRepository.insertHistory(tx, purchaseOrderId, {
				fromStatus: order.status,
				toStatus: "cancelled",
				actorType: "employee",
				employeeId,
				note: note || null,
			});
			return order.status;
		});

		const order = await PurchaseOrdersService.detail(
			purchaseOrderId,
			companyId
		);
		// A draft never reached the supplier, so there is nothing to take back.
		const supplierNotified =
			previousStatus !== "draft" &&
			(await PurchaseOrdersService.emailCancellation(order, locale));

		return response.status(200).send(
			apiResponse({
				status: 200,
				error: null,
				code: "cancel_purchase_order_success",
				message: "Purchase order cancelled successfully.",
				data: { ...order, supplierNotified },
			})
		);
	}

	/**
	 * Register what arrived of an order. The order becomes `received` once
	 * every available line arrived in full, `partially_received` until then.
	 * The stock follows through `purchaseOrder.received`.
	 */
	static async receive({
		userJwt,
		subdomain,
		purchaseOrderId,
		data,
		response,
	}: Caller & {
		purchaseOrderId: string;
		data: z.infer<typeof receivePurchaseOrderSchema>;
	}) {
		const companyId = PurchaseOrdersService.resolveCompanyId(
			userJwt,
			subdomain
		);
		const employeeId = await PurchaseOrdersRepository.queryEmployeeId(
			userJwt.id,
			companyId
		);

		const result = await inTransaction(async (tx) => {
			const order = await PurchaseOrdersRepository.lockOrder(
				tx,
				purchaseOrderId,
				companyId
			);
			if (!order) {
				throw new AppError("PURCHASE_ORDER_NOT_FOUND");
			}
			if (!canTransition(order.status, "partially_received")) {
				throw new AppError("PURCHASE_ORDER_INVALID_TRANSITION");
			}
			// Read after the lock, so another receipt's units are counted.
			const items = await PurchaseOrdersRepository.queryItems(
				purchaseOrderId,
				tx
			);
			const byId = new Map(items.map((item) => [item.id, item]));

			const lines = data.items.map(({ itemId, quantity }) => {
				const item = byId.get(itemId);
				if (!item) {
					throw new AppError("PURCHASE_ORDER_ITEM_NOT_FOUND");
				}
				if (!item.partId) {
					throw new AppError("PURCHASE_ORDER_ITEM_PART_DELETED");
				}
				if (item.receivedQuantity + quantity > item.quantity) {
					throw new AppError("PURCHASE_ORDER_RECEIPT_EXCEEDS_ORDERED");
				}
				item.receivedQuantity += quantity;
				return { purchaseOrderItemId: itemId, partId: item.partId, quantity };
			});

			const complete = items.every(
				(item) => item.unavailable || item.receivedQuantity >= item.quantity
			);
			const status = complete ? "received" : "partially_received";

			await PurchaseOrdersRepository.updateOrder(tx, purchaseOrderId, {
				status,
				// A second partial receipt keeps the status but still happened.
				updatedAt: new Date(),
			});
			await PurchaseOrdersRepository.insertHistory(tx, purchaseOrderId, {
				fromStatus: order.status,
				toStatus: status,
				actorType: "employee",
				employeeId,
				note: data.note || null,
			});
			await events.emit(tx, "purchaseOrder.received", {
				purchaseOrderId,
				companyId,
				employeeId,
				lines,
			});

			return {
				status,
				items: items.map(({ id, receivedQuantity }) => ({
					id,
					receivedQuantity,
				})),
			};
		});

		return response.status(200).send(
			apiResponse({
				status: 200,
				error: null,
				code: "receive_purchase_order_success",
				message: "Parts received successfully.",
				data: result,
			})
		);
	}

	/**
	 * Tell the supplier a sent order was cancelled. The cancellation is already
	 * committed and can't be repeated, so a failure is reported, not thrown.
	 */
	private static async emailCancellation(
		order: Awaited<ReturnType<typeof PurchaseOrdersService.detail>>,
		locale: Locale
	) {
		const { error } = await tryCatch(
			(async () => {
				const parties = await PurchaseOrdersRepository.queryParties(order.id);
				if (!parties) {
					throw new AppError("PURCHASE_ORDER_NOT_FOUND");
				}
				const { company, supplier } = parties;
				await queueEmail(createEmailQueue(redis), {
					job: "sendPurchaseOrderCancelledEmail",
					payload: {
						// Where the order went, even if the supplier's email changed since.
						to: order.sentTo ?? supplier.email,
						appName: APP_NAME,
						locale,
						replyTo: company.email ?? undefined,
						supplierName: supplier.name,
						companyName: company.name,
						companyContact: company.email ?? company.phone,
						number: orderNumber(order.number),
						total: createTranslator(locale).format.currency(order.total),
					},
				});
			})()
		);
		if (error) {
			console.error("Failed to queue the cancellation email", error);
		}
		return !error;
	}

	/** Render the PDF of an order of the company (also used by the email). */
	private static async buildPdf(
		purchaseOrderId: string,
		companyId: string,
		locale: Locale
	) {
		const order = await PurchaseOrdersService.detail(
			purchaseOrderId,
			companyId
		);
		const parties =
			await PurchaseOrdersRepository.queryParties(purchaseOrderId);
		if (!parties) {
			throw new AppError("PURCHASE_ORDER_NOT_FOUND");
		}

		const { logoUrl, ...company } = parties.company;
		const pdf = await renderPurchaseOrderPdf(
			{
				number: order.number,
				createdAt: order.createdAt,
				notes: order.notes,
				company: { ...company, logo: await fetchLogo(logoUrl) },
				supplier: parties.supplier,
				items: order.items,
				total: order.total,
			},
			locale
		);
		const fileName = purchaseOrderFileName(order.number, locale);

		return { pdf, fileName, order, ...parties };
	}

	static async getPdf({
		userJwt,
		subdomain,
		purchaseOrderId,
		locale,
		response,
	}: Caller & { purchaseOrderId: string; locale: Locale }) {
		const companyId = PurchaseOrdersService.resolveCompanyId(
			userJwt,
			subdomain
		);
		const { pdf, fileName } = await PurchaseOrdersService.buildPdf(
			purchaseOrderId,
			companyId,
			locale
		);

		return response
			.status(200)
			.header("Content-Type", "application/pdf")
			.header("Content-Disposition", `inline; filename="${fileName}"`)
			.send(pdf);
	}

	/**
	 * Email the order to the supplier with the PDF attached. A draft becomes
	 * `sent`; a sent order can be sent again.
	 *
	 * The status is committed before the email is built and queued, so the PDF
	 * is of an order that can no longer change. If queueing fails, sending
	 * again retries it.
	 */
	static async send({
		userJwt,
		subdomain,
		purchaseOrderId,
		locale,
		response,
	}: Caller & { purchaseOrderId: string; locale: Locale }) {
		const companyId = PurchaseOrdersService.resolveCompanyId(
			userJwt,
			subdomain
		);
		const { supplier } = await PurchaseOrdersService.detail(
			purchaseOrderId,
			companyId
		);
		const employeeId = await PurchaseOrdersRepository.queryEmployeeId(
			userJwt.id,
			companyId
		);

		await inTransaction(async (tx) => {
			const order = await PurchaseOrdersRepository.lockOrder(
				tx,
				purchaseOrderId,
				companyId
			);
			if (!order) {
				throw new AppError("PURCHASE_ORDER_NOT_FOUND");
			}
			const resending = order.status === "sent";
			if (!(resending || canTransition(order.status, "sent"))) {
				throw new AppError("PURCHASE_ORDER_INVALID_TRANSITION");
			}
			await PurchaseOrdersRepository.updateOrder(tx, purchaseOrderId, {
				status: "sent",
				sentTo: supplier.email,
			});
			if (!resending) {
				await PurchaseOrdersRepository.insertHistory(tx, purchaseOrderId, {
					fromStatus: order.status,
					toStatus: "sent",
					actorType: "employee",
					employeeId,
				});
			}
		});

		const { pdf, fileName, order, company } =
			await PurchaseOrdersService.buildPdf(purchaseOrderId, companyId, locale);

		await queueEmail(createEmailQueue(redis), {
			job: "sendPurchaseOrderEmail",
			payload: {
				to: supplier.email,
				appName: APP_NAME,
				locale,
				replyTo: company.email ?? undefined,
				supplierName: supplier.name,
				companyName: company.name,
				companyContact: company.email ?? company.phone,
				number: orderNumber(order.number),
				itemCount: order.items.length,
				total: createTranslator(locale).format.currency(order.total),
				attachment: { fileName, contentBase64: pdf.toString("base64") },
			},
		});

		return response.status(200).send(
			apiResponse({
				status: 200,
				error: null,
				code: "send_purchase_order_success",
				message: "Purchase order sent to the supplier.",
				data: { status: "sent", sentTo: supplier.email },
			})
		);
	}
}
