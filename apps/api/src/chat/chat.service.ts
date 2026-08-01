import { Injectable } from '@nestjs/common';

@Injectable()
export class ChatService {
  sendMessage(message: string): { reply: string } {
    return {
      reply: `这是临时回复：${message}`,
    };
  }
}
