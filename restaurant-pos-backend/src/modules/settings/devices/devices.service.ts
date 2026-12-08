import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { DeviceRegistration } from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type { RegisterDeviceDto, UpdateDeviceDto } from '../dto/device.dto.js';
import type { DeviceRegistrationView } from '../interfaces/settings.interface.js';

export const DEFAULT_HEARTBEAT_TIMEOUT_MINUTES = 5;

function toDeviceView(row: DeviceRegistration): DeviceRegistrationView {
  return {
    id: row.id,
    outletId: row.outletId,
    deviceType: row.deviceType,
    deviceName: row.deviceName,
    deviceCode: row.deviceCode,
    ipAddress: row.ipAddress,
    macAddress: row.macAddress,
    printerType: row.printerType,
    printerWidth: row.printerWidth,
    printerIpPort: row.printerIpPort,
    isOnline: row.isOnline,
    lastHeartbeatAt: row.lastHeartbeatAt,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async markStaleDevicesOffline(
    timeoutMinutes = DEFAULT_HEARTBEAT_TIMEOUT_MINUTES,
    now = new Date(),
    outletId?: string,
  ): Promise<number> {
    const cutoff = new Date(now.getTime() - timeoutMinutes * 60_000);
    const result = await this.prisma.deviceRegistration.updateMany({
      where: {
        ...(outletId ? { outletId } : {}),
        isOnline: true,
        OR: [{ lastHeartbeatAt: { lt: cutoff } }, { lastHeartbeatAt: null }],
      },
      data: { isOnline: false },
    });
    return result.count;
  }

  async listDevices(outletId: string, actor: AuthenticatedUser): Promise<DeviceRegistrationView[]> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }

    await this.markStaleDevicesOffline(DEFAULT_HEARTBEAT_TIMEOUT_MINUTES, new Date(), outletId);

    const rows = await this.prisma.deviceRegistration.findMany({
      where: { outletId },
      orderBy: [{ deviceType: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toDeviceView);
  }

  async registerDevice(
    outletId: string,
    dto: RegisterDeviceDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<DeviceRegistrationView> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }

    const normalizedCode = dto.deviceCode.trim().toUpperCase();
    const existing = await this.prisma.deviceRegistration.findFirst({
      where: { outletId, deviceCode: normalizedCode },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        `Device with code '${normalizedCode}' already registered in outlet`,
      );
    }

    const created = await this.prisma.deviceRegistration.create({
      data: {
        outletId,
        deviceType: dto.deviceType,
        deviceName: dto.deviceName.trim(),
        deviceCode: normalizedCode,
        ipAddress: dto.ipAddress ?? null,
        macAddress: dto.macAddress ?? null,
        printerType: dto.printerType ?? null,
        printerWidth: dto.printerWidth ?? null,
        printerIpPort: dto.printerIpPort ?? null,
        isOnline: false,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'settings.device.registered',
      targetType: 'DEVICE_REGISTRATION',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { deviceCode: created.deviceCode, deviceType: created.deviceType },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toDeviceView(created);
  }

  async updateDevice(
    outletId: string,
    id: string,
    dto: UpdateDeviceDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<DeviceRegistrationView> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const existing = await this.prisma.deviceRegistration.findFirst({
      where: { id, outletId },
      include: { outlet: { select: { businessId: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`Device ${id} not found in outlet`);
    }

    const updated = await this.prisma.deviceRegistration.update({
      where: { id },
      data: {
        ...(dto.deviceType !== undefined && { deviceType: dto.deviceType }),
        ...(dto.deviceName !== undefined && { deviceName: dto.deviceName.trim() }),
        ...(dto.ipAddress !== undefined && { ipAddress: dto.ipAddress }),
        ...(dto.macAddress !== undefined && { macAddress: dto.macAddress }),
        ...(dto.printerType !== undefined && { printerType: dto.printerType }),
        ...(dto.printerWidth !== undefined && { printerWidth: dto.printerWidth }),
        ...(dto.printerIpPort !== undefined && { printerIpPort: dto.printerIpPort }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId,
      action: 'settings.device.updated',
      targetType: 'DEVICE_REGISTRATION',
      targetId: id,
      status: 'SUCCESS',
      metadata: { deviceCode: updated.deviceCode, isActive: updated.isActive },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toDeviceView(updated);
  }

  async recordHeartbeat(id: string, actor: AuthenticatedUser): Promise<DeviceRegistrationView> {
    const existing = await this.prisma.deviceRegistration.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Device ${id} not found`);
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    const updated = await this.prisma.deviceRegistration.update({
      where: { id },
      data: {
        isOnline: existing.isActive,
        lastHeartbeatAt: new Date(),
      },
    });

    return toDeviceView(updated);
  }
}
