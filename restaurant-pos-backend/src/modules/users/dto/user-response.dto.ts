import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RoleScope, UserStatus, type Prisma } from '../../../generated/prisma/client.js';

export class UserBusinessMembershipDto {
  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty()
  businessName!: string;

  @ApiProperty()
  businessCode!: string;

  @ApiProperty()
  isOwner!: boolean;

  @ApiProperty()
  isActive!: boolean;
}

export class UserOutletAssignmentDto {
  @ApiProperty({ format: 'uuid' })
  outletId!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty()
  outletName!: string;

  @ApiProperty()
  outletCode!: string;

  @ApiProperty()
  isActive!: boolean;
}

export class UserAssignedRoleDto {
  @ApiProperty({ format: 'uuid' })
  roleId!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: RoleScope })
  scope!: RoleScope;

  @ApiProperty()
  hierarchyLevel!: number;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  businessId!: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  outletId!: string | null;
}

export class UserResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  username!: string;

  @ApiPropertyOptional({ nullable: true })
  phone!: string | null;

  @ApiProperty({ enum: UserStatus })
  status!: UserStatus;

  @ApiPropertyOptional({ nullable: true })
  lastLoginAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  @ApiProperty({ type: [UserBusinessMembershipDto] })
  businesses!: UserBusinessMembershipDto[];

  @ApiProperty({ type: [UserOutletAssignmentDto] })
  outlets!: UserOutletAssignmentDto[];

  @ApiProperty({ type: [UserAssignedRoleDto] })
  roles!: UserAssignedRoleDto[];
}

export const userWithAccessInclude = {
  businessUsers: {
    include: {
      business: {
        select: { id: true, name: true, code: true },
      },
    },
  },
  outletAccesses: {
    include: {
      outlet: {
        select: { id: true, businessId: true, name: true, code: true },
      },
    },
  },
  userRoles: {
    include: {
      role: {
        select: {
          id: true,
          code: true,
          name: true,
          scope: true,
          hierarchyLevel: true,
        },
      },
    },
  },
} satisfies Prisma.UserInclude;

export type UserWithAccess = Prisma.UserGetPayload<{
  include: typeof userWithAccessInclude;
}>;

export function toUserResponse(user: UserWithAccess): UserResponseDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    username: user.username,
    phone: user.phone,
    status: user.status,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    businesses: user.businessUsers.map((bu) => ({
      businessId: bu.businessId,
      businessName: bu.business.name,
      businessCode: bu.business.code,
      isOwner: bu.isOwner,
      isActive: bu.isActive,
    })),
    outlets: user.outletAccesses.map((oa) => ({
      outletId: oa.outletId,
      businessId: oa.outlet.businessId,
      outletName: oa.outlet.name,
      outletCode: oa.outlet.code,
      isActive: oa.isActive,
    })),
    roles: user.userRoles.map((ur) => ({
      roleId: ur.role.id,
      code: ur.role.code,
      name: ur.role.name,
      scope: ur.role.scope,
      hierarchyLevel: ur.role.hierarchyLevel,
      businessId: ur.businessId,
      outletId: ur.outletId,
    })),
  };
}
