import type { Translated } from "../../types";
import type { en } from "../en";
import { account } from "./account";
import { admin } from "./admin";
import { apiKeys } from "./api-keys";
import { auth } from "./auth";
import { common } from "./common";
import { company } from "./company";
import { customers } from "./customers";
import { dashboard } from "./dashboard";
import { dataTable } from "./data-table";
import { departments } from "./departments";
import { devices } from "./devices";
import { emails } from "./emails";
import { employees } from "./employees";
import { estimates } from "./estimates";
import { home } from "./home";
import { inventory } from "./inventory";
import { messages } from "./messages";
import { models } from "./models";
import { parts } from "./parts";
import { permissions } from "./permissions";
import { portal } from "./portal";
import { purchaseOrders } from "./purchase-orders";
import { roles } from "./roles";
import { serviceOrders } from "./service-orders";
import { services } from "./services";
import { suppliers } from "./suppliers";
import { validation } from "./validation";

export const ptBR: Translated<typeof en> = {
	account,
	admin,
	apiKeys,
	auth,
	customers,
	common,
	company,
	dashboard,
	dataTable,
	devices,
	emails,
	employees,
	estimates,
	home,
	inventory,
	messages,
	models,
	parts,
	permissions,
	portal,
	purchaseOrders,
	roles,
	departments,
	serviceOrders,
	services,
	suppliers,
	validation,
};
