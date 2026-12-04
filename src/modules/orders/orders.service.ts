import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateOrderDto } from './dto/order.dto';

type OrderLine = {
  variantId: string;
  quantity: number;
  unitPrice: Prisma.Decimal;
};

const ORDER_INCLUDE = {
  items: { include: { variant: { include: { product: true } } } },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateOrderDto) {
    // JOin repeated lines of the same variant into a single line
    const quantities = new Map<string, number>();
    for (const item of dto.items) {
      quantities.set(
        item.variantId,
        (quantities.get(item.variantId) ?? 0) + item.quantity,
      );
    }
    const ids = [...quantities.keys()];

    return this.prisma.$transaction(async (tx) => {
      const variants = await tx.variant.findMany({
        where: { id: { in: ids }, product: { active: true } },
        include: { product: true },
      });

      if (variants.length !== ids.length) {
        throw new NotFoundException(
          'Alguna variante no existe o no está disponible',
        );
      }

      let total = new Prisma.Decimal(0);
      const lines: OrderLine[] = [];

      for (const variant of variants) {
        const quantity = quantities.get(variant.id) as number;

        // atomic discount: onlu updates if there is enough stock
        const result = await tx.variant.updateMany({
          where: { id: variant.id, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } },
        });

        if (result.count === 0) {
          throw new BadRequestException(
            `Stock insuficiente para ${variant.product.name} (${variant.size} / ${variant.color})`,
          );
        }

        const unitPrice = variant.product.price;
        total = total.add(unitPrice.mul(quantity));
        lines.push({ variantId: variant.id, quantity, unitPrice });
      }

      return tx.order.create({
        data: { userId, total, items: { create: lines } },
        include: ORDER_INCLUDE,
      });
    });
  }

  findMine(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOneMine(userId: string, id: string) {
    // Filters for owners
    const order = await this.prisma.order.findFirst({
      where: { id, userId },
      include: ORDER_INCLUDE,
    });

    if (!order) {
      throw new NotFoundException('Pedido no encontrado');
    }
    return order;
  }

  // ---- Administration ----

  findAll() {
    return this.prisma.order.findMany({
      include: {
        ...ORDER_INCLUDE,
        user: { select: { id: true, email: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateStatus(id: string, status: OrderStatus) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!order) {
        throw new NotFoundException('Pedido no encontrado');
      }
      if (order.status === status) {
        return order;
      }
      if (order.status === OrderStatus.CANCELLED) {
        throw new BadRequestException(
          'Un pedido cancelado no se puede reactivar',
        );
      }

      // When you cancel, the stock is returned to inventory (only once).
      if (status === OrderStatus.CANCELLED) {
        for (const item of order.items) {
          await tx.variant.update({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }

      return tx.order.update({ where: { id }, data: { status } });
    });
  }
}