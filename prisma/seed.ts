import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import * as bcrypt from 'bcrypt';
import 'dotenv/config';

const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function main() {
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword) throw new Error('Define ADMIN_PASSWORD in .env file');

    const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@tienda.com';
    const passwordHash = await bcrypt.hash(adminPassword, 10);

    await prisma.user.upsert({
        where: { email: adminEmail },
        update: { password: passwordHash },
        create: {
            email: adminEmail,
            name: 'Admin',
            role: 'ADMIN',
            password: passwordHash,
        },
    });

    const shirts = await prisma.category.upsert({
        where: { slug: 'shirts' },
        update: {},
        create: { name: 'Shirts', slug: 'shirts' },
    });

    const count = await prisma.product.count();
    if (count === 0) {
        await prisma.product.create({
            data: {
                name: 'Camiseta básica',
                description: 'Algodón 95%',
                price: 50000,
                categoryId: shirts.id,
                variants: {
                    create: [
                        { size: 'S', color: 'Negro', stock: 10 },
                        { size: 'M', color: 'Negro', stock: 10 },
                        { size: 'M', color: 'Blanco', stock: 5 },
                    ],
                },
            },
        });
    }
}

main().finally(() => prisma.$disconnect());