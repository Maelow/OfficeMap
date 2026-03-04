export interface Floor {
  id: number;
  name: string;
  sort_order: number;
  background_url?: string;
  background_x?: number;
  background_y?: number;
  background_scale?: number;
  center_x?: number;
  center_y?: number;
  is_published?: number; // 0 or 1
  last_updated?: string;
}

export interface MapHistoryEntry {
  id: number;
  floor_id: number;
  data: any;
  updated_at: string;
  updated_by: string;
  version_name?: string;
}

export interface LogEntry {
  id: number;
  user_id?: number;
  user_email?: string;
  action: string;
  details: string;
  timestamp: string;
}

export interface MapElement {
  id: string;
  floor_id: number;
  type: 'line' | 'wall' | 'window' | 'furniture' | 'object' | 'image' | 'text';
  data: any; // Coordinates, size, etc.
}

export interface DynamicDataValue {
  value: string;
  color: string;
}

export interface MappingField {
  id: string;
  name: string;
  source: string; // Column for sheet, path for json
  dynamicData?: DynamicDataValue[];
}

export interface Mapping {
  id: string;
  // For sheet
  sheetId?: string;
  sheetName?: string;
  column?: string;
  // For json
  jsonUrl?: string;
  
  fields: MappingField[];
}

export interface ObjectConfig {
  id: number;
  name: string;
  type: 'sheet' | 'json';
  enabled: boolean;
  mappings: Mapping[];
}

export interface UserAccount {
  id: number;
  email: string;
  isAdmin: boolean;
  isUser: boolean;
  isEditor: boolean;
  lastLogin?: string;
  password?: string;
}

export interface SystemSettings {
  systemEnabled: boolean;
  ipWhitelistEnabled: boolean;
  ipWhitelist: string[];
  ipBlacklist: string[];
  isPrivate: boolean;
  isInitialized?: boolean;
  googleAuthEnabled?: boolean;
  localLoginEnabled?: boolean;
  logoUrl?: string;
  siteTitle: string;
  siteSubtitle: string;
  themeColors: {
    primary: string;
    text: string;
    secondaryText: string;
    icon: string;
    background: string;
    menuItem: string;
  };
  googleApiKey?: string;
  googleOauthClientId?: string;
  googleOauthClientSecret?: string;
  googleAuthConnected?: boolean;
  googleAuthEmail?: string;
  appUrl?: string;
}

export interface User {
  isAdmin: boolean;
  isUser: boolean;
  isEditor: boolean;
  email?: string;
}
