import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User } from '../user/entities/user.entity';

const maxGeneration = 5;

@Injectable()
export class GenerationService {
  constructor(@InjectModel(User.name) private readonly users: Model<User>) {}

  getTree(userId: string) {
    return this.getLevels(userId, maxGeneration);
  }

  async getSummary(userId: string) {
    const tree = await this.getTree(userId);
    const levels = tree.map(({ level, members }) => ({
      level,
      totalMembers: members.length,
    }));

    return {
      totalMembers: levels.reduce(
        (total, level) => total + level.totalMembers,
        0,
      ),
      levels,
    };
  }

  async getLevel(userId: string, level: number) {
    if (!Number.isInteger(level) || level < 1 || level > maxGeneration) {
      throw new BadRequestException('Generation level must be between 1 and 5');
    }

    const levels = await this.getLevels(userId, level);
    return levels[level - 1];
  }

  private async getLevels(userId: string, lastLevel: number) {
    const rootId = new Types.ObjectId(userId);
    const visited = new Set([rootId.toString()]);
    let parentIds = [rootId];
    const levels: Array<{
      level: number;
      members: Array<{
        _id: Types.ObjectId;
        fullName: string;
        referredBy?: Types.ObjectId;
      }>;
    }> = [];

    for (let level = 1; level <= lastLevel; level++) {
      const users = parentIds.length
        ? await this.users
            .find({ referredBy: { $in: parentIds } })
            .select('fullName referredBy')
            .sort({ _id: 1 })
            .lean()
        : [];
      const members = users
        .filter((user) => !visited.has(user._id.toString()))
        .map(({ _id, fullName, referredBy }) => ({
          _id,
          fullName,
          referredBy,
        }));

      parentIds = members.map(({ _id }) => _id);
      for (const id of parentIds) visited.add(id.toString());
      levels.push({ level, members });
    }

    return levels;
  }
}
