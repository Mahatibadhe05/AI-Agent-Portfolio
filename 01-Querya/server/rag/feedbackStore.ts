import crypto from 'node:crypto';
import path from 'node:path';
import type { ServerConfig } from '../config';
import { readJsonSync, writeJsonAtomicSync } from '../storage/jsonStore';
import type { FeedbackRating, FeedbackRecord } from '../types';

export class FeedbackStore {
  private readonly filePath: string;

  constructor(config: ServerConfig) {
    this.filePath = path.join(config.dataDir, 'feedback.json');
  }

  public list(): FeedbackRecord[] {
    return readJsonSync<FeedbackRecord[]>(this.filePath, []);
  }

  public upsertFeedback(input: {
    conversationId: string;
    messageId: string;
    question: string;
    answer: string;
    rating: FeedbackRating;
    comment: string;
  }): FeedbackRecord {
    const all = this.list();
    const record: FeedbackRecord = {
      id: `fb_${crypto.randomUUID().slice(0, 8)}`,
      conversationId: input.conversationId,
      messageId: input.messageId,
      question: input.question,
      answer: input.answer,
      rating: input.rating,
      comment: input.comment,
      createdAt: new Date().toISOString(),
    };

    const filtered = all.filter((r) => r.messageId !== input.messageId);
    const next = [record, ...filtered];
    writeJsonAtomicSync(this.filePath, next);
    return record;
  }
}
