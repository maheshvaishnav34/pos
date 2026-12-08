export interface StationDeletionResult {
  deleted: true;
  id: string;
  outletId: string;
}

export interface StationRoutingResult {
  stationCodes: string[];
  matchedBy: 'EXPLICIT' | 'CATEGORY' | 'DEFAULT_OUTLET';
}
