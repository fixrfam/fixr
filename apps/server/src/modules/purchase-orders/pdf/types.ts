/** Everything the purchase order PDF prints, already resolved from the database. */
export interface PurchaseOrderPdfData {
	number: number;
	createdAt: Date;
	notes: string | null;
	company: {
		name: string;
		cnpj: string;
		address: string | null;
		email: string | null;
		phone: string | null;
		website: string | null;
		/** Logo image bytes, or null to print the Fixr logo. */
		logo: Buffer | null;
	};
	supplier: {
		name: string;
		cnpj: string;
		contact: string;
		email: string;
		phone: string;
	};
	items: {
		sku: string;
		name: string;
		quantity: number;
		unitCost: number;
	}[];
	total: number;
}
