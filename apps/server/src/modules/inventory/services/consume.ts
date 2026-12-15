import type { Transaction } from "@fixr/db/connection";
import { serviceOrderUsesParts } from "@fixr/schemas/service-orders";
import { InventoryRepository } from "../repositories";

export const usesParts = serviceOrderUsesParts;

/**
 * Take from the stock every part line of the order that wasn't taken yet.
 *
 * Each line is all or nothing: a line whose part doesn't have enough stock is
 * left out (short) and can be taken later, when the part arrives. Run it with
 * the order locked (the status change, or `queryServiceOrderForUpdate`), so
 * two runs can't take the same line.
 */
export async function consumePendingPartLines(
	tx: Transaction,
	{
		serviceOrderId,
		employeeId,
	}: { serviceOrderId: string; employeeId: string | null }
) {
	const lines = await InventoryRepository.queryPendingPartLines(
		tx,
		serviceOrderId
	);

	const consumed: string[] = [];
	const short: string[] = [];

	for (const line of lines) {
		if (!line.partId || line.quantity <= 0) {
			continue;
		}
		const movement = await InventoryRepository.move(tx, {
			partId: line.partId,
			type: "service_order",
			quantity: -line.quantity,
			employeeId,
			serviceOrderItemId: line.id,
		});
		(movement ? consumed : short).push(line.id);
	}

	return { consumed, short };
}
