import type { Metadata } from "next";
import { Geist, Geist_Mono, Oxanium } from "next/font/google";
import DocumentTitle from "@/components/title/DocumentTitle";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { KindeProvider } from "@/providers/kinde-provider";
import ThemeProvider from "@/providers/theme-provider";
import "@/app/globals.css";
import { Toaster } from "@/components/ui/sonner";

const oxanium = Oxanium({ subsets: ["latin"], variable: "--font-sans" });

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin"],
});

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
});

export const metadata: Metadata = {
	title: "Shopofort",
	description:
		"Shopofort is a modern e-commerce platform for discovering and purchasing products online.",
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html
			suppressHydrationWarning
			lang="en"
			className={cn(
				geistSans.variable,
				geistMono.variable,
				oxanium.variable,
				"antialiased font-sans",
			)}
		>
			<body className="min-h-screen overflow-x-hidden text-foreground bg-background scroll-smooth">
				<DocumentTitle />
				<ThemeProvider>
					<Toaster />
					<KindeProvider>
						<TooltipProvider>{children}</TooltipProvider>
					</KindeProvider>
				</ThemeProvider>
			</body>
		</html>
	);
}
