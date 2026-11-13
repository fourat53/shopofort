import { PrismaPg } from "@prisma/adapter-pg";
import { checkedEnvVar } from "@/lib/env";
import { PrismaClient } from "@/prisma/generated/prisma/client";

const globalForPrisma = global as unknown as {
	prisma: PrismaClient;
};

const adapter = new PrismaPg({
	connectionString: checkedEnvVar("DATABASE_URL"),
});

const prisma =
	globalForPrisma.prisma ||
	new PrismaClient({
		adapter,
	});

if (checkedEnvVar("NODE_ENV") !== "production") globalForPrisma.prisma = prisma;

export { prisma };
