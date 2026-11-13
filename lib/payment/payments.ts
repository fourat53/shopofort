import { createHash } from "node:crypto";
import { updateTag } from "next/cache";
import { headers } from "next/headers";
import type { Payment } from "@/lib/entity/types";
import {
	buildKonnectWebhookUrl,
	getKonnectPayment,
	initKonnectPayment,
	KonnectApiError,
	type KonnectCustomer,
	PAYMENT_LIFESPAN_MINUTES,
	resolveKonnectPaymentStatus,
} from "@/lib/payment/konnect";
import { calculateOrderTotal } from "@/lib/payment/pricing";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/prisma/generated/prisma/client";
import { OrderStatus, PaymentStatus } from "@/prisma/generated/prisma/enums";
import { checkedEnvVar } from "../env";

// CONSTANTS
const MAX_TRANSACTION_RETRIES = 3;

// TYPES
interface CheckoutSuccess {
	ok: true;
	payUrl: string;
}

interface CheckoutError {
	ok: false;
	error: string;
}

type CheckoutResult = CheckoutSuccess | CheckoutError;

interface CartLine {
	productId: number;
	quantity: number;
	color: string | null;
	size: string | null;
}

interface CartItemSnapshot {
	productId: number;
	name: string;
	unitPrice: number;
	quantity: number;
	color: string | null;
	size: string | null;
}

class InsufficientStockError extends Error {
	productId: number;

	constructor(productId: number) {
		super(`Insufficient stock for product ${productId}`);
		this.name = "InsufficientStockError";
		this.productId = productId;
	}
}

// HELPERS
function computeCartHash(items: CartLine[]): string {
	const canonical = items
		.map((item) =>
			[item.productId, item.quantity, item.color ?? "", item.size ?? ""].join(
				":",
			),
		)
		.sort()
		.join("|");
	return createHash("sha256").update(canonical).digest("hex");
}

async function getAppOrigin(): Promise<string> {
	const siteUrl = checkedEnvVar("KINDE_SITE_URL");
	if (siteUrl) return siteUrl.replace(/\/+$/, "");

	const headerList = await headers();
	const host = headerList.get("host") ?? "localhost:3000";
	const forwardedProto = headerList.get("x-forwarded-proto");
	const protocol =
		forwardedProto?.split(",")[0].trim() ??
		(host.startsWith("localhost") ? "http" : "https");
	return `${protocol}://${host}`;
}

async function withSerializableTransaction<T>(
	fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
	for (let attempt = 1; attempt <= MAX_TRANSACTION_RETRIES; attempt++) {
		try {
			return await prisma.$transaction(fn, {
				isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
			});
		} catch (error) {
			const isWriteConflict =
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code === "P2034";
			if (!isWriteConflict || attempt === MAX_TRANSACTION_RETRIES) {
				throw error;
			}
		}
	}
	throw new Error("Transaction retries exhausted");
}

async function restoreOrderInventory(
	tx: Prisma.TransactionClient,
	orderId: number,
): Promise<void> {
	const items = await tx.orderItem.findMany({
		where: { orderId },
		select: { productId: true, quantity: true },
	});
	for (const item of items) {
		await tx.product.update({
			where: { id: item.productId },
			data: { inventory: { increment: item.quantity } },
		});
	}
}

async function cancelOrderIfNoPendingPayments(
	tx: Prisma.TransactionClient,
	orderId: number,
): Promise<boolean> {
	const activeAttempts = await tx.payment.count({
		where: { orderId, status: PaymentStatus.PENDING },
	});
	if (activeAttempts > 0) return false;

	const cancelled = await tx.order.updateMany({
		where: { id: orderId, orderStatus: OrderStatus.PENDING },
		data: { orderStatus: OrderStatus.CANCELLED },
	});
	if (cancelled.count === 0) return false;

	await restoreOrderInventory(tx, orderId);
	return true;
}

async function clearCartIfUnchanged(
	userId: string,
	cartHash: string,
): Promise<void> {
	const cart = await prisma.cart.findUnique({
		where: { userId },
		include: {
			cartItems: { include: { product: { select: { price: true } } } },
		},
	});
	if (!cart) return;

	const lines: CartLine[] = cart.cartItems.map((item) => ({
		productId: item.productId,
		quantity: item.quantity,
		color: item.color,
		size: item.size,
	}));
	if (computeCartHash(lines) !== cartHash) return;

	await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
	updateTag("carts");
}

// CHECKOUT INITIATION
async function initiateCheckoutForUser(
	userId: string,
	customer: KonnectCustomer,
): Promise<CheckoutResult> {
	const cart = await prisma.cart.findUnique({
		where: { userId },
		include: { cartItems: { include: { product: true } } },
	});

	if (!cart || cart.cartItems.length === 0) {
		return { ok: false, error: "Your cart is empty" };
	}

	const cartItems = cart.cartItems;
	const subtotal = cartItems.reduce(
		(sum, item) => sum + Number(item.product.price) * item.quantity,
		0,
	);
	const total = calculateOrderTotal(subtotal);

	const lines: CartLine[] = cartItems.map((item) => ({
		productId: item.productId,
		quantity: item.quantity,
		color: item.color,
		size: item.size,
	}));
	const cartHash = computeCartHash(lines);

	const cartSnapshot: CartItemSnapshot[] = cartItems.map((item) => ({
		productId: item.productId,
		name: item.product.name,
		unitPrice: Number(item.product.price),
		quantity: item.quantity,
		color: item.color,
		size: item.size,
	}));

	try {
		const payUrl = await withSerializableTransaction(async (tx) => {
			const activeAttempts = await tx.payment.findMany({
				where: {
					userId,
					status: PaymentStatus.PENDING,
					order: { orderStatus: OrderStatus.PENDING },
				},
				orderBy: { createdAt: "desc" },
			});

			const reusable = activeAttempts.find((attempt) => {
				const isFresh =
					attempt.createdAt.getTime() + PAYMENT_LIFESPAN_MINUTES * 60_000 >
					Date.now();
				return (
					isFresh &&
					attempt.cartHash === cartHash &&
					Number(attempt.amount) === total &&
					attempt.payUrl
				);
			});
			if (reusable?.payUrl) return reusable.payUrl;
			for (const attempt of activeAttempts) {
				const closed = await tx.payment.updateMany({
					where: { id: attempt.id, status: PaymentStatus.PENDING },
					data: {
						status: PaymentStatus.CANCELLED,
						failureReason: "superseded by a new checkout attempt",
					},
				});
				if (closed.count > 0) {
					await cancelOrderIfNoPendingPayments(tx, attempt.orderId);
				}
			}

			for (const item of cartItems) {
				const reserved = await tx.product.updateMany({
					where: {
						id: item.productId,
						inventory: { gte: item.quantity },
					},
					data: { inventory: { decrement: item.quantity } },
				});
				if (reserved.count === 0) {
					throw new InsufficientStockError(item.productId);
				}
			}

			const order = await tx.order.create({
				data: {
					orderDate: new Date(),
					totalPrice: total,
					orderStatus: OrderStatus.PENDING,
					userId,
				},
			});
			await tx.orderItem.createMany({
				data: cartItems.map((item) => ({
					quantity: item.quantity,
					color: item.color,
					size: item.size,
					orderId: order.id,
					productId: item.productId,
				})),
			});

			const konnectPayment = await initKonnectPayment({
				amount: total,
				description: `Shopofort order #${order.id}`,
				orderId: order.id,
				webhookUrl: buildKonnectWebhookUrl(await getAppOrigin()),
				customer,
			});

			await tx.payment.create({
				data: {
					konnectRef: konnectPayment.paymentRef,
					payUrl: konnectPayment.payUrl,
					userId,
					orderId: order.id,
					amount: total,
					currency: "TND",
					status: PaymentStatus.PENDING,
					cartHash,
					cartSnapshot: cartSnapshot as unknown as Prisma.InputJsonValue,
				},
			});

			return konnectPayment.payUrl;
		});

		return { ok: true, payUrl };
	} catch (error) {
		if (error instanceof InsufficientStockError) {
			return {
				ok: false,
				error:
					"Some items in your cart are no longer available in the requested quantity. Please review your cart.",
			};
		}
		if (error instanceof KonnectApiError) {
			console.error(
				`Konnect payment initiation failed (${error.status}):`,
				error.message,
			);
			return {
				ok: false,
				error:
					"The payment service is temporarily unavailable. Please try again.",
			};
		}
		if (
			error instanceof Error &&
			error.message.includes("Missing environment variable")
		) {
			console.error("Konnect configuration missing:", error.message);
			return {
				ok: false,
				error:
					"Payments are not configured yet. Please contact the store administrator.",
			};
		}
		console.error("Checkout initiation failed:", error);
		return { ok: false, error: "Failed to start checkout. Please try again." };
	}
}

// STATUS SYNCHRONIZATION
async function syncPaymentStatus(konnectRef: string): Promise<PaymentStatus> {
	const localPayment = await prisma.payment.findUnique({
		where: { konnectRef },
	});
	if (!localPayment) {
		throw new Error(`Unknown payment reference: ${konnectRef}`);
	}

	const konnectPayment = await getKonnectPayment(konnectRef);
	const { status: target, failureReason } =
		resolveKonnectPaymentStatus(konnectPayment);
	const konnectResponse = konnectPayment as unknown as Prisma.InputJsonValue;

	switch (target) {
		case PaymentStatus.PENDING: {
			return localPayment.status;
		}
		case PaymentStatus.COMPLETED: {
			const updated = await prisma.payment.updateMany({
				where: {
					id: localPayment.id,
					status: {
						in: [
							PaymentStatus.PENDING,
							PaymentStatus.FAILED,
							PaymentStatus.CANCELLED,
						],
					},
				},
				data: { status: PaymentStatus.COMPLETED, konnectResponse },
			});

			if (updated.count === 0) return localPayment.status;

			const activated = await prisma.order.updateMany({
				where: {
					id: localPayment.orderId,
					orderStatus: OrderStatus.PENDING,
				},
				data: { orderStatus: OrderStatus.PROCESSING },
			});

			await prisma.payment.updateMany({
				where: {
					orderId: localPayment.orderId,
					id: { not: localPayment.id },
					status: PaymentStatus.PENDING,
				},
				data: {
					status: PaymentStatus.CANCELLED,
					failureReason: "order already paid",
				},
			});

			if (activated.count > 0) {
				await clearCartIfUnchanged(localPayment.userId, localPayment.cartHash);
			}
			return PaymentStatus.COMPLETED;
		}
		case PaymentStatus.FAILED:
		case PaymentStatus.CANCELLED: {
			const updated = await prisma.payment.updateMany({
				where: { id: localPayment.id, status: PaymentStatus.PENDING },
				data: { status: target, failureReason, konnectResponse },
			});
			if (updated.count === 0) return localPayment.status;

			await cancelOrderIfNoPendingPayments(prisma, localPayment.orderId);
			return target;
		}
		case PaymentStatus.REFUNDED: {
			const updated = await prisma.payment.updateMany({
				where: { id: localPayment.id, status: { not: PaymentStatus.REFUNDED } },
				data: { status: PaymentStatus.REFUNDED, konnectResponse },
			});
			if (updated.count === 0) return localPayment.status;

			const cancelled = await prisma.order.updateMany({
				where: {
					id: localPayment.orderId,
					orderStatus: {
						in: [OrderStatus.PENDING, OrderStatus.PROCESSING],
					},
				},
				data: { orderStatus: OrderStatus.CANCELLED },
			});
			if (cancelled.count > 0) {
				await restoreOrderInventory(prisma, localPayment.orderId);
			}
			return PaymentStatus.REFUNDED;
		}
	}
}

// READ MODEL
async function getPaymentForUser(
	konnectRef: string,
	userId: string,
): Promise<Payment | null> {
	const payment = await prisma.payment.findUnique({
		where: { konnectRef },
		include: { order: true },
	});
	if (!payment || payment.userId !== userId) return null;
	return JSON.parse(JSON.stringify(payment)) as Payment;
}

export type { CheckoutResult };
export { getPaymentForUser, initiateCheckoutForUser, syncPaymentStatus };
