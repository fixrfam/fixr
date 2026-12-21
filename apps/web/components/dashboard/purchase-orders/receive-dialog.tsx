"use client";

import { useTranslation } from "@fixr/i18n/react";
import { toast } from "@pheralb/toast";
import { Loader2, PackageCheck } from "lucide-react";
import { useState } from "react";
import { useApiErrorToast } from "@/components/dashboard/parts/forms/api-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ResponsiveDialogDrawer } from "@/components/ui/responsive-dialog-drawer";
import { Textarea } from "@/components/ui/textarea";
import {
	type PurchaseOrderDetail,
	type PurchaseOrderItem,
	purchaseOrdersApi,
} from "@/lib/services/purchase-orders";
import { usePurchaseOrderMutation } from "./store";

const missing = (item: PurchaseOrderItem) =>
	item.quantity - item.receivedQuantity;

/** Registers what arrived. Every line starts at what is still missing. */
export function ReceiveDialog({
	order,
	onOpenChange,
}: {
	order: PurchaseOrderDetail;
	onOpenChange: (open: boolean) => void;
}) {
	const { t } = useTranslation();
	const toastError = useApiErrorToast();
	const items = order.items.filter(
		(item) => item.partId !== null && missing(item) > 0
	);
	const [quantities, setQuantities] = useState<Record<string, string>>(() =>
		Object.fromEntries(
			items.map((item) => [
				item.id,
				String(item.unavailable ? 0 : missing(item)),
			])
		)
	);
	const [note, setNote] = useState("");

	const lines = items.map((item) => ({
		item,
		quantity: Number(quantities[item.id] || 0),
	}));
	const invalid = lines.some(
		({ item, quantity }) =>
			!Number.isInteger(quantity) || quantity < 0 || quantity > missing(item)
	);
	const arrived = lines.filter(({ quantity }) => quantity > 0);

	const receive = usePurchaseOrderMutation((subdomain, _: undefined) =>
		purchaseOrdersApi.receive(subdomain, order.id, {
			items: arrived.map(({ item, quantity }) => ({
				itemId: item.id,
				quantity,
			})),
			note: note.trim() || undefined,
		})
	);

	async function submit() {
		try {
			await receive.mutateAsync(undefined);
			toast.success({ text: t("purchaseOrders.receive.done") });
			onOpenChange(false);
		} catch (error) {
			toastError(error);
		}
	}

	return (
		<ResponsiveDialogDrawer
			description={t("purchaseOrders.receive.description")}
			icon={<PackageCheck />}
			onOpenChange={onOpenChange}
			open
			title={t("purchaseOrders.receive.title")}
		>
			<div className="space-y-3">
				<ul className="space-y-2">
					{lines.map(({ item, quantity }) => (
						<li className="flex items-center gap-3 text-sm" key={item.id}>
							<div className="min-w-0 flex-1">
								<p className="wrap-break-words">{item.name}</p>
								<p className="text-muted-foreground text-xs">
									{t("purchaseOrders.receive.missing", {
										count: missing(item),
									})}
								</p>
							</div>
							<Input
								aria-invalid={quantity > missing(item) || quantity < 0}
								aria-label={t("purchaseOrders.receive.quantityOf", {
									name: item.name,
								})}
								className="w-24"
								max={missing(item)}
								min={0}
								onChange={(e) =>
									setQuantities((current) => ({
										...current,
										[item.id]: e.target.value,
									}))
								}
								step="1"
								type="number"
								value={quantities[item.id]}
							/>
						</li>
					))}
				</ul>
				<Textarea
					aria-label={t("purchaseOrders.receive.noteLabel")}
					maxLength={2000}
					onChange={(e) => setNote(e.target.value)}
					placeholder={t("purchaseOrders.receive.noteLabel")}
					value={note}
				/>
				<Button
					className="w-full"
					disabled={invalid || arrived.length === 0 || receive.isPending}
					onClick={submit}
					type="button"
				>
					{t("purchaseOrders.receive.submit")}
					{receive.isPending && <Loader2 className="animate-spin" />}
				</Button>
			</div>
		</ResponsiveDialogDrawer>
	);
}
