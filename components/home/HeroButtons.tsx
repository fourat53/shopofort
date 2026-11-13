"use client";

import { IconArrowDown, IconCategory2 } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";

const scrollToSection = (id: string) => {
	const element = document.getElementById(id);
	if (!element) return;

	const scrollMargin =
		Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0;

	const target =
		element.getBoundingClientRect().top + window.scrollY - scrollMargin;

	window.scrollTo({
		top: target,
		behavior: "smooth",
	});
};

export default function HeroButtons() {
	return (
		<div className="pt-4 animate-fade-in-up flex flex-col items-center justify-center gap-4 delay-300 sm:flex-row">
			<Button
				type="button"
				variant="outline"
				className="w-46 h-11 px-6 text-base transition-transform hover:-translate-y-0.5"
				icon={<IconCategory2 className="size-4" />}
				onClick={() => scrollToSection("categories")}
			>
				View Categories
			</Button>

			<Button
				type="button"
				className="w-46 h-11 px-6 text-base transition-transform hover:-translate-y-0.5"
				icon={<IconArrowDown className="size-4.25" strokeWidth={2.75} />}
				onClick={() => scrollToSection("trending")}
			>
				Shop Now
			</Button>
		</div>
	);
}
