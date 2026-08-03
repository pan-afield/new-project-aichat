import { ConfigService } from '@nestjs/config';

import { AiProviderService } from './ai-provider.service';

async function main() {
  const providerService = new AiProviderService(new ConfigService());
  const result = await providerService.probeCompatibility();

  console.log(JSON.stringify(result, null, 2));

  if (result.text.trim() !== 'OK') {
    throw new Error('AI provider returned an unexpected probe response.');
  }

  const chatReply = await providerService.generateReply([
    {
      role: 'user',
      content: 'Reply with exactly CHAT_OK and nothing else.',
    },
  ]);

  console.log(JSON.stringify({ chatReply }, null, 2));

  if (chatReply !== 'CHAT_OK') {
    throw new Error('AI provider returned an unexpected chat reply.');
  }

  const streamingResult = await providerService.probeStreamingCompatibility();

  console.log(JSON.stringify(streamingResult, null, 2));

  if (streamingResult.text.trim() !== 'STREAM_OK') {
    throw new Error(
      'AI provider returned an unexpected streaming probe response.',
    );
  }

  if (streamingResult.chunkCount <= 0) {
    throw new Error('AI provider returned an empty text stream.');
  }
}

void main().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : 'Unknown AI provider error.';

  console.error(`AI provider probe failed: ${message}`);
  process.exitCode = 1;
});
