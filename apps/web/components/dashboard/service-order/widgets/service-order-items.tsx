"use client";

import { useMessage, useTranslation } from "@fixr/i18n/react";
import { createAbility, permissions } from "@fixr/permissions";
import { toast } from "@pheralb/toast";
import {
	useIsMutating,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { AxiosError } from "axios";
import {
	HandCoins,
	Loader2,
	Minus,
	PackageCheck,
	Plus,
	Trash2,
} from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { estimatesKey } from "@/components/dashboard/estimates/use-estimate-actions";
import { useApiErrorToast } from "@/components/dashboard/parts/forms/api-feedback";
import {
	PICKER_PAGE_SIZE,
	usePartSearch,
	useServicesPage,
} from "@/components/dashboard/parts/store";
import { DashLink } from "@/components/dashboard/service-order/dash-link";
import { Reveal } from "@/components/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
	CommandSeparator,
} from "@/components/ui/command";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { useSession } from "@/lib/hooks/use-session";
import { SAMPLE_ORDER_ITEMS } from "@/lib/samples";
import { estimatesApi } from "@/lib/services/estimates";
import { inventoryApi } from "@/lib/services/inventory";
import {
	type ServiceOrderItem,
	type ServiceOrderItems as ServiceOrderItemsData,
	serviceOrderItemsApi,
} from "@/lib/services/service-orders";
import { cn } from "@/lib/utils";

type Change =
	| { kind: "add"; type: "part" | "service"; itemId: string }
	| { kind: "quantity"; itemId: string; quantity: number }
	| { kind: "remove"; itemId: string };

const itemsKey = (subdomain: string, serviceOrderId: string) => [
	"service-order-items",
	subdomain,
	serviceOrderId,
];
const changeKey = (serviceOrderId: string) => [
	"service-order-items",
	"change",
	serviceOrderId,
];

function useCanEditItems() {
	const { session } = useSession();
	return createAbility(session?.company?.role ?? "guest").can(
		permissions.serviceOrders.update
	);
}

function useItems(serviceOrderId: string) {
	const { subdomain } = useParams<{ subdomain: string }>();
	return useQuery({
		queryKey: itemsKey(subdomain, serviceOrderId),
		queryFn: () => serviceOrderItemsApi.list(subdomain, serviceOrderId),
		retry: false,
	});
}

/** Add, requantify or remove a line; the list and the header picker share it. */
function useItemChange(serviceOrderId: string) {
	const { subdomain } = useParams<{ subdomain: string }>();
	const queryClient = useQueryClient();
	const toastError = useApiErrorToast();
	const changing = useIsMutating({ mutationKey: changeKey(serviceOrderId) });

	const change = useMutation({
		mutationKey: changeKey(serviceOrderId),
		mutationFn: (action: Change) => {
			if (action.kind === "add") {
				return serviceOrderItemsApi.add(subdomain, serviceOrderId, {
					type: action.type,
					itemId: action.itemId,
				});
			}
			if (action.kind === "quantity") {
				return serviceOrderItemsApi.update(
					subdomain,
					serviceOrderId,
					action.itemId,
					{ quantity: action.quantity }
				);
			}
			return serviceOrderItemsApi.remove(
				subdomain,
				serviceOrderId,
				action.itemId
			);
		},
		onSuccess: (items: ServiceOrderItemsData) =>
			queryClient.setQueryData(itemsKey(subdomain, serviceOrderId), items),
		onError: toastError,
	});

	return { change, busy: changing > 0 };
}

function useCanAdjustStock() {
	const { session } = useSession();
	return createAbility(session?.company?.role ?? "guest").can(
		permissions.inventory.adjust
	);
}

/**
 * Take from the stock the part lines that were short when the order was
 * approved (the part arrived since). Lines still without stock stay short.
 */
function ConsumeShortPartsButton({
	serviceOrderId,
}: {
	serviceOrderId: string;
}) {
	const { t } = useTranslation();
	const { subdomain } = useParams<{ subdomain: string }>();
	const queryClient = useQueryClient();
	const toastError = useApiErrorToast();

	const consume = useMutation({
		mutationFn: () =>
			inventoryApi.consumeServiceOrderParts(subdomain, serviceOrderId),
		onSuccess: ({ short }) => {
			if (short.length > 0) {
				toast.info({
					text: t("serviceOrders.items.consumeStillShort", {
						count: short.length,
					}),
				});
			} else {
				toast.success({ text: t("serviceOrders.items.consumeSuccess") });
			}
			return Promise.all([
				queryClient.invalidateQueries({
					queryKey: itemsKey(subdomain, serviceOrderId),
				}),
				queryClient.invalidateQueries({ queryKey: ["inventory", subdomain] }),
			]);
		},
		onError: toastError,
	});

	return (
		<Button
			className="w-full"
			disabled={consume.isPending}
			onClick={() => consume.mutate()}
			size="sm"
			type="button"
			variant="outline"
		>
			{consume.isPending ? (
				<Loader2 className="animate-spin" />
			) : (
				<PackageCheck />
			)}
			{t("serviceOrders.items.consumeShort")}
		</Button>
	);
}

/** The "add item" control for the card header, for who can edit the order. */
export function ServiceOrderAddItem({
	serviceOrderId,
}: {
	serviceOrderId: string;
}) {
	const canEdit = useCanEditItems();
	const { isSuccess } = useItems(serviceOrderId);
	const { change, busy } = useItemChange(serviceOrderId);

	if (!(canEdit && isSuccess)) {
		return null;
	}

	return (
		<AddItemPicker
			disabled={busy}
			onPick={(type, itemId) => change.mutate({ kind: "add", type, itemId })}
		/>
	);
}

/**
 * Parts and services used on a service order, priced from the catalog, with
 * the order totals. Editing needs `serviceOrders:update`; adding lives in the
 * card header ({@link ServiceOrderAddItem}).
 */
export function ServiceOrderItems({
	serviceOrderId,
}: {
	serviceOrderId: string;
}) {
	const { t, format } = useTranslation();
	const canEdit = useCanEditItems();
	const canAdjustStock = useCanAdjustStock();
	const query = useItems(serviceOrderId);
	const { isPending, error } = query;
	const { change, busy } = useItemChange(serviceOrderId);

	if (error) {
		// Orders that only exist in the mocked list have no id the API knows (400/404).
		const unavailable =
			error instanceof AxiosError && (error.response?.status ?? 500) < 500;
		return (
			<p className="text-2xs text-muted-foreground">
				{unavailable
					? t("serviceOrders.items.unavailable")
					: t("messages.fallback.error.description")}
			</p>
		);
	}

	// Errors returned above: no data means it is still loading.
	const data = query.data ?? SAMPLE_ORDER_ITEMS;

	return (
		<Reveal id="service-order-items" loading={isPending}>
			<div className="space-y-3">
				{data.items.length === 0 ? (
					<p className="text-2xs text-muted-foreground">
						{t("serviceOrders.items.empty")}
					</p>
				) : (
					<div className="grid gap-2">
						{groupItems(data.items).map(({ item, parts }) => {
							const rowProps = (line: ServiceOrderItem) => ({
								canEdit,
								disabled: busy,
								item: line,
								onQuantity: (quantity: number) =>
									change.mutate({
										kind: "quantity",
										itemId: line.id,
										quantity,
									}),
								onRemove: () =>
									change.mutate({ kind: "remove", itemId: line.id }),
							});

							if (parts.length === 0) {
								return <ItemRow key={item.id} {...rowProps(item)} />;
							}

							return (
								<div className="rounded-md border bg-card" key={item.id}>
									<ItemRow {...rowProps(item)} bare />
									<ul
										aria-label={t("serviceOrders.items.serviceParts", {
											name: item.name,
										})}
										className="ml-4 border-l pb-1"
									>
										{parts.map((part) => (
											<li key={part.id}>
												<ItemRow {...rowProps(part)} bare nested />
											</li>
										))}
									</ul>
									<div className="flex justify-between border-t px-3 py-1.5 text-2xs text-muted-foreground">
										<span>{t("serviceOrders.items.serviceWithParts")}</span>
										<span className="font-medium text-foreground tabular-nums">
											{format.currency(
												sumTotals([item, ...parts].map((line) => line.total))
											)}
										</span>
									</div>
								</div>
							);
						})}
					</div>
				)}

				{canAdjustStock &&
					data.items.some((line) => line.stockStatus === "short") && (
						<ConsumeShortPartsButton serviceOrderId={serviceOrderId} />
					)}

				<dl className="space-y-1 border-t pt-3 text-2xs">
					<div className="flex justify-between text-muted-foreground">
						<dt>{t("serviceOrders.items.partsTotal")}</dt>
						<dd className="tabular-nums">
							{format.currency(data.totals.parts)}
						</dd>
					</div>
					<div className="flex justify-between text-muted-foreground">
						<dt>{t("serviceOrders.items.servicesTotal")}</dt>
						<dd className="tabular-nums">
							{format.currency(data.totals.services)}
						</dd>
					</div>
					<div className="flex justify-between font-semibold text-sm">
						<dt>{t("serviceOrders.items.total")}</dt>
						<dd className="tabular-nums">
							{format.currency(data.totals.total)}
						</dd>
					</div>
				</dl>
			</div>
		</Reveal>
	);
}

/**
 * Turn the order's current items into a draft estimate and open it. Shown once the order has items, to who creates estimates.
 */
export function CreateEstimateButton({
	serviceOrderId,
	compact = false,
}: {
	serviceOrderId: string;
	/** A small ghost button, for a card header. */
	compact?: boolean;
}) {
	const { t } = useTranslation();
	const { session } = useSession();
	const canEstimate = createAbility(session?.company?.role ?? "guest").can(
		permissions.estimates.create
	);
	const items = useItems(serviceOrderId).data?.items ?? [];
	const message = useMessage();
	const router = useRouter();
	const { subdomain } = useParams<{ subdomain: string }>();
	const toastError = useApiErrorToast();
	const queryClient = useQueryClient();

	const create = useMutation({
		mutationFn: () => estimatesApi.create(subdomain, { serviceOrderId }),
		onSuccess: (estimate) => {
			queryClient.invalidateQueries({ queryKey: estimatesKey(subdomain) });
			const feedback = message("create_estimate_success", "success");
			toast.success({
				text: feedback.title,
				description: feedback.description,
			});
			router.push(`/dashboard/${subdomain}/estimates/${estimate.id}`);
		},
		onError: toastError,
	});

	if (!canEstimate || items.length === 0) {
		return null;
	}

	return (
		<Button
			disabled={create.isPending}
			onClick={() => create.mutate()}
			size={compact ? "sm" : "default"}
			type="button"
			variant={compact ? "ghost" : "outline"}
		>
			{create.isPending ? (
				<Loader2 className="size-3.5 animate-spin" />
			) : (
				<HandCoins className="size-3.5" />
			)}
			{create.isPending
				? t("estimates.actions.creating")
				: t("estimates.actions.create")}
		</Button>
	);
}

/**
 * Top level lines in the order they were added, each service with the parts
 * it uses. A part whose service is gone (shouldn't happen) shows on its own.
 */
export function groupItems<
	T extends { id: string; parentItemId?: string | null },
>(items: T[]) {
	const ids = new Set(items.map((item) => item.id));
	const partsOf = new Map<string, T[]>();
	for (const item of items) {
		if (item.parentItemId && ids.has(item.parentItemId)) {
			partsOf.set(item.parentItemId, [
				...(partsOf.get(item.parentItemId) ?? []),
				item,
			]);
		}
	}
	return items
		.filter((item) => !(item.parentItemId && ids.has(item.parentItemId)))
		.map((item) => ({ item, parts: partsOf.get(item.id) ?? [] }));
}

/** Sum of line totals through cents, as the API sums the order. */
function sumTotals(totals: number[]) {
	return (
		totals.reduce((cents, total) => cents + Math.round(total * 100), 0) / 100
	);
}

function ItemRow({
	item,
	canEdit,
	disabled,
	onQuantity,
	onRemove,
	bare = false,
	nested = false,
}: {
	item: ServiceOrderItem;
	canEdit: boolean;
	disabled: boolean;
	onQuantity: (quantity: number) => void;
	onRemove: () => void;
	/** Inside a service's box: no border of its own. */
	bare?: boolean;
	/** A part the service above uses. */
	nested?: boolean;
}) {
	const { t, format } = useTranslation();

	return (
		<div
			className={cn(
				"flex items-center gap-3 px-3 py-2 text-2xs",
				!bare && "rounded-md border bg-card",
				nested && "py-1.5"
			)}
		>
			<div className="min-w-0 flex-1">
				<div className="flex items-center gap-2">
					<span className="wrap-break-words font-medium">{item.name}</span>
					<Badge className="text-[0.625rem]" variant="secondary">
						{item.type === "part"
							? t("serviceOrders.items.part")
							: t("serviceOrders.items.service")}
					</Badge>
					<StockBadge status={item.stockStatus} />
				</div>
				<span className="text-muted-foreground tabular-nums">
					{item.quantity} × {format.currency(item.unitPrice)}
				</span>
			</div>
			{canEdit ? (
				<div className="flex items-center gap-1">
					<Button
						aria-label={t("serviceOrders.items.decrease", { name: item.name })}
						className="size-6"
						disabled={disabled || item.quantity <= 1}
						onClick={() => onQuantity(item.quantity - 1)}
						size="icon"
						type="button"
						variant="ghost"
					>
						<Minus className="size-3" />
					</Button>
					<Button
						aria-label={t("serviceOrders.items.increase", { name: item.name })}
						className="size-6"
						disabled={disabled}
						onClick={() => onQuantity(item.quantity + 1)}
						size="icon"
						type="button"
						variant="ghost"
					>
						<Plus className="size-3" />
					</Button>
				</div>
			) : null}
			<span className="w-20 text-right font-medium tabular-nums">
				{format.currency(item.total)}
			</span>
			{canEdit ? (
				<Button
					aria-label={t("serviceOrders.items.remove", { name: item.name })}
					className="size-6 text-muted-foreground"
					disabled={disabled}
					onClick={onRemove}
					size="icon"
					type="button"
					variant="ghost"
				>
					<Trash2 className="size-3" />
				</Button>
			) : null}
		</div>
	);
}

/** Whether a part line left the stock, once the order is approved. */
function StockBadge({ status }: { status?: ServiceOrderItem["stockStatus"] }) {
	const { t } = useTranslation();

	if (status === "short") {
		return (
			<Badge
				className="border-amber-500/40 bg-amber-500/10 text-[0.625rem] text-amber-700 dark:text-amber-400"
				title={t("serviceOrders.items.stockShortHint")}
				variant="outline"
			>
				{t("serviceOrders.items.stockShort")}
			</Badge>
		);
	}
	if (status === "consumed") {
		return (
			<Badge
				className="text-[0.625rem] text-muted-foreground"
				variant="outline"
			>
				{t("serviceOrders.items.stockConsumed")}
			</Badge>
		);
	}
	return null;
}

/** Catalog search; parts and services missing from the catalog are created in their own forms. */
function AddItemPicker({
	disabled,
	onPick,
}: {
	disabled: boolean;
	onPick: (type: "part" | "service", itemId: string) => void;
}) {
	const { t, format } = useTranslation();
	const { subdomain } = useParams<{ subdomain: string }>();
	const [open, setOpen] = useState(false);
	const [search, setSearch] = useState("");
	const { parts } = usePartSearch(search);
	const services =
		useServicesPage({
			page: 1,
			perPage: PICKER_PAGE_SIZE,
			query: search,
			sort: "name",
		}).data?.records ?? [];

	function pick(type: "part" | "service", itemId: string) {
		setOpen(false);
		onPick(type, itemId);
	}

	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger asChild>
				<Button disabled={disabled} size="sm" type="button" variant="ghost">
					<Plus className="size-3.5" />
					{t("serviceOrders.items.add")}
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-80 p-0">
				<Command shouldFilter={false}>
					<CommandInput
						onValueChange={setSearch}
						placeholder={t("serviceOrders.items.search")}
						value={search}
					/>
					<CommandList>
						<CommandEmpty>{t("serviceOrders.items.noResults")}</CommandEmpty>
						<CommandGroup heading={t("serviceOrders.items.partsGroup")}>
							{parts.map((part) => (
								<CommandItem
									key={part.id}
									onSelect={() => pick("part", part.id)}
									value={`${part.name} ${part.sku}`}
								>
									<div className="flex w-full items-center justify-between gap-2">
										<span className="truncate">{part.name}</span>
										<span className="text-muted-foreground text-xs tabular-nums">
											{format.currency(part.salePrice)}
										</span>
									</div>
								</CommandItem>
							))}
						</CommandGroup>
						<CommandGroup heading={t("serviceOrders.items.servicesGroup")}>
							{services.map((service) => (
								<CommandItem
									key={service.id}
									onSelect={() => pick("service", service.id)}
									value={service.name}
								>
									<div className="flex w-full items-center justify-between gap-2">
										<span className="truncate">{service.name}</span>
										<span className="text-muted-foreground text-xs tabular-nums">
											{format.currency(service.totalPrice)}
										</span>
									</div>
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
					<CommandSeparator />
					<div className="flex gap-1 p-1">
						<Button asChild className="flex-1" size="sm" variant="ghost">
							<DashLink href="/parts/new" subdomain={subdomain}>
								<Plus className="size-3.5" />
								{t("serviceOrders.items.createPart")}
							</DashLink>
						</Button>
						<Button asChild className="flex-1" size="sm" variant="ghost">
							<DashLink href="/services/new" subdomain={subdomain}>
								<Plus className="size-3.5" />
								{t("serviceOrders.items.createService")}
							</DashLink>
						</Button>
					</div>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
