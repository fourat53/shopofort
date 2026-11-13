"use client";

import { IconArrowLeft, IconArrowRight } from "@tabler/icons-react";
import { useState } from "react";
import { toast } from "sonner";
import { initiateCheckout } from "@/actions/PaymentActions";
import { Button } from "@/components/ui/button";
import {
	calculateShipping,
	remainingForFreeShipping,
} from "@/lib/payment/pricing";

export function CartSummary({ subtotal }: { subtotal: number }) {
	const [isCheckingOut, setIsCheckingOut] = useState<boolean>(false);
	const shipping = calculateShipping(subtotal);
	const total = (subtotal + shipping).toFixed(2);

	const handleCheckout = async () => {
		setIsCheckingOut(true);
		try {
			const result = await initiateCheckout();
			if (result.ok) {
				window.location.assign(result.payUrl);
				return;
			}
			toast.error(result.error);
		} catch (error) {
			console.error(error);
			toast.error("Failed to start checkout");
		} finally {
			setIsCheckingOut(false);
		}
	};

	return (
		<div className="bg-background border-2 border-border/80 rounded-xl p-6 pt-4 sticky top-24">
			<h2 className="text-xl text-center font-bold mb-6">Order Summary</h2>
			<div className="space-y-3">
				<div className="flex justify-between text-sm">
					<span className="text-muted-foreground">Subtotal</span>
					<span>{subtotal.toFixed(2) + " TND"}</span>
				</div>
				<div className="flex justify-between text-sm">
					<span className="text-muted-foreground">Shipping</span>
					<span>
						{shipping === 0 ? (
							<span className="text-green-600 font-medium">Free</span>
						) : (
							shipping
						)}
					</span>
				</div>
				{shipping > 0 && (
					<p className="text-xs text-muted-foreground">
						Add {remainingForFreeShipping(subtotal).toFixed(2)} more for free
						shipping
					</p>
				)}
				<div className="border-t border-border pt-3">
					<div className="flex justify-between text-lg font-bold">
						<span>Total</span>
						<span>{total + " TND"}</span>
					</div>
				</div>
			</div>
			<Button
				className="w-full mt-6 py-3"
				icon={<IconArrowRight className="ml-2 size-5" />}
				iconPosition="end"
				loading={isCheckingOut}
				onClick={handleCheckout}
			>
				Proceed to Checkout
			</Button>
			<Button
				variant="outline"
				className="w-full mt-3 py-3"
				onClick={() => window.history.back()}
				icon={<IconArrowLeft className="mr-2 size-5" />}
			>
				Continue Shopping
			</Button>
			<div className="mt-6 text-center text-sm text-muted-foreground">
				<p>Secure checkout powered by Konnect.</p>
			</div>
		</div>
	);
}
