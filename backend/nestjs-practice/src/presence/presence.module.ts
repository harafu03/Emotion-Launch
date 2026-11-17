import { Module } from '@nestjs/common';
import { JwtTokenService } from '../users/jwt-token.service.js';
import { PresenceService } from './presence.service.js';
import { MemoryPresenceStore, PresenceStore } from './presence.store.js';
@Module({
  providers: [
    JwtTokenService,
    PresenceService,
    { provide: PresenceStore, useClass: MemoryPresenceStore },
  ],
  exports: [PresenceService],
})
export class PresenceModule {}
