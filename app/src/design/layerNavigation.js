// 图层导航是派生视图，不修改工程绑定、源坐标或叠放顺序。
import { containerOfLayer } from './containers.js';
import { designPanelName } from './overview.js';
import { layerNameOf } from './layers.js';

const parts = { lid: '盒盖', base: '盒底', drawer: '抽屉', sleeve: '外套', book: '书型盒', insert: '内托' };
const faces = { wrap:'整张外裱纸', liner:'内贴', top: '顶面', bottom: '底面', front: '正面', back: '背面', left: '左侧', right: '右侧', 'side-left': '左侧', 'side-right': '右侧' };
export function panelIdentity(g, panel, overview) {
  if (!panel) return { part: '', face: '未绑定', label: '未绑定' };
  const id = panel.panelId, prefix = id.split('-')[0];
  const kind=g.rigidProduction?.fit?.kind;
  if (kind && panel.productionKind && ['sleeve','case','base'].includes(prefix)) {
    const part={sleeve:'套筒',case:'书壳',base:kind==='book'?'底托':'内抽'}[prefix];
    const face=panel.productionKind==='wrap'?'整张外裱纸':prefix==='case'?'整张里纸':'内贴';
    return {part,face,label:`${part} · ${face}`};
  }
  const part = panel.componentId ? panel.label.split(' · ')[0] : parts[prefix] || overview?.maps.get(id)?.group || '盒身';
  const local = parts[prefix] ? id.slice(prefix.length + 1) : id;
  const face = faces[local] || (panel.componentId ? panel.label.split(' · ').slice(1).join(' · ') : designPanelName(g, panel));
  return { part, face, label: `${part} · ${face}` };
}
export function layerLocation(g, layer, overview) {
  if (layer.scope === 'sheet') return { key: 'sheet', part: '', face: '整张展开图', label: '整张展开图', inferred: false };
  // 不把失效的显式绑定伪装成一个有效的新绑定。
  const panel = layer.panelId != null ? g.panels.find(p => p.panelId === layer.panelId) : containerOfLayer(g, layer);
  if (!panel) return { key: 'unbound', part: '', face: '未绑定', label: '未绑定', inferred: false };
  return { key: panel.panelId, ...panelIdentity(g, panel, overview), inferred: layer.panelId == null };
}
export function layerNavigation(g, layers, overview, query = '') {
  const q = query.trim().toLocaleLowerCase();
  const rows = layers.slice().reverse().map(layer => ({ layer, location: layerLocation(g, layer, overview) }));
  const matches = ({layer, location}) => !q || `${layerNameOf(layer)} ${layer.content || ''} ${location.label} ${location.face === '正面' ? '前侧' : location.face === '背面' ? '后侧' : ''} ${layer.panelId || ''}`.toLocaleLowerCase().includes(q);
  const visible = rows.filter(matches);
  const groups = [];
  for (const panel of g.panels) {
    const identity = panelIdentity(g, panel, overview);
    let group = groups.find(p => p.name === identity.part);
    if (!group) { group = { name: identity.part, faces: [], count: 0 }; groups.push(group); }
    const all = rows.filter(r => r.location.key === panel.panelId);
    const items = all.filter(matches);
    if (!q || items.length || identity.label.toLocaleLowerCase().includes(q)) group.faces.push({ id: panel.panelId, name: identity.face, label: identity.label, rows: items, count: all.length });
    group.count += all.length;
  }
  const heroId = g.panels.find(p => p.role === 'hero')?.panelId;
  groups.sort((a, b) => Number(b.faces.some(f => f.id === heroId)) - Number(a.faces.some(f => f.id === heroId)));
  return { rows: visible, groups: groups.filter(p => p.faces.length), sheet: visible.filter(r => r.location.key === 'sheet'), unbound: visible.filter(r => r.location.key === 'unbound') };
}
