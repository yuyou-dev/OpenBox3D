import {storageScope} from '../config/storage.js';
// 工程分类只改变展示，不迁移或修改工程文件。
import { PRODUCT_CLASSES, CUSTOMER_CUSTOM_COLLECTION, boxCatalogEntryOf } from '../catalog/boxCatalog.js';

export const PROJECT_GROUP_STORAGE_KEY = 'box3d.pro.project-groups.v1';
export const LEGACY_PROJECT_GROUP = 'unclassified';
const projectCategories = [{ id: CUSTOMER_CUSTOM_COLLECTION, name: '定制盒型' }, ...PRODUCT_CLASSES];
const groupIds = new Set([...projectCategories.map(item => item.id), LEGACY_PROJECT_GROUP]);
const timestampOf = project => {
  const value = Date.parse(project?.meta?.updatedAt || '');
  return Number.isFinite(value) ? value : 0;
};

export function groupProjects(projects) {
  const groups = projectCategories.map(item => ({ id: item.id, name: item.name, projects: [], latestUpdatedAt: null }));
  const legacy = { id: LEGACY_PROJECT_GROUP, name: '未分类 / 旧版工程', projects: [], latestUpdatedAt: null };
  const byId = new Map([...groups, legacy].map(group => [group.id, group]));
  for (const project of projects) {
    const entry = boxCatalogEntryOf(project?.box?.tpl);
    (byId.get(entry?.catalogCollection === CUSTOMER_CUSTOM_COLLECTION ? CUSTOMER_CUSTOM_COLLECTION : entry?.productClass) || legacy).projects.push(project);
  }
  if (legacy.projects.length) groups.push(legacy);
  for (const group of groups) {
    group.projects.sort((a, b) => timestampOf(b) - timestampOf(a));
    group.latestUpdatedAt = timestampOf(group.projects[0]) ? group.projects[0].meta.updatedAt : null;
  }
  return groups;
}

export function readExpandedProjectGroups(storage) {
  try {
    const value = JSON.parse((storage || window.localStorage).getItem(storageScope+PROJECT_GROUP_STORAGE_KEY));
    return Array.isArray(value) ? [...new Set(value.filter(id => groupIds.has(id)))] : [];
  } catch { return []; }
}

export function saveExpandedProjectGroups(ids, storage) {
  try { (storage || window.localStorage).setItem(storageScope+PROJECT_GROUP_STORAGE_KEY, JSON.stringify([...new Set(ids.filter(id => groupIds.has(id)))])); }
  catch { /* 禁用存储或容量不足时仍允许当次页面折叠。 */ }
}
