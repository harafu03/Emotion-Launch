import { UnauthorizedException } from '@nestjs/common';
import type { Socket } from 'socket.io';
import type { PresenceService } from '../presence/presence.service.js';
import type { EmotionFireService } from './emotion-fire.service.js';
import type { ConversationsService } from './conversations.service.js';
import { EmotionsGateway } from './emotions.gateway.js';
import { randomUUID } from 'node:crypto';
describe('EmotionsGateway authorization and validation', () => {
  const authorize = vi.fn();
  const fire = vi.fn();
  const send = vi.fn();
  const client = { id: 'socket', emit: vi.fn() } as unknown as Socket;
  let gateway: EmotionsGateway;
  beforeEach(() => {
    vi.clearAllMocks();
    authorize.mockResolvedValue('user');
    gateway = new EmotionsGateway(
      { authorize } as unknown as PresenceService,
      { fire } as unknown as EmotionFireService,
      { send } as unknown as ConversationsService,
    );
  });
  it('authenticates before processing an event', async () => {
    authorize.mockRejectedValue(new UnauthorizedException());
    expect(await gateway.handleFireEmotion({}, client)).toMatchObject({
      ok: false,
      status: 401,
    });
    expect(fire).not.toHaveBeenCalled();
  });
  it.each([
    { title: 't', content: 'c' },
    { requestId: randomUUID(), recipientCount: 51, title: 't', content: 'c' },
    {
      requestId: randomUUID(),
      recipientCount: 1,
      title: 't',
      content: 'c',
      plan: 'PREMIUM_PLUS',
    },
  ])('rejects malformed requests %j before firing', async (data) => {
    expect(await gateway.handleFireEmotion(data, client)).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(fire).not.toHaveBeenCalled();
  });
  it('passes only validated request data and authenticated user to the fire service', async () => {
    const data = {
      requestId: randomUUID(),
      recipientCount: 1,
      title: 't',
      content: 'c',
    };
    fire.mockResolvedValue({ dispatchId: 1 });
    expect(await gateway.handleFireEmotion(data, client)).toMatchObject({
      ok: true,
    });
    expect(fire).toHaveBeenCalledWith('user', expect.objectContaining(data));
  });
  it('rejects absent or invalid nested message payloads', async () => {
    for (const data of [
      { conversationId: 1 },
      { conversationId: 1, message: { content: '', requestId: 'bad' } },
    ]) {
      expect(await gateway.send(data, client)).toMatchObject({ status: 400 });
    }
    expect(send).not.toHaveBeenCalled();
  });
  it('shares Socket event rate limits across a user’s device connections', async () => {
    for (let i = 0; i < 120; i++) {
      expect(await gateway.handleFireEmotion({}, client)).toMatchObject({
        status: 400,
      });
    }
    const secondDevice = {
      id: 'other-socket',
      emit: vi.fn(),
    } as unknown as Socket;
    expect(await gateway.handleFireEmotion({}, secondDevice)).toMatchObject({
      status: 429,
    });
  });
});
