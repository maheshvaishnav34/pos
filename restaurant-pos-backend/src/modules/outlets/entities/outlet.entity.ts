import type { Outlet, OutletSettings, Prisma } from '../../../generated/prisma/client.js';

export const outletWithBusinessInclude = {
  business: {
    select: {
      id: true,
      name: true,
      code: true,
      status: true,
    },
  },
} satisfies Prisma.OutletInclude;

export type OutletWithBusiness = Prisma.OutletGetPayload<{
  include: typeof outletWithBusinessInclude;
}>;

export type OutletEntity = Outlet;
export type OutletSettingsEntity = OutletSettings;
