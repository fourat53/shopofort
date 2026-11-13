import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";
import { IconCircleCheck, IconCircleX, IconLoader2 } from "@tabler/icons-react";
import Link from "next/link";
import { PagesLayout, PagesTitle } from "@/app/(client)/layout";
import { Button } from "@/components/ui/button";
import type { Payment } from "@/lib/entity/types";
import { getPaymentForUser, syncPaymentStatus } from "@/lib/payment/payments";
import { PaymentStatus } from "@/prisma/generated/prisma/enums";

interface CheckoutResultPageProps {
	searchParams: Promise<{ ref?: string }>;
}

interface ResultStateProps {
	icon: React.ReactNode;
	iconClassName?: string;
	title: string;
	description: string;
	showCartButton?: boolean;
}

function formatAmount(amount: number): string {
	return amount.toFixed(2) + " TND";
}

function ResultState({
	icon,
	iconClassName,
	title,
	description,
	showCartButton,
}: ResultStateProps) {
	return (
		<div className="flex flex-col items-center justify-center py-20 text-center">
			<div className={`mb-6 ${iconClassName ?? ""}`}>{icon}</div>
			<h2 className="text-2xl font-bold mb-2">{title}</h2>
			<p className="text-muted-foreground mb-8 max-w-sm">{description}</p>
			<div className="flex gap-3">
				<Link href="/products">
					<Button size="lg" className="gap-2">
						Continue Shopping
					</Button>
				</Link>
				{showCartButton && (
					<Link href="/cart">
						<Button size="lg" variant="outline" className="gap-2">
							Return to Cart
						</Button>
					</Link>
				)}
			</div>
		</div>
	);
}

function NotFoundResult() {
	return (
		<ResultState
			icon={<IconCircleX className="size-16 text-muted-foreground/50" />}
			title="Payment not found"
			description="We could not find a payment matching this reference."
		/>
	);
}

function PaymentResult({ payment }: { payment: Payment }) {
	const amount = formatAmount(Number(payment.amount));
	const orderLabel = `Order #${payment.orderId}`;

	switch (payment.status) {
		case PaymentStatus.COMPLETED:
			return (
				<ResultState
					icon={<IconCircleCheck className="size-16" />}
					iconClassName="text-green-600"
					title="Payment successful"
					description={`${orderLabel} has been paid (${amount}) and is now being processed. A confirmation has been sent to your email.`}
				/>
			);
		case PaymentStatus.REFUNDED:
			return (
				<ResultState
					icon={<IconCircleX className="size-16" />}
					iconClassName="text-amber-500"
					title="Payment refunded"
					description={`The payment for ${orderLabel} (${amount}) has been refunded.`}
				/>
			);
		case PaymentStatus.FAILED:
			return (
				<ResultState
					icon={<IconCircleX className="size-16" />}
					iconClassName="text-red-500"
					title="Payment failed"
					description={`We could not process your payment for ${orderLabel}. No money has been charged. Please try again from your cart.`}
					showCartButton
				/>
			);
		case PaymentStatus.CANCELLED:
			return (
				<ResultState
					icon={<IconCircleX className="size-16" />}
					iconClassName="text-muted-foreground"
					title="Payment cancelled"
					description={`The payment for ${orderLabel} was cancelled. Your cart is untouched and the items are still available.`}
					showCartButton
				/>
			);
		default:
			return (
				<ResultState
					icon={<IconLoader2 className="size-16 animate-spin" />}
					title="Payment being processed"
					description={`We are confirming your payment for ${orderLabel}. This page updates once the payment is confirmed — you can safely refresh it.`}
					showCartButton
				/>
			);
	}
}

export default async function CheckoutResultPage({
	searchParams,
}: CheckoutResultPageProps) {
	const { ref } = await searchParams;
	const { getUser } = getKindeServerSession();
	const user = await getUser();
	if (!user || !ref) return <NotFoundResult />;

	const payment = await getPaymentForUser(ref, user.id);
	if (!payment) return <NotFoundResult />;

	if (payment.status === PaymentStatus.PENDING) {
		try {
			await syncPaymentStatus(ref);
			const verified = await getPaymentForUser(ref, user.id);
			if (verified) return renderResult(verified);
		} catch (e) {
			console.error("Error syncing payment status:", e);
		}
	}

	return renderResult(payment);
}

function renderResult(payment: Payment) {
	return (
		<PagesLayout>
			<PagesTitle>Checkout</PagesTitle>
			<PaymentResult payment={payment} />
		</PagesLayout>
	);
}
