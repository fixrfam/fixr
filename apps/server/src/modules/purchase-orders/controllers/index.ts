import { PurchaseOrdersService } from "../services";

type Params<
	K extends
		| "list"
		| "listOpen"
		| "get"
		| "create"
		| "patch"
		| "cancel"
		| "receive"
		| "getPdf"
		| "send",
> = Parameters<(typeof PurchaseOrdersService)[K]>[0];

/** @description Purchase orders request handlers */
export class PurchaseOrdersController {
	static list(params: Params<"list">) {
		return PurchaseOrdersService.list(params);
	}

	static listOpen(params: Params<"listOpen">) {
		return PurchaseOrdersService.listOpen(params);
	}

	static get(params: Params<"get">) {
		return PurchaseOrdersService.get(params);
	}

	static create(params: Params<"create">) {
		return PurchaseOrdersService.create(params);
	}

	static patch(params: Params<"patch">) {
		return PurchaseOrdersService.patch(params);
	}

	static cancel(params: Params<"cancel">) {
		return PurchaseOrdersService.cancel(params);
	}

	static receive(params: Params<"receive">) {
		return PurchaseOrdersService.receive(params);
	}

	static getPdf(params: Params<"getPdf">) {
		return PurchaseOrdersService.getPdf(params);
	}

	static send(params: Params<"send">) {
		return PurchaseOrdersService.send(params);
	}
}
