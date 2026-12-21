import { createTranslator, type Locale } from "@fixr/i18n";
import { type DocumentProps, renderToBuffer } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import { registerPdfFonts } from "../../estimates/pdf/fonts";
import { orderNumber, PurchaseOrderDocument } from "./purchase-order-document";
import type { PurchaseOrderPdfData } from "./types";

/** File name of an order's PDF, e.g. `purchase-order-0012.pdf`. */
export function purchaseOrderFileName(number: number, locale: Locale) {
	return createTranslator(locale).t("purchaseOrders.pdf.fileName", {
		number: orderNumber(number),
	});
}

/** Render the purchase order PDF in the given language. */
export async function renderPurchaseOrderPdf(
	data: PurchaseOrderPdfData,
	locale: Locale
): Promise<Buffer> {
	registerPdfFonts();

	// PurchaseOrderDocument renders a <Document> at its root, which is what react-pdf expects.
	const document = createElement(PurchaseOrderDocument, {
		data,
		translator: createTranslator(locale),
	}) as unknown as ReactElement<DocumentProps>;

	return await renderToBuffer(document);
}
