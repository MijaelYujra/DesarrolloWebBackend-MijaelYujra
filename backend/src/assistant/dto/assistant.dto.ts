import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class ChatQueryDto {
  @ApiProperty({ example: 'Recomiéndame un combo para 4 personas con presupuesto de 35000' })
  @IsString()
  @MinLength(2)
  @MaxLength(400)
  message!: string;
}
