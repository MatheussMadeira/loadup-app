import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Notification, NotificationDocument } from './schemas/notification.schema';

export interface RepRangeNotificationInput {
  alertType: 'exceeded' | 'below_min';
  exerciseName: string;
  repsMin: number;
  repsMax: number;
}
import { toObjectId } from '../common/utils/object-id.util';

interface CreateNotificationDto {
  userId: Types.ObjectId;
  type: 'friend_request' | 'friend_accepted';
  fromUserId: Types.ObjectId;
  fromUserName: string;
  friendshipId?: Types.ObjectId;
}

@Injectable()
export class NotificationService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
  ) {}

  async create(dto: CreateNotificationDto) {
    return this.notificationModel.create(dto);
  }

  /** Um aviso por alerta de faixa de repetição, na ordem dos alertas. */
  async createRepRange(
    userId: string,
    sessionId: Types.ObjectId,
    alerts: RepRangeNotificationInput[],
  ): Promise<NotificationDocument[]> {
    if (alerts.length === 0) return [];
    return this.notificationModel.insertMany(
      alerts.map((a) => ({
        userId: toObjectId(userId),
        type: 'rep_range' as const,
        repRange: { ...a, sessionId },
      })),
    ) as unknown as Promise<NotificationDocument[]>;
  }

  /**
   * Por padrão só as de amizade: o front antigo não sabe mostrar as outras
   * (e quebraria sem fromUserName). O novo pede `include=rep_range`.
   */
  private typeFilter(includeRepRange: boolean) {
    return includeRepRange ? {} : { type: { $in: ['friend_request', 'friend_accepted'] } };
  }

  async getForUser(userId: string, includeRepRange = false) {
    return this.notificationModel
      .find({ userId: toObjectId(userId), ...this.typeFilter(includeRepRange) })
      .sort({ createdAt: -1 })
      .limit(50)
      .exec();
  }

  async getUnreadCount(userId: string, includeRepRange = false) {
    return this.notificationModel
      .countDocuments({
        userId: toObjectId(userId),
        read: false,
        ...this.typeFilter(includeRepRange),
      })
      .exec();
  }

  async markAsRead(userId: string, notificationId: string) {
    return this.notificationModel
      .findOneAndUpdate(
        { _id: toObjectId(notificationId), userId: toObjectId(userId) },
        { $set: { read: true } },
        { new: true },
      )
      .exec();
  }

  async markAllAsRead(userId: string) {
    return this.notificationModel
      .updateMany({ userId: toObjectId(userId), read: false }, { $set: { read: true } })
      .exec();
  }
}
