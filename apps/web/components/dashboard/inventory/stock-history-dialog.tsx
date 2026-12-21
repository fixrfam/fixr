"use client";

import type { StaticTranslationKey } from "@fixr/i18n";
import { useTranslation } from "@fixr/i18n/react";
import { History, Loader2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { DashLink } from "@/components/dashboard/service-order/dash-link";
import { Button } from "@/components/ui/button";
import { ResponsiveDialogDrawer } from "@/components/ui/responsive-dialog-drawer";
import type {
	PartRow,
	StockMovement,
	StockMovementType,
} from "@/lib/services/inventory";
import { cn } from "@/lib/utils";
import { useStockMovements } from "../parts/store";

export const MOVEMENT_TYPE_KEYS: Record<
	StockMovementType,
	StaticTranslationKey
> = {
	manual_entry: "inventory.movementTypes.manual_entry",
	manual_exit: "inventory.movementTypes.manual_exit",
	correction: "inventory.movementTypes.correction",
	service_order: "inventory.movementTypes.service_order",
	purchase_order: "inventory.movementTypes.purchase_order",
};

function MovementItem({
	movement,
	subdomain,
}: {
	movement: StockMovement;
	subdomain: string;
}) {
	const { t, format } = useTranslation();
	const entered = movement.quantity > 0;

	return (
		<li className="flex items-start gap-3 py-3">
			<span
				className={cn(
					"w-12 shrink-0 text-right font-semibold tabular-nums",
					entered
						? "text-emerald-600 dark:text-emerald-400"
						: "text-red-600 dark:text-red-400"
				)}
			>
				{entered ? `+${movement.quantity}` : movement.quantity}
			</span>
			<div className="min-w-0 flex-1 space-y-0.5 text-sm">
				<div className="flex flex-wrap items-center justify-between gap-x-3">
					<span className="font-medium">
						{t(MOVEMENT_TYPE_KEYS[movement.type])}
					</span>
					<span className="text-muted-foreground text-xs tabular-nums">
						{t("inventory.history.balance", { count: movement.balanceAfter })}
					</span>
				</div>
				{movement.reason && (
					<p className="wrap-break-words text-muted-foreground">
						{movement.reason}
					</p>
				)}
				<p className="flex flex-wrap gap-x-2 text-muted-foreground text-xs">
					<span>{format.dateTime(movement.createdAt)}</span>
					<span aria-hidden>·</span>
					<span>
						{movement.employee?.name ?? t("inventory.history.system")}
					</span>
					{movement.serviceOrder && (
						<>
							<span aria-hidden>·</span>
							<DashLink
								className="underline-offset-2 hover:underline"
								href={`/service-orders/${movement.serviceOrder.id}`}
								subdomain={subdomain}
							>
								{t("inventory.history.serviceOrder", {
									number: movement.serviceOrder.number,
								})}
							</DashLink>
						</>
					)}
					{movement.purchaseOrder && (
						<>
							<span aria-hidden>·</span>
							<DashLink
								className="underline-offset-2 hover:underline"
								href={`/inventory/purchase-orders/${movement.purchaseOrder.id}`}
								subdomain={subdomain}
							>
								{t("inventory.history.purchaseOrder", {
									number: movement.purchaseOrder.number,
								})}
							</DashLink>
						</>
					)}
				</p>
			</div>
		</li>
	);
}

function StockHistory({ partId }: { partId: string }) {
	const { t } = useTranslation();
	const { subdomain } = useParams<{ subdomain: string }>();
	const query = useStockMovements(partId);
	const movements = query.data?.pages.flatMap((page) => page.records) ?? [];

	if (query.isPending) {
		return (
			<div className="flex justify-center py-8 text-muted-foreground">
				<Loader2 className="size-5 animate-spin" />
			</div>
		);
	}

	if (query.isError) {
		return (
			<p className="py-6 text-center text-muted-foreground text-sm">
				{t("messages.fallback.error.description")}
			</p>
		);
	}

	if (movements.length === 0) {
		return (
			<p className="py-6 text-center text-muted-foreground text-sm">
				{t("inventory.history.empty")}
			</p>
		);
	}

	return (
		<div className="space-y-3">
			<ul className="divide-y">
				{movements.map((movement) => (
					<MovementItem
						key={movement.id}
						movement={movement}
						subdomain={subdomain}
					/>
				))}
			</ul>
			{query.hasNextPage && (
				<Button
					className="w-full"
					disabled={query.isFetchingNextPage}
					onClick={() => query.fetchNextPage()}
					type="button"
					variant="outline"
				>
					{query.isFetchingNextPage && <Loader2 className="animate-spin" />}
					{t("inventory.history.loadMore")}
				</Button>
			)}
		</div>
	);
}

/** Every change to a part's stock, newest first. */
export function StockHistoryDialog({
	part,
}: {
	part: Pick<PartRow, "id" | "name">;
}) {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);

	return (
		<ResponsiveDialogDrawer
			description={t("inventory.history.description", { name: part.name })}
			icon={<History />}
			onOpenChange={setOpen}
			open={open}
			title={t("inventory.history.title")}
			trigger={
				<Button
					aria-label={t("inventory.history.triggerLabel", { name: part.name })}
					onClick={(e) => e.stopPropagation()}
					size="sm"
					type="button"
					variant="outline"
				>
					<History className="size-3.5" /> {t("inventory.history.trigger")}
				</Button>
			}
		>
			{open && <StockHistory partId={part.id} />}
		</ResponsiveDialogDrawer>
	);
}
