import { ForbiddenException } from '@nestjs/common';
import { ClientSession, Connection, Types } from 'mongoose';

/**
 * "Permanent member" = user with at least one activated package.
 * Client rule: only members get tasks and product tokens.
 */
export async function isPermanentMember(
  connection: Connection,
  userId: string | Types.ObjectId,
  session?: ClientSession,
): Promise<boolean> {
  const id = typeof userId === 'string' ? new Types.ObjectId(userId) : userId;
  const found = await connection
    .collection('packagepurchases')
    .findOne(
      { userId: id, status: 'active' },
      { projection: { _id: 1 }, ...(session ? { session } : {}) },
    );
  return Boolean(found);
}

export const MEMBERSHIP_REQUIRED = 'Active package required';

export async function requirePermanentMember(
  connection: Connection,
  userId: string | Types.ObjectId,
) {
  if (!(await isPermanentMember(connection, userId))) {
    throw new ForbiddenException(MEMBERSHIP_REQUIRED);
  }
}
