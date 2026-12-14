interface DateLike {
  year?: unknown;
  month?: unknown;
  day?: unknown;
  approximate?: unknown;
  text?: unknown;
}

interface LifeEventLike {
  date?: unknown;
  place?: unknown;
}

interface IndividualLike {
  id?: unknown;
  firstName?: unknown;
  lastName?: unknown;
  maidenName?: unknown;
  sex?: unknown;
  birth?: unknown;
  death?: unknown;
  famc?: unknown;
  fams?: unknown;
  bio?: unknown;
  notes?: unknown;
}

interface FamilyLike {
  id?: unknown;
  husb?: unknown;
  wife?: unknown;
  children?: unknown;
  marriage?: unknown;
  divorce?: unknown;
}

function validateDate(dateObj: unknown, pathLabel: string, errors: string[]): void {
  if (dateObj === undefined || dateObj === null) return;
  if (typeof dateObj !== 'object' || Array.isArray(dateObj)) {
    errors.push(`${pathLabel}: date must be an object`);
    return;
  }
  const d = dateObj as DateLike;
  if (d.year !== undefined && !Number.isInteger(d.year)) {
    errors.push(`${pathLabel}.year: must be an integer`);
  }
  if (
    d.month !== undefined &&
    (!Number.isInteger(d.month) || (d.month as number) < 1 || (d.month as number) > 12)
  ) {
    errors.push(`${pathLabel}.month: must be an integer between 1 and 12`);
  }
  if (
    d.day !== undefined &&
    (!Number.isInteger(d.day) || (d.day as number) < 1 || (d.day as number) > 31)
  ) {
    errors.push(`${pathLabel}.day: must be an integer between 1 and 31`);
  }
  if (d.approximate !== undefined && typeof d.approximate !== 'boolean') {
    errors.push(`${pathLabel}.approximate: must be a boolean`);
  }
  if (d.text !== undefined && typeof d.text !== 'string') {
    errors.push(`${pathLabel}.text: must be a string`);
  }
}

function validateLifeEvent(evt: unknown, pathLabel: string, errors: string[]): void {
  if (evt === undefined || evt === null) return;
  if (typeof evt !== 'object' || Array.isArray(evt)) {
    errors.push(`${pathLabel}: must be an object or null`);
    return;
  }
  const e = evt as LifeEventLike;
  if (e.date !== undefined) {
    validateDate(e.date, `${pathLabel}.date`, errors);
  }
  if (e.place !== undefined && typeof e.place !== 'string') {
    errors.push(`${pathLabel}.place: must be a string`);
  }
}

export function validateFamilyTreeData(data: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['Root JSON value must be an object'] };
  }

  const tree = data as {
    schemaVersion?: unknown;
    meta?: { title?: unknown; defaultRootId?: unknown };
    indis?: unknown;
    fams?: unknown;
  };

  if (tree.schemaVersion !== 1) {
    errors.push(`schemaVersion: expected 1, got ${String(tree.schemaVersion)}`);
  }

  if (!tree.meta || typeof tree.meta !== 'object') {
    errors.push('meta: required object is missing');
  } else {
    if (typeof tree.meta.title !== 'string' || tree.meta.title.trim().length === 0) {
      errors.push('meta.title: must be a non-empty string');
    }
    if (
      typeof tree.meta.defaultRootId !== 'string' ||
      tree.meta.defaultRootId.trim().length === 0
    ) {
      errors.push('meta.defaultRootId: must be a non-empty string');
    }
  }

  if (!Array.isArray(tree.indis) || tree.indis.length === 0) {
    errors.push('indis: must be a non-empty array');
  }
  if (!Array.isArray(tree.fams)) {
    errors.push('fams: must be an array');
  }

  const indiMap = new Map<string, IndividualLike>();
  if (Array.isArray(tree.indis)) {
    for (let i = 0; i < tree.indis.length; i++) {
      const raw = tree.indis[i];
      const prefix = `indis[${i}]`;
      if (!raw || typeof raw !== 'object') {
        errors.push(`${prefix}: must be an object`);
        continue;
      }
      const indi = raw as IndividualLike;
      if (typeof indi.id !== 'string' || indi.id.trim().length === 0) {
        errors.push(`${prefix}.id: must be a non-empty string`);
      } else if (indiMap.has(indi.id)) {
        errors.push(`${prefix}.id: duplicate individual ID "${indi.id}"`);
      } else {
        indiMap.set(indi.id, indi);
      }

      if (typeof indi.firstName !== 'string') {
        errors.push(`${prefix}.firstName: must be a string`);
      }
      if (typeof indi.lastName !== 'string') {
        errors.push(`${prefix}.lastName: must be a string`);
      }
      if (
        indi.maidenName !== undefined &&
        indi.maidenName !== null &&
        typeof indi.maidenName !== 'string'
      ) {
        errors.push(`${prefix}.maidenName: must be a string or null`);
      }
      if (indi.sex !== 'M' && indi.sex !== 'F' && indi.sex !== 'U') {
        errors.push(`${prefix}.sex: must be "M", "F", or "U"`);
      }
      validateLifeEvent(indi.birth, `${prefix}.birth`, errors);
      validateLifeEvent(indi.death, `${prefix}.death`, errors);

      if (indi.famc !== undefined && indi.famc !== null && typeof indi.famc !== 'string') {
        errors.push(`${prefix}.famc: must be a string or null`);
      }
      if (indi.fams !== undefined && !Array.isArray(indi.fams)) {
        errors.push(`${prefix}.fams: must be an array`);
      }
      if (indi.bio !== undefined && indi.bio !== null && typeof indi.bio !== 'string') {
        errors.push(`${prefix}.bio: must be a string or null`);
      }
      if (indi.notes !== undefined && !Array.isArray(indi.notes)) {
        errors.push(`${prefix}.notes: must be an array`);
      }
    }
  }

  const famMap = new Map<string, FamilyLike>();
  if (Array.isArray(tree.fams)) {
    for (let i = 0; i < tree.fams.length; i++) {
      const raw = tree.fams[i];
      const prefix = `fams[${i}]`;
      if (!raw || typeof raw !== 'object') {
        errors.push(`${prefix}: must be an object`);
        continue;
      }
      const fam = raw as FamilyLike;
      if (typeof fam.id !== 'string' || fam.id.trim().length === 0) {
        errors.push(`${prefix}.id: must be a non-empty string`);
      } else if (famMap.has(fam.id)) {
        errors.push(`${prefix}.id: duplicate family ID "${fam.id}"`);
      } else {
        famMap.set(fam.id, fam);
      }

      validateLifeEvent(fam.marriage, `${prefix}.marriage`, errors);
      validateLifeEvent(fam.divorce, `${prefix}.divorce`, errors);

      if (fam.children !== undefined && !Array.isArray(fam.children)) {
        errors.push(`${prefix}.children: must be an array`);
      }
    }
  }

  if (
    tree.meta &&
    typeof tree.meta.defaultRootId === 'string' &&
    tree.meta.defaultRootId.trim().length > 0 &&
    !indiMap.has(tree.meta.defaultRootId)
  ) {
    errors.push(`meta.defaultRootId: "${tree.meta.defaultRootId}" does not exist in indis`);
  }

  for (const [id, indi] of indiMap.entries()) {
    if (typeof indi.famc === 'string' && indi.famc.length > 0) {
      const fam = famMap.get(indi.famc);
      if (!fam) {
        errors.push(`indi "${id}": famc "${indi.famc}" does not exist in fams`);
      } else if (!Array.isArray(fam.children) || !fam.children.includes(id)) {
        errors.push(`indi "${id}": famc "${indi.famc}" does not list "${id}" in family children`);
      }
    }
    if (Array.isArray(indi.fams)) {
      for (const famId of indi.fams) {
        if (typeof famId !== 'string') {
          errors.push(`indi "${id}": fams entries must be strings`);
          continue;
        }
        const fam = famMap.get(famId);
        if (!fam) {
          errors.push(`indi "${id}": fams entry "${famId}" does not exist in fams`);
        } else if (fam.husb !== id && fam.wife !== id) {
          errors.push(`indi "${id}": fams entry "${famId}" does not list "${id}" as husb or wife`);
        }
      }
    }
  }

  for (const [id, fam] of famMap.entries()) {
    if (typeof fam.husb === 'string' && fam.husb.length > 0) {
      const husb = indiMap.get(fam.husb);
      if (!husb) {
        errors.push(`fam "${id}": husb "${fam.husb}" does not exist in indis`);
      } else if (!Array.isArray(husb.fams) || !husb.fams.includes(id)) {
        errors.push(`fam "${id}": husb "${fam.husb}" does not include "${id}" in fams`);
      }
    }
    if (typeof fam.wife === 'string' && fam.wife.length > 0) {
      const wife = indiMap.get(fam.wife);
      if (!wife) {
        errors.push(`fam "${id}": wife "${fam.wife}" does not exist in indis`);
      } else if (!Array.isArray(wife.fams) || !wife.fams.includes(id)) {
        errors.push(`fam "${id}": wife "${fam.wife}" does not include "${id}" in fams`);
      }
    }
    if (Array.isArray(fam.children)) {
      for (const childId of fam.children) {
        if (typeof childId !== 'string') {
          errors.push(`fam "${id}": children entries must be strings`);
          continue;
        }
        const child = indiMap.get(childId);
        if (!child) {
          errors.push(`fam "${id}": child "${childId}" does not exist in indis`);
        } else if (child.famc !== id) {
          errors.push(
            `fam "${id}": child "${childId}" has famc="${String(child.famc ?? null)}" instead of "${id}"`,
          );
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
