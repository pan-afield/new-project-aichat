import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { hash, verify } from 'argon2';
import { JwtService } from '@nestjs/jwt';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    try {
      //避免 User@example.com 和 user@example.com 被当成两个账号。
      const email = this.normalizeEmail(dto.email);
      //根据唯一邮箱查询用户，只读取 id
      const existingUser = await this.prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });
      //查到用户时返回 HTTP 409：
      if (existingUser) {
        throw new ConflictException('Email is already registered.');
      }

      const passwordHash = await hash(dto.password);
      const user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          name: dto.name,
        },
        select: {
          id: true,
          email: true,
          name: true,
          authVersion: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      const { authVersion, ...safeUser } = user;

      //JWT payload 只是经过编码，不是加密内容，因此不要放密码、密码哈希等敏感数据。
      const accessToken = await this.signAccessToken(user.id, authVersion);

      return {
        user: safeUser,
        accessToken,
      };
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Email is already registered.');
      }

      throw error;
    }
  }

  async login(dto: LoginDto) {
    const email = this.normalizeEmail(dto.email);
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        passwordHash: true,
        authVersion: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    const { authVersion, passwordHash, ...safeUser } = user;

    const passwordIsValid = await verify(passwordHash, dto.password);

    if (!passwordIsValid) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const accessToken = await this.signAccessToken(user.id, authVersion);

    return {
      accessToken,
      user: safeUser,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    if (typeof dto.email !== 'string' && typeof dto.name !== 'string') {
      throw new BadRequestException('At least one profile field is required.');
    }

    const data: {
      email?: string;
      name?: string;
    } = {};

    if (typeof dto.email === 'string') {
      data.email = this.normalizeEmail(dto.email);
    }
    if (typeof dto.name === 'string') {
      data.name = dto.name.trim();
    }

    try {
      return await this.prisma.user.update({
        where: {
          id: userId,
        },
        data,
        select: {
          id: true,
          email: true,
          name: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Email is already registered.');
      }
      throw error;
    }
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        passwordHash: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException(
        'Authentication token is no longer valid.',
      );
    }

    const valid = await verify(user.passwordHash, dto.currentPassword);

    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'New password must be different from current password.',
      );
    }

    const passwordHash = await hash(dto.newPassword);

    const newUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        authVersion: {
          increment: 1,
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        updatedAt: true,
        createdAt: true,
        authVersion: true,
      },
    });

    const { authVersion, ...safeUser } = newUser;

    const accessToken = await this.signAccessToken(safeUser.id, authVersion);

    return {
      user: safeUser,
      accessToken,
    };
  }

  async deleteAccount(userId: string, dto: DeleteAccountDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        passwordHash: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException(
        'Authentication token is no longer valid.',
      );
    }

    const valid = await verify(user.passwordHash, dto.currentPassword);

    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    await this.prisma.user.delete({
      where: {
        id: userId,
      },
      select: {
        id: true,
      },
    });
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private signAccessToken(
    userId: string,
    authVersion: number,
  ): Promise<string> {
    return this.jwtService.signAsync({
      sub: userId,
      authVersion,
    });
  }
}
