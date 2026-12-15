// 常用结构选型目录，不是销量榜或协会推荐榜；计划记录不得注册到几何 TPLS。
export const RECOMMENDATION_SOURCES = {
  ecma: 'https://ecma.org/uploads/Bestanden/ECMA%20Sales%20Toolkit/ECMA%20Support%20Tools/New%202022/ECMA%20Codes%20EN%202022.pdf',
  fefco: 'https://www.fefco.org/technical-information/fefco-code',
  bags: 'https://www.thepaperbag.org/fileadmin/mediafiles/2023_01_Industry_Guidelines_HQ_paper_bags.pdf',
  bagCatalog: 'https://www.wscs.global/us-en/wp-content/uploads/sites/2/2024/09/WSCS-Global-Paper-Bag-Catalogue.pdf',
  bagV: 'https://meshiva.in/twisted-handle-bags.php',
  mailers: 'https://northamerica.mondigroup.com/globalassets/mondigroup.com/products--solutions/group-ecommerce/mondi-group-ecommerce-portfolio_brochure-2024.pdf',
  tubes: 'https://www.sonoco.com/insights/5-things-know-about-sonocos-paper-tube-packaging',
  tubeCosmetics: 'https://www.custompapertubes.com/cosmetic-paper-tube-packaging/',
  tubeStock: 'https://www.custompapertubes.com/product-category/stock-packaging/',
  tubeLuxury: 'https://www.smurfitwestrock.com/products/packaging/consumer-non-food/tube-packaging?redirect_source=westrock.com',
  rigid: 'https://www.gpaglobal.net/manufacturing/materials/',
  rigidClosure: 'https://aprilshowcase.gpaglobal.net/',
  multipacks: 'https://www.smurfitwestrock.com/products/packaging/paperboard/bottle-packaging?redirect_source=westrock.com',
  foodservice: 'https://www.graphicpkg.com/custom-content/uploads/2023/10/food-on-demand-brochure.pdf',
  partitions: 'https://www.sonoco.com/sites/default/files/images/PDFs/Sonoco-RTS-Catalog-2026-2.pdf'
};

const materialOf = { 'folding-carton':['paperboard'], 'corrugated-case':['corrugated-board'], 'rigid-set-up-box':['greyboard-wrap'], 'paper-bag':['paperboard'], 'paper-tube':['paper-tube-board'], 'fitment-accessory':['paperboard'] };
const planned = (id,name,productClass,familyId,summary,selectionReason,sources=['ecma'],extra={}) => ({
  id:`planned:${id}`, name, productClass, familyId, materialSystems:materialOf[productClass], summary,
  aliases:[], useCases:[], standard:null, sourceUrls:sources.map(key=>RECOMMENDATION_SOURCES[key]),
  sourceScope:'类别或工艺依据；非此款精确标准映射，待逐图核型', selectionReason, ...extra
});
const fefco = (code,name,familyId,summary,reason,page) => planned(`fefco-${code}`,name,'corrugated-case',familyId,summary,reason,['fefco'],{
  aliases:[`FEFCO ${code}`],useCases:['运输','电商包装'],
  standard:{authority:'FEFCO',code,edition:'12',sourceUrl:RECOMMENDATION_SOURCES.fefco,mappingStatus:'unverified'},
  sourceScope:`第 12 版印刷页 ${page} 已查看结构示意；计划算法与样品尚未核型`
});

export const PLANNED_RECOMMENDATIONS = [
  planned('carton-seal-end','双端粘封管式彩盒','folding-carton','tube','长糊缝盒身搭配上下胶封端翼，区别于可重复插口。','补齐自动装盒线常用的胶封闭合体系。',['ecma'],{useCases:['食品','日化'],sourceScope:'ECMA A 类；第 17–18 页闭合机制 10/11/12，未指定完整代码'}),
  planned('carton-hanging-panel','连体挂板插口彩盒','folding-carton','tube','背板向上延伸形成承载挂板，挂板与主盒身连续。','覆盖挂架零售，新增挂板承力与折线关系。',['ecma'],{useCases:['电子配件','文具'],sourceScope:'ECMA 第 18 页延伸背板机制 15/21；挂孔参数与承重另核'}),
  planned('carton-gable-lock','屋顶锁合手提彩盒','folding-carton','tube','斜肩屋顶折合并通过锁舌闭合，可配置一体提持区。','覆盖烘焙与伴手礼的顶部锁合结构。',['ecma'],{useCases:['烘焙','伴手礼'],sourceScope:'ECMA 第 18 页机制 75；手提区域为项目待设计功能，不套完整代码'}),
  planned('carton-scissor-lock','剪刀锁插口彩盒','folding-carton','tube','插口增加交叉锁止翼，闭合与解锁动作区别于普通直插。','增加可复用的机械防松脱闭合算法。',['ecma'],{useCases:['美妆','小电子'],sourceScope:'ECMA 第 18 页机制 30；完整结构代码待核'}),
  planned('carton-rosette','花瓣旋合顶彩盒','folding-carton','specialty','顶部多片花瓣顺序叠合锁止，需处理叠层与闭合顺序。','补齐礼赠包装的旋合端部机制。',['ecma'],{useCases:['糖果','礼赠'],sourceScope:'ECMA 第 18 页机制 82；不是已通过核型的完整盒型映射'}),
  planned('carton-buffer-end','端部缓冲插口彩盒','folding-carton','tube','端翼折成内部缓冲空间后闭合，主腔与缓冲区分开定义。','支持脆弱产品端部留空保护。',['ecma'],{useCases:['安瓿','数码配件'],sourceScope:'ECMA 第 18 页机制 80/81；运输保护能力另需试验'}),
  planned('carton-four-corner-tray','四角预粘平折托盒','folding-carton','ready-glued','角部斜折与预粘后可平折收纳，撑开形成开放托盒。','补齐平折运输和快速撑开托盘机制。',['ecma'],{useCases:['烘焙','食品']}),
  planned('carton-six-corner-hinged','六角预粘连盖折叠盒','folding-carton','ready-glued','托盒与连盖一体，通过预粘角折平并展开。','覆盖连盖预粘盒，不能由四角托盘仅改尺寸得到。',['ecma'],{useCases:['蛋糕','服饰']}),
  planned('carton-roll-end-tray','双壁锁扣卡纸托盒','folding-carton','tray','双壁围边内折，锁舌插入底板槽形成免胶托盒。','提供区别于粘角天地盖的无胶双壁结构。',['ecma'],{useCases:['文创','轻礼赠']}),
  planned('carton-tapered-clamshell','斜壁连盖餐盒','folding-carton','specialty','底部托腔和连盖通过后铰接连接，四壁外斜并在前部扣合。','覆盖单手开合外带餐盒。',['ecma','foodservice'],{useCases:['外带餐饮'],sourceScope:'ECMA D 类分类依据及厂家餐盒类别；食品接触合规不由几何推定'}),
  planned('carton-basket-carrier','隔档提梁瓶篮','folding-carton','specialty','中心提梁连接底部和分瓶隔档，瓶颈保持开放。','增加产品相关的承载篮式组合拓扑。',['ecma','multipacks'],{useCases:['瓶装饮料'],sourceScope:'ECMA E 类与厂家篮式多包装类别；不复制品牌专利设计'}),
  planned('carton-bottle-wrap','瓶组底锁包裹套','folding-carton','specialty','纸板环绕瓶组并在底部机械锁合，锁合位置随产品定位。','覆盖区别于独立套筒的产品约束包装。',['ecma','multipacks'],{useCases:['瓶装饮料'],sourceScope:'ECMA E 类与厂家包裹多包装类别；专有锁扣需另行授权或原创'}),
  planned('carton-triangular-prism','三棱柱插口彩盒','folding-carton','specialty','三面管身形成三角截面，端盖按三角拓扑闭合。','补齐非矩形截面管式家族。',['ecma'],{useCases:['文创','糖果'],sourceScope:'ECMA C 类分类依据；具体端翼待图册核型'}),
  planned('carton-sandwich-wedge','楔形三明治折叠盒','folding-carton','specialty','楔形侧墙和连体主面围合为展示容腔，非等截面三棱筒。','覆盖楔形食品容器的非矩形面板结构。',['ecma','foodservice'],{useCases:['外带食品'],sourceScope:'ECMA D/F 类候选及厂家餐饮类别；精确组别和食品接触材料待核'}),
  fefco('0421','端壁滚折插盖瓦楞盒','folder','两端滚折锁入底板，长侧墙连接整片插盖。','增加与侧耳邮寄盒不同的端壁锁合关系。',51),
  fefco('0436','锁角堆码瓦楞托盘','tray','折入端壁以锁耳闭合，设置堆码定位舌槽；CFQ 尺寸与认证另核。','补齐锁角与上下堆码接口，而非现有四角粘合托盘。',57),
  fefco('0504','双向套筒组合瓦楞箱','slide','两个开口方向不同的套筒套合，组件分别定义配合尺寸。','引入 05 系列多套筒组合。',77),
  fefco('0711','自动底对口盖瓦楞箱','ready-glued','底部预粘撑开成型，顶部对口摇盖封合。','补齐 07 系列快速装箱底部机制。',92),
  fefco('0713','自动底长插盖瓦楞盒','ready-glued','预粘成底，长侧墙延伸整盖并以插襟闭合。','将自动底与可开启整盖组合。',93),
  fefco('0801','自动底斜口陈列箱','tray','预粘底配高后墙、低前墙及斜侧墙，面向零售取物。','补齐真正的开口陈列结构而非运输箱开孔。',106),
  planned('rigid-double-door','双门对开精装盒','rigid-set-up-box','book-style','左右盖通过独立书脊连接中心盒腔，在前方对合。','拓展双铰接礼赠结构，需校核门缝和开启碰撞。',['rigid'],{useCases:['酒类','礼赠'],sourceScope:'厂家灰板与铰接结构类别依据；该双门具体设计为项目待核方案'}),
  planned('rigid-opposed-drawers','双向抽拉精装盒','rigid-set-up-box','slide','两只抽屉从中央外套的相反方向抽出，并设置止挡。','覆盖双向开启与多组件装配。',['rigid'],{useCases:['珠宝','礼赠'],sourceScope:'灰板材料工艺依据；抽屉止挡和精确结构未获官方图册映射'}),
  planned('rigid-friction-hinged','无磁插锁翻盖精装盒','rigid-set-up-box','book-style','翻盖通过纸质插锁或摩擦口闭合，不用磁铁固定。','补齐无磁闭合路线，独立校核锁舌与双壁关系。',['rigidClosure'],{useCases:['精品礼赠'],sourceScope:'GPA 官方展示的摩擦闭合类别；不照搬专有设计，原创机构待核'}),
  planned('rigid-case-handle','铰链扣件手提箱式礼盒','rigid-set-up-box','book-style','上下硬壳由独立铰链连接，另装扣件与提手底座。','覆盖五金装配定位，区别于穿绳天地盖。',['rigid'],{useCases:['礼赠','展示套装'],sourceScope:'灰板裱糊类别依据；五金连接位置、型号与承重需厂家工程图'}),
  planned('rigid-octagonal','八边形精装套盖盒','rigid-set-up-box','lid-base','八边形底盖和多段硬质侧墙拼装裱覆，非卡纸压痕成筒。','增加非矩形灰板拼装与包角算法。',['rigid'],{useCases:['茶礼','珠宝'],sourceScope:'灰板工艺类别依据；多边形拼板具体开料与裱纸待研发'}),
  planned('paper-bag-twisted','内贴扭纸绳手提袋','paper-bag','gusset-bag','方底袋体内侧粘接扭纸绳与补强贴片，不穿孔。','补齐机器制袋的扭绳粘贴装配。',['bags'],{useCases:['零售','礼赠'],sourceScope:'CEPI Eurokraft/EUROSAC 2023 指南第 8–9 页袋体与扭纸绳工艺'}),
  planned('paper-bag-flat-handle','内贴扁纸带手提袋','paper-bag','gusset-bag','多折纸带形成扁平提环并粘接在袋口内侧。','增加扁带折叠、贴合面积和补强片定义。',['bags'],{useCases:['外卖','零售'],sourceScope:'CEPI Eurokraft/EUROSAC 2023 指南第 9 页扁平提手工艺'}),
  planned('paper-bag-diecut','补强挖手孔纸袋','paper-bag','gusset-bag','袋口补强层与袋身一并切出长圆提持孔，无附加绳带。','覆盖挖手提持与补强层复合关系。',['bagCatalog'],{useCases:['精品零售'],sourceScope:'WSCS 自有纸袋目录 D-cut 类别条目；底部刀线与补强做法待核'}),
  planned('paper-bag-sos','无提手自立方底纸袋','paper-bag','gusset-bag','无提手和翻口补强的方底袋体，底部撑开后自立。','覆盖食品与杂货包装的基础制袋算法。',['bags','bagCatalog'],{useCases:['杂货','烘焙'],sourceScope:'行业指南袋体制造及 WSCS SOS 类别；与提绳袋的袋口/底部工艺分别核型'}),
  planned('paper-bag-v-bottom','侧褶尖底纸袋','paper-bag','gusset-bag','侧褶袋身采用尖底封合，不形成自立矩形底。','补齐与方底不同的低复杂度底封结构。',['bagV'],{useCases:['面包','轻质零售'],sourceScope:'Meshiva 厂家 V Bottom Bags 产品类别；封口斜率与搭接尺寸待设计'}),
  planned('paper-bag-return-mailer','侧褶双封口邮寄纸袋','paper-bag','gusset-bag','侧褶袋体结合一次寄送和退货两道封口、独立易撕区。','覆盖服饰寄送及退货结构，不按袋体尺寸衍生计数。',['mailers'],{useCases:['服饰电商'],sourceScope:'Mondi 2024 电商资料 Paper Mailers 类别；双胶条/撕裂属于功能组合，非协会独立代码'}),
  planned('paper-tube-push-up','推底式纸质膏棒筒','paper-tube','round-tube','圆筒内增加可移动底托，通过轴向推动使内容物升起。','增加圆筒的直线运动机构。',['tubeCosmetics','tubeLuxury'],{useCases:['固体香膏','个护'],sourceScope:'厂家 push-up tube 类别；内容物接触层与法规适用性另核'}),
  planned('paper-tube-plug-cap','内嵌压入端塞圆筒','paper-tube','round-tube','独立端塞嵌入管内径定位，与外套式纸盖不同。','补齐内径配合与端塞装配。',['tubeStock'],{useCases:['文创','卷状产品'],sourceScope:'Custom Paper Tubes 官方 stock metal plug 类型；端塞型面及干涉配合待核'}),
  planned('paper-tube-membrane','易揭膜封口复合纸罐','paper-tube','round-tube','筒口设置封合环与易揭膜，外部可加重复开启盖。','增加薄膜封口和多材料装配参考。',['tubes'],{materialSystems:['paper-tube-board','mixed'],useCases:['干货','粉末'],sourceScope:'Sonoco 膜、阻隔及封口类别；气密性和食品接触不由模板保证'}),
  planned('paper-tube-shaker','撒粉旋盖复合纸罐','paper-tube','round-tube','圆筒顶部增加可旋转的定量撒粉盖组件。','补齐旋转分配闭合机构，不以孔数另计款。',['tubeCosmetics','tubes'],{materialSystems:['paper-tube-board','mixed'],useCases:['调味粉','干粉'],sourceScope:'厂家 shaker tops 类别；本项目旋盖机构待原创设计与试样'}),
  planned('paper-tube-telescope','长行程伸缩保护纸筒','paper-tube','round-tube','两段长圆管轴向滑移调整容纳长度，以止挡限制分离。','增加可变容腔伸缩关系，区别于短盖开合。',['tubeCosmetics'],{useCases:['卷画','文档'],sourceScope:'厂家 telescope 结构类别依据；长行程止挡及邮寄用途为项目方案，待进一步调研'}),
  planned('fitment-bottle-collar','折叠卡颈定位内托','fitment-accessory','folded-insert','立起的定位片与瓶颈卡持轮廓共同限制轴向移动。','补齐立体锁持内托，不用简单平板开孔代替。',['ecma','multipacks'],{useCases:['瓶装礼赠'],sourceScope:'ECMA E/X 产品相关与辅助结构类别；内托具体卡持结构待核'}),
  planned('fitment-molded-pulp','模塑纸浆定位托','fitment-accessory','cushion','具有脱模斜度、圆角和承托接触面的立体纸浆模塑件。','增加非刀版制造路线，须采用模具面而非折叠面定义。',['rigid'],{materialSystems:['molded-pulp'],useCases:['数码','易碎品'],sourceScope:'GPA 模塑纸浆材料类别；模具、公差与缓冲性能另核'}),
  planned('fitment-interlocking-lattice','插锁承力蜂窝衬架','fitment-accessory','divider','多条折成蜂窝轮廓的衬条通过锁扣连成承力格架。','引入非十字平板的折条互锁拓扑。',['ecma','partitions'],{materialSystems:['corrugated-board'],useCases:['瓶装运输','易碎品'],sourceScope:'ECMA 辅助内件及纸隔档类别依据；蜂窝互锁细节为项目待设计结构，非已核厂家图'}),
];

// 优先照顾基础结构与用户本轮新增需求；顺序只是选型入口，不代表销量。
export const RECOMMENDED_AVAILABLE_ORDER = [
  'paper-bag-rope','paper-tube-lid-base','paper-tube-shoulder',
  'rte','ste','auto-bottom','lock-bottom','open-sleeve','pillow','lidbase','drawer','hex','cyl',
  'carton-rte-window','carton-ste-window','carton-auto-window',
  'fefco-0201','mailer','fefco-0427','fefco-0200','fefco-0202','fefco-0203','fefco-0204','fefco-0205','fefco-0206','fefco-0209','fefco-0210','fefco-0211','fefco-0212',
  'fefco-0300','fefco-0301','fefco-0302','fefco-0306','fefco-0310','fefco-0312','fefco-0313','fefco-0401','fefco-0402','fefco-0404','fefco-0407','fefco-0409','corrugated-retail-display','corrugated-0201-grip','corrugated-0201-vent',
  'rigid-lid-base','rigid-rope-handle','rigid-drawer','rigid-book-magnetic','rigid-shoulder-neck','rigid-collapsible','rigid-lid-window','rigid-book-window','rigid-drawer-pull-hole','rigid-drawer-ribbon',
  'fitment-divider','fitment-folded-insert','fitment-cushion','fefco-0901','fefco-0904','fefco-0907','fitment-insert-round'
];

// 原100款开发范围保留；杯套和计数盒作为明确增补，不挤占原计划。
export const SUPPLEMENTARY_TYPES = ['paper-bag-floral-panels','custom-heart-lid-base', 'fitment-cup-sleeve', 'custom-diamond-counter-round', 'custom-diamond-counter-square', 'custom-diamond-counter-round-tuck', 'custom-diamond-counter-square-tuck', 'custom-diamond-counter-drawer', 'custom-moon-fan'];
export const RECOMMENDATION_NOTE = '原 100 款常用结构选型目录另增咖啡杯套；依据图册分类、制造路线与用途覆盖筛选，不是销量榜或 FEFCO / ECMA 官方推荐榜。';
