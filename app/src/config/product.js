import pkg from '../../../package.json' with {type:'json'};
const live = import.meta.env?.MODE === 'pages';

export const product = {
  name: 'OpenBox3D', mark: 'OPENBOX3D', version:pkg.version,
  logo: (import.meta.env?.BASE_URL || '/') + 'brand/mark.svg',
  live, plugin: 'OpenBox3D',
  library: live ? '浏览器项目' : '本机项目',
  storage: live ? '项目与图片保存在此浏览器。清除网站数据会删除项目，请下载工程文件备份。' : '项目与图片保存在本机。重要设计可下载工程文件，便于备份与迁移。',
  briefCopied: '已复制。粘贴到已连接本机工作台的助手对话中，发送需求。',
  briefNote: live ? '此页可直接手动设计，项目保存在浏览器中。下载工程后，可在本机版继续编辑。' : '无需 AI 也能手动编辑和导出草案。使用在线助手时，请确认它的数据使用范围。'
};
