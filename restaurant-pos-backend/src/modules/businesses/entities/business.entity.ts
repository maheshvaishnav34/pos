import type { Business, BusinessSettings, Prisma } from '../../../generated/prisma/client.js';

export const businessWithCountsInclude = {
  _count: {
    select: {
      outlets: true,
    },
  },
} satisfies Prisma.BusinessInclude;

export type BusinessWithCounts = Prisma.BusinessGetPayload<{
  include: typeof businessWithCountsInclude;
}>;

export type BusinessEntity = Business;
export type BusinessSettingsEntity = BusinessSettings;
