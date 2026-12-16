export const imageGuide = {
  schema:'box3d-image-workflow',version:1,
  routing:['已有授权图片优先从本机导入。图形、文字和重复纹样用原生工具。','复杂插画和摄影可选宿主图像工具。先说明需要提交的内容，核实用户授权、费用和隐私边界。没有权限时继续本机设计。'],
  geometry:'参数曲线、重复构成和点列先查 box3d_capabilities(domain=pattern)，用 box3d_pattern 生成透明图层。精确文字独立排版。',
  discovery:'宿主提供图像能力时才能使用。只报告可验证的工具与模型。服务密钥不写入工程、安装配置或工具参数。',
  plan:['区分概念参考与最终图稿。预留可编辑文字、留白和工艺图层。','按带出血面积计算像素，每边 ceil(mm / 25.4 × dpi)。裁切后重新计算有效分辨率。','需要透明背景时用真透明 PNG，检查深浅底、干净边缘和透明间隙。'],
  acceptance:['核实来源、像素、方向和透明度。检查折叠后各面方向、裁切、折缝和接边。','标题与规格保持独立。烫印、UV 和浮雕使用真实范围及遮罩，另查分版。','读取工作台修订与预检，保留未核项。'],
  import:{
    asset:'box3d_import_image({path,requireAlpha:true}) 读取明确指定的本机 PNG/JPEG/WebP，实际解码并返回 layerImage 和无 payload 的 evidence；requireAlpha 可选，透明度不合格则不入库。requireAlpha:true 校验通过后，layerImage 写入 maskMode:"alpha"，工艺按透明轮廓覆盖。要按亮度覆盖，请在源图层显式设置 maskMode 或用 white-on-black-mask 转换黑底白图。不会修改工程。',
    placement:'从 box3d_project 或 box3d_catalog(tpl,box) 读取真实面板和毫米尺寸。用返回 layerImage 配合 kind:image、panelId、x/y/w/h 经 box3d_prepare/apply 写入；普通印刷 finish:none，文字保持 text/layout，工艺使用独立遮罩。需要生图的整盒设计沿用白模→整体概念→素材→工程，默认自动继续，用户要求先审时才等待确认。',
    revision:'生成耗时后重新读取绑定与修订；冲突重读并重新审阅，不能只替换 revision 强推。',
    evidence:'evidence 记录原文件 SHA-256、实际像素、alpha 范围和方向；工具名、可确认模型（否则 unknown）、提示词和取舍由创作记录保存。DPI 以实际摆放和裁片计算，不能以文件像素代替成品验收。'
  },
  limits:['不改变盒型/折叠拓扑，不把透视效果图当作刀版。','不自动调用或声明某个宿主图像模型；不读取宿主配置。']
};
