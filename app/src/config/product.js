import pkg from '../../../package.json' with {type:'json'};
const live = import.meta.env?.MODE === 'pages';

export const product = {
  name: 'OpenBox3D', mark: 'OPENBOX3D', version:pkg.version,
  logo: (import.meta.env?.BASE_URL || '/') + 'brand/mark.svg',
  live, plugin: 'OpenBox3D',
  library: live ? '浏览器项目' : '本机项目',
  storage: live ? '项目与图片保存在此浏览器。清除网站数据会删除项目，请下载工程文件备份。' : '项目与图片保存在本机。重要设计可下载工程文件，便于备份与迁移。',
  briefNote: live ? '此页可手动设计、保存和导出。绑定 AI 对话请安装本机版。' : '工程和图片保存在本机。无需 AI 也能手动编辑和导出草案。'
};
