import { checkedEnvVar } from "@/lib/env";
import type { PaymentStatus } from "@/prisma/generated/prisma/enums";

// CONFIGURATION
type KonnectEnvironment = "sandbox" | "production";

const KONNECT_BASE_URLS: Record<KonnectEnvironment, string> = {
	sandbox: "https://api.sandbox.konnect.network/api/v2/",
	production: "https://api.konnect.network/api/v2/",
};

const MILLIMES_PER_UNIT = 1000;

const PAYMENT_LIFESPAN_MINUTES = 60;

const REQUEST_TIMEOUT_MS = 15000;

function getKonnectEnvironment(): KonnectEnvironment {
	const value = checkedEnvVar("KONNECT_ENVIRONMENT").toLowerCase();
	if (value !== "sandbox" && value !== "production") {
		throw new Error(
			"❌ Invalid KONNECT_ENVIRONMENT value: expected 'sandbox' or 'production'",
		);
	}
	return value;
}

function getKonnectBaseUrl(): string {
	return KONNECT_BASE_URLS[getKonnectEnvironment()];
}

// TYPES
interface KonnectCustomer {
	firstName?: string;
	lastName?: string;
	email?: string;
	phoneNumber?: string;
}

interface KonnectInitPaymentInput {
	amount: number;
	description: string;
	orderId: number;
	webhookUrl: string;
	customer: KonnectCustomer;
}

interface KonnectInitPaymentResult {
	payUrl: string;
	paymentRef: string;
}

interface KonnectTransaction {
	status?: string | null;
}

interface KonnectPaymentDetails {
	status: string;
	amount?: number;
	reachedAmount?: number;
	token?: string;
	expirationDate?: string | null;
	transactions?: KonnectTransaction[];
}

class KonnectApiError extends Error {
	status: number;

	constructor(message: string, status: number) {
		super(message);
		this.name = "KonnectApiError";
		this.status = status;
	}
}

// HELPERS
function toKonnectAmount(amount: number): number {
	return Math.round(amount * MILLIMES_PER_UNIT);
}

// API CALLS
async function request<T>(
	path: string,
	init: { method: "GET" | "POST"; body?: unknown },
): Promise<T> {
	const response = await fetch(`${getKonnectBaseUrl()}${path}`, {
		method: init.method,
		headers: {
			"x-api-key": checkedEnvVar("KONNECT_API_KEY"),
			"Content-Type": "application/json",
		},
		body: init.body ? JSON.stringify(init.body) : undefined,
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
	});

	const payload: unknown = await response.json().catch(() => null);

	if (!response.ok) {
		const message =
			payload && typeof payload === "object" && "message" in payload
				? String((payload as { message: unknown }).message)
				: `Konnect API request failed (${response.status})`;
		throw new KonnectApiError(message, response.status);
	}

	return payload as T;
}

async function initKonnectPayment(
	input: KonnectInitPaymentInput,
): Promise<KonnectInitPaymentResult> {
	const payload = await request<{
		payUrl?: string;
		paymentRef?: string;
	}>("payments/init-payment", {
		method: "POST",
		body: {
			receiverWalletId: checkedEnvVar("KONNECT_WALLET_ID"),
			token: "TND",
			amount: toKonnectAmount(input.amount),
			type: "immediate",
			description: input.description,
			lifespan: PAYMENT_LIFESPAN_MINUTES,
			checkoutForm: true,
			firstName: input.customer.firstName,
			lastName: input.customer.lastName,
			email: input.customer.email,
			phoneNumber: input.customer.phoneNumber,
			orderId: String(input.orderId),
			webhook: input.webhookUrl,
		},
	});

	if (!payload.payUrl || !payload.paymentRef) {
		throw new KonnectApiError(
			"Konnect API returned an unexpected response for payment initiation",
			500,
		);
	}

	return { payUrl: payload.payUrl, paymentRef: payload.paymentRef };
}

async function getKonnectPayment(
	paymentRef: string,
): Promise<KonnectPaymentDetails> {
	const payload = await request<{ payment?: KonnectPaymentDetails }>(
		`payments/${encodeURIComponent(paymentRef)}`,
		{ method: "GET" },
	);

	if (!payload.payment) {
		throw new KonnectApiError(
			"Konnect API returned an unexpected response for payment details",
			500,
		);
	}

	return payload.payment;
}

// STATUS RESOLUTION
const SUCCESS_TRANSACTION_STATUSES = new Set(["success", "successful"]);
const FAILED_TRANSACTION_STATUSES = new Set(["failed", "refused", "declined"]);
const CANCELLED_TRANSACTION_STATUSES = new Set([
	"cancelled",
	"canceled",
	"expired",
]);
const REFUNDED_TRANSACTION_STATUSES = new Set(["refunded"]);

function resolveKonnectPaymentStatus(payment: KonnectPaymentDetails): {
	status: PaymentStatus;
	failureReason: string | null;
} {
	const transactions = payment.transactions ?? [];
	const transactionStatuses = transactions
		.map((transaction) => transaction.status?.toLowerCase() ?? "")
		.filter(Boolean);

	if (
		transactionStatuses.some((status) =>
			REFUNDED_TRANSACTION_STATUSES.has(status),
		)
	) {
		return { status: "REFUNDED", failureReason: null };
	}

	if (
		transactionStatuses.some((status) =>
			SUCCESS_TRANSACTION_STATUSES.has(status),
		)
	) {
		return { status: "COMPLETED", failureReason: null };
	}

	switch (payment.status.toLowerCase()) {
		case "completed":
			return { status: "COMPLETED", failureReason: null };
		case "refunded":
			return { status: "REFUNDED", failureReason: null };
		case "failed":
			return { status: "FAILED", failureReason: "payment failed" };
		case "cancelled":
		case "canceled":
			return { status: "CANCELLED", failureReason: "payment cancelled" };
		case "expired":
			return { status: "FAILED", failureReason: "payment expired" };
		default: {
			if (
				transactionStatuses.some((status) =>
					CANCELLED_TRANSACTION_STATUSES.has(status),
				)
			) {
				return { status: "CANCELLED", failureReason: "payment cancelled" };
			}
			if (
				transactionStatuses.some((status) =>
					FAILED_TRANSACTION_STATUSES.has(status),
				)
			) {
				return { status: "FAILED", failureReason: "payment failed" };
			}
			const expiration = payment.expirationDate
				? new Date(payment.expirationDate)
				: null;
			if (
				expiration &&
				!Number.isNaN(expiration.getTime()) &&
				expiration.getTime() < Date.now()
			) {
				return { status: "FAILED", failureReason: "payment expired" };
			}
			return { status: "PENDING", failureReason: null };
		}
	}
}

function buildKonnectWebhookUrl(appOrigin: string): string {
	return new URL("/api/payments/webhook", appOrigin).toString();
}

export type {
	KonnectCustomer,
	KonnectInitPaymentInput,
	KonnectInitPaymentResult,
	KonnectPaymentDetails,
};
export {
	buildKonnectWebhookUrl,
	getKonnectPayment,
	initKonnectPayment,
	KonnectApiError,
	PAYMENT_LIFESPAN_MINUTES,
	resolveKonnectPaymentStatus,
	toKonnectAmount,
};
