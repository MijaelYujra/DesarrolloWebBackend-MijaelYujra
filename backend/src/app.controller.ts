import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'pingui-comidas-api',
      timestamp: new Date().toISOString(),
    };
  }
}
