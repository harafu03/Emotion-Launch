import { Injectable } from '@nestjs/common';
export interface PresenceRecord {
  socketId: string;
  userId: string;
  lastSeenAt: number;
}
// Store contract may be replaced with Redis; cross-node delivery also needs the Socket.IO Redis adapter.
export abstract class PresenceStore {
  abstract set(record: PresenceRecord): Promise<void>;
  abstract get(socketId: string): Promise<PresenceRecord | undefined>;
  abstract remove(socketId: string): Promise<void>;
  abstract list(): Promise<PresenceRecord[]>;
}
@Injectable()
export class MemoryPresenceStore extends PresenceStore {
  private readonly entries = new Map<string, PresenceRecord>();
  async set(record: PresenceRecord) {
    this.entries.set(record.socketId, { ...record });
  }
  async get(id: string) {
    const record = this.entries.get(id);
    return record && { ...record };
  }
  async remove(id: string) {
    this.entries.delete(id);
  }
  async list() {
    return [...this.entries.values()].map((record) => ({ ...record }));
  }
}
