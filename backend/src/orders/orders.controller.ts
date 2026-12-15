import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  JwtAuthGuard,
  OptionalJwtAuthGuard,
  RolesGuard,
} from '../auth/guards';
import { JwtPayload } from '../auth/jwt.strategy';
import { Roles } from '../auth/roles.decorator';
import { CreateOrderDto, UpdateOrderStatusDto } from './dto/orders.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @UseGuards(OptionalJwtAuthGuard)
  @Post()
  create(
    @Req() req: { user?: JwtPayload | null },
    @Body() dto: CreateOrderDto,
  ) {
    return this.ordersService.create(dto, req.user?.sub ?? null);
  }

  @UseGuards(JwtAuthGuard)
  @Get('mine')
  getMine(@Req() req: { user: JwtPayload }) {
    return this.ordersService.getByUser(req.user.sub);
  }

  @Get('track/:orderCode')
  trackByCode(@Param('orderCode') orderCode: string) {
    return this.ordersService.trackByCode(orderCode);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Get()
  getAllAdmin() {
    return this.ordersService.getAllAdmin();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/cancel')
  cancelMine(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: JwtPayload },
  ) {
    return this.ordersService.cancelByCustomer(id, req.user.sub);
  }
}
