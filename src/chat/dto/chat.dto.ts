import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum ChatRole {
  USER = 'user',
  ASSISTANT = 'assistant',
}

export class ChatTurnDto {
  @ApiProperty({ enum: ChatRole, example: ChatRole.USER })
  @IsEnum(ChatRole)
  role: ChatRole;

  @ApiProperty({ example: 'Bagaimana cara merawat kangkung?' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content: string;
}

export class ChatRequestDto {
  @ApiProperty({ example: 'Kangkung butuh disiram berapa kali sehari?' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  message: string;

  @ApiPropertyOptional({ type: [ChatTurnDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ChatTurnDto)
  history?: ChatTurnDto[];
}