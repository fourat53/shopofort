const FREE_SHIPPING_THRESHOLD = 100;
const SHIPPING_FEE = 9.99;

function calculateShipping(subtotal: number): number {
	return subtotal > FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
}

function calculateOrderTotal(subtotal: number): number {
	return subtotal + calculateShipping(subtotal);
}

function remainingForFreeShipping(subtotal: number): number {
	return Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
}

export {
	calculateOrderTotal,
	calculateShipping,
	FREE_SHIPPING_THRESHOLD,
	remainingForFreeShipping,
	SHIPPING_FEE,
};
