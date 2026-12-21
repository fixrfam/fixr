"use client";

import { useTranslation } from "@fixr/i18n/react";
import { Building2, History, Package } from "lucide-react";
import { ServiceOrderDetailsCard } from "@/components/dashboard/service-order/service-order-details-card";
import type {
	PurchaseOrderDetail,
	PurchaseOrderEvent,
} from "@/lib/services/purchase-orders";
import { PurchaseOrderStatusBadge } from "./status-badge";

/** An order at a glance: state, supplier, lines (with what arrived) and history. */
export function PurchaseOrderDetails({
	order,
}: {
	order: PurchaseOrderDetail;
}) {
	return (
		<div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
			<div className="min-w-0 space-y-4">
				<Summary order={order} />
				<Items order={order} />
			</div>
			<div className="min-w-0 space-y-4">
				<Supplier order={order} />
				<Timeline history={order.history} />
			</div>
		</div>
	);
}

function Summary({ order }: { order: PurchaseOrderDetail }) {
	const { t, format } = useTranslation();

	return (
		<div className="rounded-lg border bg-muted/20 p-4">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="space-y-1">
					<PurchaseOrderStatusBadge
						className="rounded-lg px-2.5 py-1 font-semibold"
						status={order.status}
					/>
					<p className="text-2xs text-muted-foreground">
						{t("purchaseOrders.detail.createdAt", {
							date: format.dateTime(order.createdAt),
						})}
					</p>
					{order.origin === "low_stock" && (
						<p className="text-2xs text-muted-foreground">
							{t("purchaseOrders.detail.lowStockOrigin")}
						</p>
					)}
				</div>
				<p className="font-heading font-semibold text-3xl tabular-nums">
					{format.currency(order.total)}
				</p>
			</div>
			{order.trackingCode && (
				<p className="mt-3 text-2xs">
					{t("purchaseOrders.detail.trackingCode", {
						code: order.trackingCode,
					})}
				</p>
			)}
			{order.notes && (
				<div className="mt-3 border-t pt-3 text-2xs">
					<p className="text-muted-foreground">
						{t("purchaseOrders.detail.notes")}
					</p>
					<p className="whitespace-pre-line">{order.notes}</p>
				</div>
			)}
		</div>
	);
}

function Items({ order }: { order: PurchaseOrderDetail }) {
	const { t, format } = useTranslation();
	// Nothing can have arrived before the supplier got the order.
	const showReceived = order.status !== "draft";

	return (
		<ServiceOrderDetailsCard
			icon={Package}
			title={t("purchaseOrders.detail.items")}
		>
			<ul className="space-y-1.5">
				{order.items.map((item) => (
					<li
						className="flex items-center gap-3 rounded-md border bg-card px-3 py-2 text-2xs"
						key={item.id}
					>
						<div className="min-w-0 flex-1">
							<p className="wrap-break-words font-medium">{item.name}</p>
							<p className="text-muted-foreground tabular-nums">
								<span className="font-mono">{item.sku}</span> · {item.quantity}{" "}
								× {format.currency(item.unitCost)}
							</p>
							{item.partId === null && (
								<p className="text-muted-foreground">
									{t("purchaseOrders.detail.deletedPart")}
								</p>
							)}
							{item.unavailable && (
								<p className="text-red-700 dark:text-red-300">
									{t("purchaseOrders.detail.unavailable")}
								</p>
							)}
						</div>
						<div className="text-right tabular-nums">
							<p className="font-medium">
								{format.currency(item.quantity * item.unitCost)}
							</p>
							{showReceived && (
								<p className="text-muted-foreground">
									{t("purchaseOrders.detail.received", {
										received: item.receivedQuantity,
										quantity: item.quantity,
									})}
								</p>
							)}
						</div>
					</li>
				))}
			</ul>
		</ServiceOrderDetailsCard>
	);
}

function Supplier({ order }: { order: PurchaseOrderDetail }) {
	const { t } = useTranslation();

	return (
		<ServiceOrderDetailsCard
			icon={Building2}
			title={t("purchaseOrders.detail.supplier")}
		>
			<div className="min-w-0 text-2xs">
				<p className="truncate font-medium text-sm">{order.supplier.name}</p>
				<p className="truncate text-muted-foreground">{order.supplier.email}</p>
				{order.sentTo && (
					<p className="mt-2 text-muted-foreground">
						{t("purchaseOrders.detail.sentTo", { email: order.sentTo })}
					</p>
				)}
			</div>
		</ServiceOrderDetailsCard>
	);
}

function Timeline({ history }: { history: PurchaseOrderEvent[] }) {
	const { t, format } = useTranslation();

	const actor = (event: PurchaseOrderEvent) => {
		if (event.actorType === "supplier") {
			return t("purchaseOrders.detail.bySupplier");
		}
		return event.employee?.name ?? t("purchaseOrders.detail.bySystem");
	};

	return (
		<ServiceOrderDetailsCard
			icon={History}
			title={t("purchaseOrders.detail.history")}
		>
			<ol className="space-y-3">
				{history.map((event) => (
					<li
						className="space-y-0.5 text-2xs"
						key={`${event.createdAt}-${event.toStatus}`}
					>
						<PurchaseOrderStatusBadge status={event.toStatus} />
						<p className="text-muted-foreground">
							{format.dateTime(event.createdAt)} · {actor(event)}
						</p>
						{event.note && (
							<p className="wrap-break-words whitespace-pre-line">
								{event.note}
							</p>
						)}
					</li>
				))}
			</ol>
		</ServiceOrderDetailsCard>
	);
}
