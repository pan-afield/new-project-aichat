import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { ConfigService } from '@nestjs/config';
import { RegisterDto } from './dto/register.dto';
import { type CookieOptions, type Response } from 'express';
import { LoginDto } from './dto/login.dto';
import { type AuthenticatedUser, JwtAuthGuard } from './jwt-auth.guard';
import { CurrentUser } from './current-user.decorator';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { user, accessToken } = await this.authService.register(dto);
    this.setAuthCookie(response, accessToken);
    return { user };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { user, accessToken } = await this.authService.login(dto);
    this.setAuthCookie(response, accessToken);
    return { user };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard) //implements CanActivate 不是语法上的绝对要求，但 canActivate() 契约是必需的
  me(@CurrentUser() user: AuthenticatedUser) {
    return { user };
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  async patchMe(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ) {
    const user = await this.authService.updateProfile(currentUser.id, dto);

    return { user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Res({ passthrough: true }) response: Response) {
    this.clearAuthCookie(response);
  }

  @Patch('password')
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @Res({ passthrough: true }) response: Response,
    @Body() changePasswordDto: ChangePasswordDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    const { user, accessToken } = await this.authService.changePassword(
      currentUser.id,
      changePasswordDto,
    );
    this.setAuthCookie(response, accessToken);

    return { user };
  }

  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async deleteAccount(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: DeleteAccountDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.authService.deleteAccount(currentUser.id, dto);

    this.clearAuthCookie(response);
  }

  private getAuthCookieName(): string {
    const cookieName = this.configService.get<string>(
      'JWT_COOKIE_NAME',
      'auth_token',
    );

    return cookieName;
  }

  private getAuthCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      path: '/',
    };
  }

  private setAuthCookie(response: Response, accessToken: string): void {
    response.cookie(
      this.getAuthCookieName(),
      accessToken,
      this.getAuthCookieOptions(),
    );
  }

  private clearAuthCookie(response: Response): void {
    response.clearCookie(this.getAuthCookieName(), this.getAuthCookieOptions());
  }
}
