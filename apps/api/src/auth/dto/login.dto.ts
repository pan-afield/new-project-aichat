import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  //邮箱
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}
