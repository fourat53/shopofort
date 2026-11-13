"use server";

import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";
import type { CheckoutResult } from "@/lib/payment/payments";
import { initiateCheckoutForUser } from "@/lib/payment/payments";

async function initiateCheckout(): Promise<CheckoutResult> {
	const { getUser } = getKindeServerSession();
	const user = await getUser();
	if (!user) {
		return { ok: false, error: "Please sign in to continue" };
	}

	return initiateCheckoutForUser(user.id, {
		firstName:
			typeof user.given_name === "string" ? user.given_name : undefined,
		lastName:
			typeof user.family_name === "string" ? user.family_name : undefined,
		email: typeof user.email === "string" ? user.email : undefined,
	});
}

export { initiateCheckout };
