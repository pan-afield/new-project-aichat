import { Transform, type TransformFnParams } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class SendMessageDto {
  // ValidationPipe 会先执行转换，因此纯空格会被变成空字符串，
  // 随后由 MinLength 拒绝。
  @Transform(({ value }: TransformFnParams) => {
    const message: unknown = value;

    return typeof message === 'string' ? message.trim() : message;
  })
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  message: string;
}
