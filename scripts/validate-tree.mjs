import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function validateDate(dateObj, pathLabel, errors) {
  if (dateObj === undefined || dateObj === null) return;
  if (typeof dateObj !== 'object' || Array.isArray(dateObj)) {
    errors.push(`${pathLabel}: date must be an object`);
    return;
  }
  if (dateObj.year !== undefined && !Number.isInteger(dateObj.year)) {
    errors.push(`${pathLabel}.year: must be an integer`);
  }
  if (
    dateObj.month !== undefined &&
    (!Number.isInteger(dateObj.month) || dateObj.month < 1 || dateObj.month > 12)
  ) {
    errors.push(`${pathLabel}.month: must be an integer between 1 and 12`);
  }
  if (
    dateObj.day !== undefined &&
    (!Number.isInteger(dateObj.day) || dateObj.day < 1 || dateObj.day > 31)
  ) {
    errors.push(`${pathLabel}.day: must be an integer between 1 and 31`);
  }
  if (dateObj.approximate !== undefined && typeof dateObj.approximate !== 'boolean') {
    errors.push(`${pathLabel}.approximate: must be a boolean`);
  }
  if (dateObj.text !== undefined && typeof dateObj.text !== 'string') {
    errors.push(`${pathLabel}.text: must be a string`);
  }
}

function validateLifeEvent(evt, pathLabel, errors) {
  if (evt === undefined || evt === null) return;
  if (typeof evt !== 'object' || Array.isArray(evt)) {
    errors.push(`${pathLabel}: must be an object or null`);
    return;
  }
  if (evt.date !== undefined) {
    validateDate(evt.date, `${pathLabel}.date`, errors);
  }
  if (evt.place !== undefined && typeof evt.place !== 'string') {
    errors.push(`${pathLabel}.place: must be a string`);
  }
}

export function validateFamilyTree(data) {
  const errors = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['Root JSON value must be an object'], summary: null };
  }

  if (data.schemaVersion !== 1) {
    errors.push(`schemaVersion: expected 1, got ${String(data.schemaVersion)}`);
  }

  if (!data.meta || typeof data.meta !== 'object') {
    errors.push('meta: required object is missing');
  } else {
    if (typeof data.meta.title !== 'string' || data.meta.title.trim().length === 0) {
      errors.push('meta.title: must be a non-empty string');
    }
    if (typeof data.meta.defaultRootId !== 'string' || data.meta.defaultRootId.trim().length === 0) {
      errors.push('meta.defaultRootId: must be a non-empty string');
    }
  }

  if (!Array.isArray(data.indis) || data.indis.length === 0) {
    errors.push('indis: must be a non-empty array');
  }
  if (!Array.isArray(data.fams)) {
    errors.push('fams: must be an array');
  }

  const indiMap = new Map();
  if (Array.isArray(data.indis)) {
    for (let i = 0; i < data.indis.length; i++) {
      const indi = data.indis[i];
      const prefix = `indis[${i}]`;
      if (!indi || typeof indi !== 'object') {
        errors.push(`${prefix}: must be an object`);
        continue;
      }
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
      if (indi.maidenName !== undefined && indi.maidenName !== null && typeof indi.maidenName !== 'string') {
        errors.push(`${prefix}.maidenName: must be a string or null`);
      }
      if (!['M', 'F', 'U'].includes(indi.sex)) {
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

  const famMap = new Map();
  if (Array.isArray(data.fams)) {
    for (let i = 0; i < data.fams.length; i++) {
      const fam = data.fams[i];
      const prefix = `fams[${i}]`;
      if (!fam || typeof fam !== 'object') {
        errors.push(`${prefix}: must be an object`);
        continue;
      }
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

  // Referential & bidirectional link integrity
  if (data.meta?.defaultRootId && !indiMap.has(data.meta.defaultRootId)) {
    errors.push(`meta.defaultRootId: "${data.meta.defaultRootId}" does not exist in indis`);
  }

  for (const [id, indi] of indiMap.entries()) {
    if (indi.famc) {
      const fam = famMap.get(indi.famc);
      if (!fam) {
        errors.push(`indi "${id}": famc "${indi.famc}" does not exist in fams`);
      } else if (!Array.isArray(fam.children) || !fam.children.includes(id)) {
        errors.push(`indi "${id}": famc "${indi.famc}" does not list "${id}" in family children`);
      }
    }
    if (Array.isArray(indi.fams)) {
      for (const famId of indi.fams) {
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
    if (fam.husb) {
      const husb = indiMap.get(fam.husb);
      if (!husb) {
        errors.push(`fam "${id}": husb "${fam.husb}" does not exist in indis`);
      } else if (!Array.isArray(husb.fams) || !husb.fams.includes(id)) {
        errors.push(`fam "${id}": husb "${fam.husb}" does not include "${id}" in fams`);
      }
    }
    if (fam.wife) {
      const wife = indiMap.get(fam.wife);
      if (!wife) {
        errors.push(`fam "${id}": wife "${fam.wife}" does not exist in indis`);
      } else if (!Array.isArray(wife.fams) || !wife.fams.includes(id)) {
        errors.push(`fam "${id}": wife "${fam.wife}" does not include "${id}" in fams`);
      }
    }
    if (Array.isArray(fam.children)) {
      for (const childId of fam.children) {
        const child = indiMap.get(childId);
        if (!child) {
          errors.push(`fam "${id}": child "${childId}" does not exist in indis`);
        } else if (child.famc !== id) {
          errors.push(`fam "${id}": child "${childId}" has famc="${child.famc ?? null}" instead of "${id}"`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    summary: {
      individuals: indiMap.size,
      families: famMap.size,
    },
  };
}

export function validateTreeFile(filePath) {
  const resolved = path.resolve(filePath);
  const raw = fs.readFileSync(resolved, 'utf8');
  const parsed = JSON.parse(raw);
  return {
    filePath: resolved,
    raw,
    ...validateFamilyTree(parsed),
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const target = process.argv[2] ?? 'data/sample-tree.json';
  try {
    const result = validateTreeFile(target);
    if (!result.valid) {
      console.error(`Validation failed for ${result.filePath}:`);
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
      process.exit(1);
    }
    console.log(
      `Valid family tree (${result.filePath}): ${result.summary.individuals} individuals, ${result.summary.families} families`,
    );
  } catch (err) {
    console.error(`Error validating ${target}:`, err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
