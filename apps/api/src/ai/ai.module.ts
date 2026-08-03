import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AiProviderService } from './ai-provider.service';
import { AiToolsService } from './ai-tools.service';

@Module({
  imports: [ConfigModule],
  providers: [AiProviderService, AiToolsService],
  exports: [AiProviderService, AiToolsService],
})
export class AiModule {}
