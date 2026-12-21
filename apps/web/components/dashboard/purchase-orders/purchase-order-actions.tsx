"use client";

import { useTranslation } from "@fixr/i18n/react";
import { permissions } from "@fixr/permissions";
import { toast } from "@pheralb/toast";
import {
	Ban,
	FileDown,
	Loader2,
	Mail,
	PackageCheck,
	Pencil,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useApiErrorToast } from "@/components/dashboard/parts/forms/api-feedback";
import { Button } from "@/components/ui/button";
import { ResponsiveDialogDrawer } from "@/components/ui/responsive-dialog-drawer";
import { Textarea } from "@/components/ui/textarea";
import {
	type PurchaseOrderDetail,
	type PurchaseOrderStatus,
	purchaseOrdersApi,
} from "@/lib/services/purchase-orders";
import { ReceiveDialog } from "./receive-dialog";
import {
	formatPurchaseOrderNumber,
	usePurchaseOrderAbility,
	usePurchaseOrderMutation,
} from "./store";

/** The statuses each action is offered in; the API enforces the same. */
const SENDABLE: PurchaseOrderStatus[] = ["draft", "sent"];
const CANCELLABLE: PurchaseOrderStatus[] = ["draft", "sent", "confirmed"];
const RECEIVABLE: PurchaseOrderStatus[] = [
	"sent",
	"confirmed",
	"shipped",
	"partially_received",
];

export function PurchaseOrderActions({
	order,
}: {
	order: PurchaseOrderDetail;
}) {
	const { t } = useTranslation();
	const { subdomain } = useParams<{ subdomain: string }>();
	const ability = usePurchaseOrderAbility();
	const toastError = useApiErrorToast();
	const [open, setOpen] = useState<"send" | "cancel" | "receive" | null>(null);
	const [downloading, setDownloading] = useState(false);
	const close = () => setOpen(null);

	async function download() {
		setDownloading(true);
		try {
			const url = await purchaseOrdersApi.pdfUrl(subdomain, order.id);
			const link = document.createElement("a");
			link.href = url;
			link.download = t("purchaseOrders.pdf.fileName", {
				number: formatPurchaseOrderNumber(order.number).slice(1),
			});
			link.click();
			URL.revokeObjectURL(url);
		} catch (error) {
			toastError(error);
		} finally {
			setDownloading(false);
		}
	}

	return (
		<div className="flex flex-wrap items-center gap-2">
			{order.status === "draft" &&
				ability.can(permissions.purchaseOrders.update) && (
					<Button asChild size="sm" variant="outline">
						<Link
							href={`/dashboard/${subdomain}/inventory/purchase-orders/${order.id}/edit`}
						>
							<Pencil className="size-3.5" />
							{t("purchaseOrders.actions.edit")}
						</Link>
					</Button>
				)}
			{SENDABLE.includes(order.status) &&
				ability.can(permissions.purchaseOrders.send) && (
					<Button
						onClick={() => setOpen("send")}
						size="sm"
						// Once sent, receiving is the next step; only one button leads.
						variant={order.status === "sent" ? "outline" : "default"}
					>
						<Mail className="size-3.5" />
						{order.status === "sent"
							? t("purchaseOrders.actions.resend")
							: t("purchaseOrders.actions.send")}
					</Button>
				)}
			{RECEIVABLE.includes(order.status) &&
				ability.can(permissions.purchaseOrders.receive) && (
					<Button onClick={() => setOpen("receive")} size="sm">
						<PackageCheck className="size-3.5" />
						{t("purchaseOrders.actions.receive")}
					</Button>
				)}
			<Button
				disabled={downloading}
				onClick={download}
				size="sm"
				variant="outline"
			>
				{downloading ? (
					<Loader2 className="size-3.5 animate-spin" />
				) : (
					<FileDown className="size-3.5" />
				)}
				{t("purchaseOrders.actions.downloadPdf")}
			</Button>
			{CANCELLABLE.includes(order.status) &&
				ability.can(permissions.purchaseOrders.update) && (
					<Button
						className="text-destructive hover:text-destructive"
						onClick={() => setOpen("cancel")}
						size="sm"
						variant="ghost"
					>
						<Ban className="size-3.5" />
						{t("purchaseOrders.actions.cancel")}
					</Button>
				)}
			{open === "send" && <SendDialog onClose={close} order={order} />}
			{open === "cancel" && <CancelDialog onClose={close} order={order} />}
			{open === "receive" && (
				<ReceiveDialog onOpenChange={close} order={order} />
			)}
		</div>
	);
}

function SendDialog({
	order,
	onClose,
}: {
	order: PurchaseOrderDetail;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const toastError = useApiErrorToast();
	const send = usePurchaseOrderMutation((subdomain, _: undefined) =>
		purchaseOrdersApi.send(subdomain, order.id)
	);

	async function submit() {
		try {
			const { sentTo } = await send.mutateAsync(undefined);
			toast.success({
				text: t("purchaseOrders.send.done", { email: sentTo }),
			});
			onClose();
		} catch (error) {
			toastError(error);
		}
	}

	return (
		<ResponsiveDialogDrawer
			description={t("purchaseOrders.send.description", {
				email: order.supplier.email,
			})}
			icon={<Mail />}
			onOpenChange={onClose}
			open
			title={t("purchaseOrders.send.title")}
		>
			<Button
				className="w-full"
				disabled={send.isPending}
				onClick={submit}
				type="button"
			>
				{t("purchaseOrders.send.submit")}
				{send.isPending && <Loader2 className="animate-spin" />}
			</Button>
		</ResponsiveDialogDrawer>
	);
}

function CancelDialog({
	order,
	onClose,
}: {
	order: PurchaseOrderDetail;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const toastError = useApiErrorToast();
	const [note, setNote] = useState("");
	// A draft never reached the supplier, so nobody is emailed.
	const reachedSupplier = order.status !== "draft";
	const cancel = usePurchaseOrderMutation((subdomain, _: undefined) =>
		purchaseOrdersApi.cancel(subdomain, order.id, note.trim() || undefined)
	);

	async function submit() {
		try {
			const { supplierNotified } = await cancel.mutateAsync(undefined);
			if (reachedSupplier && !supplierNotified) {
				toast.warning({ text: t("purchaseOrders.cancel.notNotified") });
			} else {
				toast.success({ text: t("purchaseOrders.cancel.done") });
			}
			onClose();
		} catch (error) {
			toastError(error);
		}
	}

	return (
		<ResponsiveDialogDrawer
			description={
				reachedSupplier
					? t("purchaseOrders.cancel.descriptionSent")
					: t("purchaseOrders.cancel.descriptionDraft")
			}
			icon={<Ban />}
			onOpenChange={onClose}
			open
			title={t("purchaseOrders.cancel.title")}
		>
			<div className="space-y-3">
				<Textarea
					aria-label={t("purchaseOrders.cancel.noteLabel")}
					maxLength={2000}
					onChange={(e) => setNote(e.target.value)}
					placeholder={t("purchaseOrders.cancel.noteLabel")}
					value={note}
				/>
				<Button
					className="w-full"
					disabled={cancel.isPending}
					onClick={submit}
					type="button"
					variant="destructive"
				>
					{t("purchaseOrders.cancel.submit")}
					{cancel.isPending && <Loader2 className="animate-spin" />}
				</Button>
			</div>
		</ResponsiveDialogDrawer>
	);
}
