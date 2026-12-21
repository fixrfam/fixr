"use client";

import { useSearchParams } from "next/navigation";
import type { ComponentProps } from "react";
import { usePart } from "@/components/dashboard/parts/store";
import { FormShape } from "@/components/skeleton/shapes";
import { PurchaseOrderForm } from "./purchase-order-form";

type Props = Pick<
	ComponentProps<typeof PurchaseOrderForm>,
	"onSuccess" | "className"
>;

/** A new order, started with a part when the URL names one (`?partId=`). */
export function NewPurchaseOrder(props: Props) {
	const partId = useSearchParams().get("partId");

	return partId ? (
		<ForPart partId={partId} {...props} />
	) : (
		<PurchaseOrderForm {...props} />
	);
}

function ForPart({ partId, ...props }: Props & { partId: string }) {
	const { data: part, isPending } = usePart(partId);

	// The form reads its starting values once, so it waits for the part.
	if (isPending) {
		return <FormShape fields={3} />;
	}
	return <PurchaseOrderForm initialPart={part} {...props} />;
}
