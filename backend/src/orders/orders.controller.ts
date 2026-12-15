import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import {
  JwtAuthGuard,
  OptionalJwtAuthGuard,
  RolesGuard,
} from '../auth/guards';
import { JwtPayload } from '../auth/jwt.strategy';
import { Roles } from '../auth/roles.decorator';
import { CreateOrderDto, UpdateOrderStatusDto } from './dto/orders.dto';
import { OrdersService } from './orders.service';

@ApiTags('Pedidos y Reportes')
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @ApiOperation({ summary: 'Crear nuevo pedido validando precios, cupones y stock' })
  @UseGuards(OptionalJwtAuthGuard)
  @Post()
  create(
    @Req() req: { user?: JwtPayload | null },
    @Body() dto: CreateOrderDto,
  ) {
    return this.ordersService.create(dto, req.user?.sub ?? null);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar pedidos del usuario autenticado' })
  @UseGuards(JwtAuthGuard)
  @Get('mine')
  getMine(@Req() req: { user: JwtPayload }) {
    return this.ordersService.getByUser(req.user.sub);
  }

  @ApiOperation({ summary: 'Rastrear pedido por código único (PNG-2026-XXXX)' })
  @Get('track/:orderCode')
  trackByCode(@Param('orderCode') orderCode: string) {
    return this.ordersService.trackByCode(orderCode);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Descargar reporte ejecutivo de ventas e inventario en PDF (ADMIN)' })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Get('report/pdf')
  async downloadReportPdf(@Res() res: Response) {
    const buffer = await this.ordersService.generateSalesReportPdf();
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition':
        'attachment; filename="reporte-ventas-pingui.pdf"',
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Descargar comprobante PDF de un pedido' })
  @UseGuards(JwtAuthGuard)
  @Get(':id/receipt/pdf')
  async downloadReceiptPdf(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: JwtPayload },
    @Res() res: Response,
  ) {
    const buffer = await this.ordersService.generateReceiptPdf(id, req.user);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="comprobante-pedido-${id}.pdf"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar todos los pedidos y analíticas para estadísticas (ADMIN)' })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Get()
  getAllAdmin() {
    return this.ordersService.getAllAdmin();
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar estado de un pedido (ADMIN)' })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(id, dto);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cancelar pedido propio en estado RECIBIDO y restaurar stock' })
  @UseGuards(JwtAuthGuard)
  @Patch(':id/cancel')
  cancelMine(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: JwtPayload },
  ) {
    return this.ordersService.cancelByCustomer(id, req.user.sub);
  }
}
