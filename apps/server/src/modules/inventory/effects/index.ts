import type { EventBus } from "../../../core/events/bus";
import { AppError } from "../../../core/lib/app-error";
import { InventoryRepository } from "../repositories";
import { consumePendingPartLines, usesParts } from "../services/consume";

/**
 * The stock follows what happens elsewhere: a part created with units on hand
 * starts its history with them, and an order's parts leave the stock when the
 * order is approved. Parts of a purchase order enter it when they arrive.
 */
export function registerInventoryEffects(bus: EventBus) {
	bus.on(
		"part.created",
		"inventory.recordInitialStock",
		async ({ partId, initialStock, employeeId }, { tx }) => {
			if (initialStock <= 0) {
				return;
			}
			await InventoryRepository.move(tx, {
				partId,
				type: "manual_entry",
				quantity: initialStock,
				employeeId,
			});
		}
	);

	bus.on(
		"serviceOrder.statusChanged",
		"inventory.consumeParts",
		async ({ serviceOrderId, from, to, employeeId }, { tx }) => {
			// Only when the order reaches approval (or skips past it), not on
			// every later move: lines added after that are taken on request.
			if (!usesParts(to) || usesParts(from)) {
				return;
			}
			await consumePendingPartLines(tx, { serviceOrderId, employeeId });
		}
	);

	bus.on(
		"purchaseOrder.received",
		"inventory.receiveParts",
		async ({ lines, employeeId }, { tx }) => {
			// Parts are locked in the same order by every receipt, so two can't
			// deadlock each other.
			const ordered = [...lines].sort((a, b) =>
				a.partId.localeCompare(b.partId)
			);
			for (const { partId, quantity, purchaseOrderItemId } of ordered) {
				const moved = await InventoryRepository.move(tx, {
					partId,
					type: "purchase_order",
					quantity,
					employeeId,
					purchaseOrderItemId,
				});
				// Only a part deleted in the meantime: undo the whole receipt.
				if (!moved) {
					throw new AppError("INVENTORY_PART_NOT_FOUND");
				}
			}
		}
	);
}
