import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProductDto, QueryProductsDto, UpdateProductDto } from './dto/product.dto';
import { Prisma } from '../../generated/prisma/client';

@Injectable()
export class ProductsService {
    constructor(private prisma: PrismaService) { }

    async findAll(q: QueryProductsDto) {
        const where: Prisma.ProductWhereInput = {
            active: true,
            ...(q.category && { category: { slug: q.category } }),
            ...(q.search && { name: { contains: q.search, mode: 'insensitive' } }),
            ...((q.size || q.color) && {
                variants: {
                    some: {
                        ...(q.size && { size: q.size }),
                        ...(q.color && { color: q.color }),
                    },
                },
            }),
            ...((q.minPrice != null || q.maxPrice != null) && {
                price: { gte: q.minPrice, lte: q.maxPrice },
            }),
        };

        const [items, total] = await this.prisma.$transaction([
            this.prisma.product.findMany({
                where,
                include: { category: true, variants: true },
                orderBy: { createdAt: 'desc' },
                skip: (q.page - 1) * q.limit,
                take: q.limit,
            }),
            this.prisma.product.count({ where }),
        ]);

        return { items, total, page: q.page, pages: Math.ceil(total / q.limit) };
    }

    async findOne(id: string) {
        const product = await this.prisma.product.findUnique({
            where: { id },
            include: { category: true, variants: true },
        });
        if (!product || !product.active) {
            throw new NotFoundException('Product not found');
        }
        return product;
    }

    async create(dto: CreateProductDto) {
        const { variants, ...data } = dto;
        try {
            return this.prisma.product.create({
                data: { ...data, variants: { create: variants } },
                include: { category: true, variants: true },
            });
        }
        catch (error: any) {
            if (error?.code === 'P2002') {
                throw new ConflictException('There are repeated variants (same size and color)');
            }
            if (error?.code === 'P2003') {
                throw new NotFoundException('Category do not exists');
            }
            throw error;
        }

    }

    async update(id: string, dto: UpdateProductDto) {
        await this.findOne(id);
        const { variants, ...data } = dto;

        return this.prisma.$transaction(async (tx) => {
            if (variants) {
                // Create or update sending variants
                for (const v of variants) {
                    await tx.variant.upsert({
                        where: {
                            productId_size_color: { productId: id, size: v.size, color: v.color },
                        },
                        update: { stock: v.stock },
                        create: { productId: id, size: v.size, color: v.color, stock: v.stock },
                    });
                }

                // Treat the variants that do not come in the list
                const keep = new Set(variants.map((v) => `${v.size}|${v.color}`));
                const existing = await tx.variant.findMany({
                    where: { productId: id },
                    include: { _count: { select: { orderItems: true } } },
                });

                for (const e of existing) {
                    if (keep.has(`${e.size}|${e.color}`)) continue;

                    if (e._count.orderItems === 0) {
                        await tx.variant.delete({ where: { id: e.id } });
                    } else {
                        await tx.variant.update({ where: { id: e.id }, data: { stock: 0 } });
                    }
                }
            }

            return tx.product.update({
                where: { id },
                data,
                include: { category: true, variants: true },
            });
        });


    }

    async remove(id: string) {
        await this.findOne(id);
        // Logic erase
        return this.prisma.product.update({ where: { id }, data: { active: false } });
    }
}
