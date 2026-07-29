import {
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  // 合法邮箱，最大长度 254
  @IsEmail()
  @MaxLength(254)
  email: string;
  // 必须是字符串，长度 8～128
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
  // TypeScript 和运行时都要表达“可选”
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;
}
