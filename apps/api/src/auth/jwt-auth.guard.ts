import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';

interface JwtPayload {
  sub: string;
  authVersion: number;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    private readonly prismaService: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      cookies?: Record<string, string>;
      user?: AuthenticatedUser;
    }>();

    const cookieName = this.configService.get<string>(
      'JWT_COOKIE_NAME',
      'auth_token',
    );

    const accessToken = request.cookies?.[cookieName];

    if (!accessToken) {
      throw new UnauthorizedException('Authentication required.');
    }

    let jwtPayload: JwtPayload;

    try {
      jwtPayload = await this.jwtService.verifyAsync<JwtPayload>(accessToken);
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired authentication token.',
      );
    }
    if (
      typeof jwtPayload.sub !== 'string' ||
      typeof jwtPayload.authVersion !== 'number'
    ) {
      throw new UnauthorizedException(
        'Invalid or expired authentication token.',
      );
    }

    const user = await this.prismaService.user.findUnique({
      where: { id: jwtPayload.sub },
      select: {
        id: true,
        email: true,
        name: true,
        authVersion: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException(
        'Authentication token is no longer valid.',
      );
    }

    const { authVersion, ...safeUser } = user;

    if (jwtPayload.authVersion !== authVersion) {
      throw new UnauthorizedException(
        'Authentication token is no longer valid.',
      );
    }

    request.user = safeUser;
    return true;
  }
}
