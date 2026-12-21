"use client";

import { useTranslation } from "@fixr/i18n/react";
import { permissions } from "@fixr/permissions";
import { purchaseOrderStatuses } from "@fixr/schemas/purchase-orders";
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { parseAsStringLiteral } from "nuqs";
import { useMemo } from "react";
import {
	useCatalogParams,
	useCatalogTable,
	useOutOfRangePage,
} from "@/components/dashboard/parts/table/use-catalog-table";
import { Reveal } from "@/components/skeleton";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { DataTableViewOptions } from "@/components/ui/data-table-view-options";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { SAMPLE_PURCHASE_ORDERS } from "@/lib/samples";
import type { PurchaseOrderRow } from "@/lib/services/purchase-orders";
import { cn } from "@/lib/utils";
import { PurchaseOrderStatusBadge } from "./status-badge";
import {
	formatPurchaseOrderNumber,
	usePurchaseOrderAbility,
	usePurchaseOrdersPage,
} from "./store";

const ALL = "all";
const STATUSES = purchaseOrderStatuses.options;
const filters = { status: parseAsStringLiteral(STATUSES) };

const column = createColumnHelper<PurchaseOrderRow>();

function useColumns() {
	const { t, format } = useTranslation();

	return useMemo(() => {
		const header = (
			key: "number" | "supplier" | "status" | "items" | "total" | "createdAt"
		) => {
			const label = t(`purchaseOrders.table.headers.${key}`);
			return { header: label, meta: { label } };
		};

		return [
			column.accessor("number", {
				...header("number"),
				cell: ({ getValue }) => (
					<span className="font-medium tabular-nums">
						{formatPurchaseOrderNumber(getValue())}
					</span>
				),
			}),
			column.accessor("supplier.name", {
				id: "supplier",
				...header("supplier"),
			}),
			column.accessor("status", {
				...header("status"),
				cell: ({ getValue }) => (
					<PurchaseOrderStatusBadge status={getValue()} />
				),
			}),
			column.accessor("itemCount", { ...header("items") }),
			column.accessor("total", {
				...header("total"),
				cell: ({ getValue }) => (
					<span className="tabular-nums">{format.currency(getValue())}</span>
				),
			}),
			column.accessor("createdAt", {
				...header("createdAt"),
				cell: ({ getValue }) => format.date(getValue()),
			}),
		] as ColumnDef<PurchaseOrderRow>[];
	}, [t, format]);
}

/** The company's purchase orders, newest first. A row opens the order. */
export function PurchaseOrdersTable() {
	const { t } = useTranslation();
	const router = useRouter();
	const { subdomain } = useParams<{ subdomain: string }>();
	const columns = useColumns();
	const ability = usePurchaseOrderAbility();
	const { params, refine, setPagination } = useCatalogParams(filters);

	const query = usePurchaseOrdersPage({
		page: params.page,
		perPage: params.perPage,
		status: params.status ?? undefined,
	});
	useOutOfRangePage(query, params, setPagination);

	const table = useCatalogTable({
		data: query.isPending
			? SAMPLE_PURCHASE_ORDERS
			: (query.data?.records ?? []),
		columns,
		page: params.page,
		perPage: params.perPage,
		pageCount: query.data?.pagination.total_pages ?? 0,
		rowCount: query.data?.pagination.total_records ?? 0,
		onPaginationChange: setPagination,
	});

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Select
					onValueChange={(value) =>
						refine({
							status:
								value === ALL ? null : (value as (typeof STATUSES)[number]),
						})
					}
					value={params.status ?? ALL}
				>
					<SelectTrigger
						aria-label={t("purchaseOrders.table.headers.status")}
						className="w-auto"
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ALL}>
							{t("purchaseOrders.table.allStatuses")}
						</SelectItem>
						{STATUSES.map((status) => (
							<SelectItem key={status} value={status}>
								{t(`purchaseOrders.status.${status}`)}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<div className="flex items-center gap-2">
					<DataTableViewOptions align="end" table={table} />
					{ability.can(permissions.purchaseOrders.create) && (
						<Button asChild size="sm">
							<Link
								href={`/dashboard/${subdomain}/inventory/purchase-orders/new`}
							>
								<Plus className="size-3.5" />
								{t("purchaseOrders.table.create")}
							</Link>
						</Button>
					)}
				</div>
			</div>
			<Reveal id="purchase-orders-table" loading={query.isPending}>
				<DataTable
					aria-busy={query.isPlaceholderData}
					className={cn(
						"w-full transition-opacity",
						query.isPlaceholderData && "opacity-60"
					)}
					onRowClick={(row) =>
						router.push(
							`/dashboard/${subdomain}/inventory/purchase-orders/${row.original.id}`
						)
					}
					table={table}
				/>
			</Reveal>
		</div>
	);
}
