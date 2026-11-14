import {
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Repository } from 'typeorm';
import { Server, Socket } from 'socket.io';

import { JwtTokenService } from '../users/jwt-token.service.js';
import { FireEmotionDto } from './dto/fire-emotion.dto.js';
import { EmotionHistory } from './entities/emotion-history.entity.js';

@WebSocketGateway({
  cors: {
    origin: '*', // 개발 환경 편의상 전체 허용 (추후 프론트 주소로 제한 가능)
  },
})
export class EmotionsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  constructor(
    private readonly jwtTokenService: JwtTokenService,
    @InjectRepository(EmotionHistory)
    private readonly historyRepository: Repository<EmotionHistory>,
  ) {}

  @WebSocketServer()
  server: Server;

  private readonly connectedClients = new Map<string, Socket>();

  handleConnection(client: Socket) {
    const token = client.handshake.auth?.token;
    if (typeof token !== 'string') {
      client.disconnect(true);
      return;
    }

    try {
      const { userId } = this.jwtTokenService.verify(token);
      const previousConnection = this.connectedClients.get(userId);
      this.connectedClients.set(userId, client);
      if (previousConnection && previousConnection.id !== client.id) {
        previousConnection.disconnect(true);
      }
      console.log(`[Connect] 유저 접속: ${userId} (총 접속자: ${this.connectedClients.size}명)`);
    } catch (error) {
      client.disconnect(true);
      if (!(error instanceof UnauthorizedException)) throw error;
    }
  }

  handleDisconnect(client: Socket) {
    for (const [userId, connectedClient] of this.connectedClients) {
      if (connectedClient.id === client.id) {
        this.connectedClients.delete(userId);
        break;
      }
    }
    console.log(`[Disconnect] 소켓 퇴장: ${client.id} (총 접속자: ${this.connectedClients.size}명)`);
  }

  @SubscribeMessage('getOnlineCount')
  handleGetOnlineCount(@ConnectedSocket() client: Socket): void {
    if (![...this.connectedClients.values()].some((socket) => socket.id === client.id)) {
      return;
    }

    const count = this.connectedClients.size;
    client.emit('onlineCount', { count });
  }

  @SubscribeMessage('fireEmotion')
  async handleFireEmotion(
    @MessageBody() data: FireEmotionDto,
    @ConnectedSocket() client: Socket,
  ): Promise<void> {
    const senderId = Array.from(this.connectedClients.entries()).find(
      ([, socket]) => socket.id === client.id,
    )?.[0];
    if (!senderId) {
      client.emit('notice', { message: '로그인 후 감정을 발사해 주세요.' });
      return;
    }

    const otherClients = Array.from(this.connectedClients.entries()).filter(
      ([userId]) => userId !== senderId,
    );

    if (otherClients.length === 0) {
      client.emit('notice', { message: '현재 접속 중인 다른 유저가 없어 우주로 표류했습니다...' });
      return;
    }

    const randomIndex = Math.floor(Math.random() * otherClients.length);
    const [receiverId, targetClient] = otherClients[randomIndex];
    let history: EmotionHistory;
    try {
      history = await this.historyRepository.save(
        this.historyRepository.create({
          senderId,
          receiverId,
          anonymousName: data.anonymousName,
          title: data.title,
          content: data.content,
        }),
      );
    } catch (error) {
      client.emit('notice', { message: '감정을 보관하지 못했습니다. 다시 시도해 주세요.' });
      throw error;
    }

    targetClient.emit('receiveEmotion', {
      id: history.id,
      anonymousName: history.anonymousName,
      title: history.title,
      content: history.content,
      createdAt: history.createdAt,
    });
    client.emit('emotionSent', { historyId: history.id });
  }
}