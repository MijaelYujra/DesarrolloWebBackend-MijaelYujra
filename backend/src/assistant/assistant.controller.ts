import { Body, Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AssistantService } from './assistant.service';
import { ChatQueryDto } from './dto/assistant.dto';

@ApiTags('Agente Inteligente')
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistantService: AssistantService) {}

  @ApiOperation({ summary: 'Consultar al agente inteligente culinario y de pedidos' })
  @Post('chat')
  chat(@Body() dto: ChatQueryDto) {
    return this.assistantService.reply(dto.message);
  }
}
