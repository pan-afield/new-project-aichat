import { createParamDecorator, UnauthorizedException } from '@nestjs/common';
import { type AuthenticatedUser } from './jwt-auth.guard';

export const CurrentUser = createParamDecorator((data, context) => {
  void data;
  const request = context.switchToHttp().getRequest<{
    user?: AuthenticatedUser;
  }>();

  if (!request.user) {
    throw new UnauthorizedException('Authentication required.');
  }

  return request.user;
});
