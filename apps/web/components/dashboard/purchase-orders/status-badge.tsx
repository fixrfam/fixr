"use client";

import { useTranslation } from "@fixr/i18n/react";
import { Badge } from "@/components/ui/badge";
import type { PurchaseOrderStatus } from "@/lib/services/purchase-orders";
import { cn } from "@/lib/utils";

const BLUE = "bg-blue-500/15 text-blue-700 dark:text-blue-300";
const RED = "bg-red-500/15 text-red-700 dark:text-red-300";

const STATUS_STYLES: Record<PurchaseOrderStatus, string> = {
	draft: "bg-muted text-muted-foreground",
	sent: BLUE,
	confirmed: BLUE,
	shipped: BLUE,
	partially_received: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
	received: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
	refused: RED,
	cancelled: RED,
};

export function PurchaseOrderStatusBadge({
	status,
	className,
}: {
	status: PurchaseOrderStatus;
	className?: string;
}) {
	const { t } = useTranslation();

	return (
		<Badge
			className={cn("border-0", STATUS_STYLES[status], className)}
			variant="outline"
		>
			{t(`purchaseOrders.status.${status}`)}
		</Badge>
	);
}
