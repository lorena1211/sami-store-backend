import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OrdersService } from './orders.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateOrderDto } from './dto/order.dto';

@ApiTags('orders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('orders')
export class OrdersController {
    constructor(private orders: OrdersService) {}

    @Post() create(@CurrentUser() user: { id: string }, @Body() dto: CreateOrderDto) {
        return this.orders.create(user.id, dto);
    }

    @Get('mine') mine(@CurrentUser() user: { id: string }) {
        return this.orders.findMine(user.id);
    }
}
