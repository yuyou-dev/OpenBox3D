import pkg from '../../../package.json' with {type:'json'};
import {t, setLanguage} from '../ui/language.js';
const live = import.meta.env?.MODE === 'pages';
const preference = 'openbox3d:' + (import.meta.env?.BASE_URL || '/') + ':language';

export function initialLanguage(requested, saved, browser) {
  for (const value of [requested, saved]) if (value === 'zh' || value === 'en') return value;
  return /^en(-|$)/i.test(browser) ? 'en' : 'zh';
}

export function chooseLanguage(next) {
  const url = new URL(location.href);
  try {
    localStorage.setItem(preference, next);
    // Consume an entry hint once so a reload respects later choices.
    url.searchParams.delete('lang');
  } catch {
    url.searchParams.set('lang', next);
  }
  if (url.href !== location.href) history.replaceState(history.state, '', url);
  document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN';
  document.title = next === 'en' ? 'OpenBox3D · Box workspace' : '盒子工作台 · OpenBox3D';
  setLanguage(next);
}
if (typeof document !== 'undefined') {
  let saved;
  try { saved = localStorage.getItem(preference); } catch { /* use this tab */ }
  chooseLanguage(initialLanguage(new URL(location.href).searchParams.get('lang'), saved, navigator.language));
}

export const product = {
  name: 'OpenBox3D', mark: 'OPENBOX3D', version:pkg.version,
  logo: (import.meta.env?.BASE_URL || '/') + 'brand/mark.svg',
  live, plugin: 'OpenBox3D',
  get library() { return live ? t('浏览器项目','In this browser') : t('本机项目','On this device'); },
  get storage() {
    return live
      ? t('项目与图片保存在此浏览器。清除网站数据会删除项目，请下载工程文件备份。','Projects and images live in this browser. Download a backup before clearing site data.')
      : t('项目与图片保存在本机。重要设计可下载工程文件，便于备份与迁移。','Projects and images stay on this computer. Download a project file to back up or move your work.');
  },
  designBrief() {
    return 'OpenBox3D ' + pkg.version + t(
      ' · 给春涧绿茶做一个可编辑的直插盒，正面标题烫金并击凸，用细线画出水波。给我看正反面和未签样校对稿。',
      ' · Make an editable straight-tuck carton for 春涧 green tea. Emboss the gold foil title on the front and draw fine waves. Show both sides and a draft for review.');
  },
  get briefCopied() {
    return t('粘贴到已连接本机工作台的助手中。若内容不符，手动复制上方需求。','Paste into your connected agent. If the text differs, copy the brief above manually.');
  },
  get briefNote() {
    return live
      ? t('此页可直接手动设计，项目保存在浏览器中。下载工程后，可在本机版继续编辑。','Edit here without an agent. Download your project to continue in the local app.')
      : t('无需 AI 也能手动编辑和导出草案。使用在线助手时，请确认它的数据使用范围。','Edit and export without an agent. Check data sharing before using an online assistant.');
  }
};
