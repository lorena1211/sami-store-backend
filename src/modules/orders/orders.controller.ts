import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OrdersService } from './orders.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateOrderDto, UpdateOrderStatusDto } from './dto/order.dto';
import { Role } from '../../generated/prisma/enums';
import { Roles } from '../../common/decorators/roles.decorator';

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

    @Get('mine/:id')
    mineOne(
        @CurrentUser() user: { id: string },
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.orders.findOneMine(user.id, id);
    }

    // Only ADMIN
    @Roles(Role.ADMIN)
    @Get()
    findAll() {
        return this.orders.findAll();
    }
    
    @Roles(Role.ADMIN)
    @Patch(':id/status')
    updateStatus(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateOrderStatusDto,
    ) {
        return this.orders.updateStatus(id, dto.status);
    }
}
