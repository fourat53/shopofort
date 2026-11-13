import { NextResponse } from "next/server";
import { syncPaymentStatus } from "@/lib/payment/payments";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
	const { searchParams, origin } = new URL(request.url);

	const paymentRef = searchParams.get("payment_ref");
	if (!paymentRef) {
		return new NextResponse("Missing payment_ref", { status: 400 });
	}

	const localPayment = await prisma.payment.findUnique({
		where: { konnectRef: paymentRef },
		select: { id: true },
	});
	if (!localPayment) {
		return new NextResponse("Payment not found", { status: 404 });
	}

	try {
		await syncPaymentStatus(paymentRef);
	} catch (error) {
		console.error(`Payment sync failed for ${paymentRef}:`, error);
	}

	const redirectUrl = new URL("/checkout/result", origin);
	redirectUrl.searchParams.set("ref", paymentRef);
	return NextResponse.redirect(redirectUrl, 303);
}
