import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';
import {
  SYSTEM_PERMISSIONS_CATALOG,
  SYSTEM_ROLES_CATALOG,
} from '../dist/modules/roles/constants/rbac-catalog.js';

async function seedRbacCatalog(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required to seed RBAC catalog');
  }

  const adapter = new PrismaPg({ connectionString: databaseUrl });
  const prisma = new PrismaClient({ adapter });

  try {
    const permissionIdByCode = new Map<string, string>();

    for (const perm of SYSTEM_PERMISSIONS_CATALOG) {
      const upserted = await prisma.permission.upsert({
        where: { code: perm.code },
        update: {
          name: perm.name,
          module: perm.module,
          description: perm.description,
          isSystem: perm.isSystem,
        },
        create: {
          code: perm.code,
          name: perm.name,
          module: perm.module,
          description: perm.description,
          isSystem: perm.isSystem,
        },
      });
      permissionIdByCode.set(upserted.code, upserted.id);
    }

    for (const roleDef of SYSTEM_ROLES_CATALOG) {
      const role = await prisma.role.upsert({
        where: { code: roleDef.code },
        update: {
          name: roleDef.name,
          description: roleDef.description,
          scope: roleDef.scope,
          hierarchyLevel: roleDef.hierarchyLevel,
          isSystem: roleDef.isSystem,
        },
        create: {
          code: roleDef.code,
          name: roleDef.name,
          description: roleDef.description,
          scope: roleDef.scope,
          hierarchyLevel: roleDef.hierarchyLevel,
          isSystem: roleDef.isSystem,
          isActive: true,
        },
      });

      const permissionIds = roleDef.permissions
        .map((code: string) => permissionIdByCode.get(code))
        .filter((id): id is string => Boolean(id));

      if (permissionIds.length > 0) {
        await prisma.rolePermission.createMany({
          data: permissionIds.map((permissionId: string) => ({
            roleId: role.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }
    }

    console.log(
      `Seeded ${SYSTEM_PERMISSIONS_CATALOG.length} permissions and ${SYSTEM_ROLES_CATALOG.length} system roles.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

await seedRbacCatalog();
