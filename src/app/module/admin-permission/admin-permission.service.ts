import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../user/entities/user.entity';
import { CreateAdminPermissionDto } from './dto/create-admin-permission.dto';
import {
  AdminPermission,
  AdminPermissionDocument,
} from './entities/admin-permission.entity';

@Injectable()
export class AdminPermissionService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(AdminPermission.name)
    private readonly adminPermissionModel: Model<AdminPermissionDocument>,
  ) {}

  async addPermisionAdmin(
    actorId: string,
    adminId: string,
    createAdminPermissionDto: CreateAdminPermissionDto,
  ) {
    const actor = await this.userModel.exists({
      _id: actorId,
      role: 'superadmin',
      status: 'active',
    });
    if (!actor) throw new ForbiddenException('Active super admin required');

    const admin = await this.userModel.findById(adminId);
    if (!admin || admin.role !== 'admin') {
      throw new BadRequestException('Admin not found or not authorized');
    }

    const result = await this.adminPermissionModel.create({
      adminId: admin.id,
      ...createAdminPermissionDto,
    });

    return result;
  }

  async getAdminPermissions(adminId: string) {
    const admin = await this.userModel.findById(adminId).select('role');
    if (!admin || admin.role !== 'admin') {
      throw new BadRequestException('Admin not found or not authorized');
    }

    const latest = await this.adminPermissionModel
      .findOne({ adminId: admin._id })
      .sort({ createdAt: -1, _id: -1 });

    return {
      adminId: admin._id,
      permissions: latest?.permissions ?? [],
    };
  }

  async getMyPermissions(actorId: string) {
    const actor = await this.userModel.findById(actorId).select('role status');
    if (!actor || actor.status !== 'active') {
      throw new ForbiddenException('Active admin account required');
    }
    if (actor.role === 'superadmin') {
      return {
        adminId: actor._id,
        role: actor.role,
        permissions: [],
        isSuperAdmin: true,
      };
    }
    if (actor.role !== 'admin') {
      throw new ForbiddenException('Permission denied');
    }

    const latest = await this.adminPermissionModel
      .findOne({ adminId: actor._id })
      .sort({ createdAt: -1, _id: -1 });

    return {
      adminId: actor._id,
      role: actor.role,
      permissions: latest?.permissions ?? [],
      isSuperAdmin: false,
    };
  }

  async requirePermission(actorId: string, permission: string) {
    const actor = await this.userModel.findById(actorId).select('role status');
    if (actor?.status === 'active' && actor.role === 'superadmin') return;

    if (actor?.status === 'active' && actor.role === 'admin') {
      const grants = await this.adminPermissionModel
        .findOne({ adminId: actor._id })
        .sort({ createdAt: -1, _id: -1 });
      if (grants?.permissions.includes(permission)) return;
    }

    throw new ForbiddenException('Permission denied');
  }
}
