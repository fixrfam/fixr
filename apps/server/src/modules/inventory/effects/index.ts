import type { EventBus } from "../../../core/events/bus";
import { InventoryRepository } from "../repositories";
import { consumePendingPartLines, usesParts } from "../services/consume";

/**
 * The stock follows what happens elsewhere: a part created with units on hand
 * starts its history with them, and an order's parts leave the stock when the
 * order is approved.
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
}
