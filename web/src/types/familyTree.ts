export type Sex = 'M' | 'F' | 'U';

export interface DateValue {
  year?: number;
  month?: number;
  day?: number;
  approximate?: boolean;
  text?: string;
}

export interface LifeEvent {
  date?: DateValue;
  place?: string;
}

export interface IndividualRecord {
  id: string;
  firstName: string;
  lastName: string;
  maidenName?: string | null;
  sex: Sex;
  birth?: LifeEvent | null;
  death?: LifeEvent | null;
  famc?: string | null;
  fams?: string[];
  bio?: string | null;
  notes?: string[];
}

export interface FamilyRecord {
  id: string;
  husb?: string | null;
  wife?: string | null;
  children?: string[];
  marriage?: LifeEvent | null;
  divorce?: LifeEvent | null;
}

export interface FamilyTreeMeta {
  title: string;
  defaultRootId: string;
  updatedAt?: string;
}

export interface FamilyTreeData {
  schemaVersion: 1;
  meta: FamilyTreeMeta;
  indis: IndividualRecord[];
  fams: FamilyRecord[];
}

export interface AuthUser {
  userDetails: string;
  identityProvider: string;
  userRoles: string[];
  canEdit: boolean;
}
