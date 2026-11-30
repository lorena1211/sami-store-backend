import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateOrderDto } from './dto/order.dto';
import { Prisma } from '../../generated/prisma/client';

@Injectable()
export class OrdersService {
    constructor(private prisma: PrismaService) {}

    create(userId: string, dto: CreateOrderDto) {
        return this.prisma.$transaction(async (tx) => {
            const ids = [...new Set(dto.items.map((i) => i.variantId))];
            const variants = await tx.variant.findMany({
                where: { id: { in: ids }, product: { active: true } },
                include: { product: true },
            });
            if (variants.length !== ids.length) {
                throw new NotFoundException('Some variant does not exist or is not avaliable');
            }

            let total = new Prisma.Decimal(0);
            const items = [];
            for (const item of dto.items) {
                const variant = variants.find((v) => v.id === item.variantId )!;

                // atomic discount: only update if there is enough stock
                const result = await tx.variant.updateMany({
                    where: { id: item.variantId, stock: { gte: item.quantity } },
                    data: { stock: { decrement: item.quantity } },
                });
                if (result.count === 0) {
                    throw new BadRequestException(`The stock is not enough for ${variant.product.name}`);
                }

                total = total.add(variant.product.price.mul(item.quantity));
                items.push({
                    variantId: item.variantId,
                    quantity: item.quantity,
                    unitPrice: variant.product.price,
                });
            }

            return tx.order.create({
                data: { userId, total, items: { create: items } },
                include: { items: true },
            });
        });
    }

    findMine(userId: string) {
        return this.prisma.order.findMany({
            where: { userId },
            include: { items: { include: { variant: { include: { product: true } } } } },
            orderBy: { createdAt: 'desc' },
        });
    }
}
