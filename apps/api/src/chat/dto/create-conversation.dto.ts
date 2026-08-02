import { Transform, type TransformFnParams } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateConversationDto {
  // 标题可以省略；传入时去除首尾空格，并拒绝纯空格标题。
  @IsOptional()
  @Transform(({ value }: TransformFnParams) => {
    const title: unknown = value;

    return typeof title === 'string' ? title.trim() : title;
  })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  title?: string;
}
